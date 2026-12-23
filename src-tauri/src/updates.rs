use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Looks for a newer version and offers to install it. The check made each time the app opens
/// stays silent when there is nothing to offer, because being offline is normal.
pub fn check(app: &AppHandle, asked_by_user: bool) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        match find(&app).await {
            Ok(Some(update)) => offer(&app, update).await,
            Ok(None) if asked_by_user => tell(
                &app,
                "You have the latest version.",
                MessageDialogKind::Info,
            ),
            Ok(None) => {}
            Err(error) => {
                eprintln!("Update check failed: {error}");
                if asked_by_user {
                    let text =
                        "Couldn't check for updates. Check your internet connection and try again.";
                    tell(&app, text, MessageDialogKind::Error);
                }
            }
        }
    });
}

async fn find(app: &AppHandle) -> tauri_plugin_updater::Result<Option<Update>> {
    app.updater_builder()
        .timeout(Duration::from_secs(15))
        .build()?
        .check()
        .await
}

async fn offer(app: &AppHandle, mut update: Update) {
    let accepted = app
        .dialog()
        .message(format!(
            "Version {} is ready. You have {}. The app will restart once it has downloaded.",
            update.version, update.current_version
        ))
        .title("Update GM Companion?")
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Update".into(),
            "Later".into(),
        ))
        .blocking_show();
    if !accepted {
        return;
    }
    // The 15 seconds are for the check; the download may take longer on a slow connection.
    update.timeout = None;
    match update.download_and_install(|_, _| {}, || {}).await {
        Ok(()) => app.restart(),
        Err(error) => tell(
            app,
            &format!("The update didn't finish: {error}"),
            MessageDialogKind::Error,
        ),
    }
}

fn tell(app: &AppHandle, text: &str, kind: MessageDialogKind) {
    app.dialog()
        .message(text)
        .title("GM Companion")
        .kind(kind)
        .show(|_| {});
}
