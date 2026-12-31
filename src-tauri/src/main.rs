mod notes;
mod updates;

use tauri::{
    menu::{Menu, MenuItem, Submenu, WINDOW_SUBMENU_ID},
    AppHandle, Manager, WebviewWindowBuilder, Wry,
};

const CHECK_FOR_UPDATES: &str = "check-for-updates";

/// The standard Mac menus, plus a way to check for updates and to bring back a closed window.
fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let menu = Menu::default(app)?;

    if let Some(app_menu) = menu.items()?.first().and_then(|item| item.as_submenu()) {
        let item = MenuItem::with_id(
            app,
            CHECK_FOR_UPDATES,
            "Check for Updates…",
            true,
            None::<&str>,
        )?;
        app_menu.insert(&item, 1)?;
    }

    let window_menu = match menu
        .get(WINDOW_SUBMENU_ID)
        .and_then(|item| item.as_submenu().cloned())
    {
        Some(existing) => existing,
        None => {
            let new = Submenu::new(app, "Window", true)?;
            menu.append(&new)?;
            new
        }
    };
    for (index, window) in app.config().app.windows.iter().enumerate() {
        let shortcut = format!("CmdOrCtrl+{}", index + 1);
        window_menu.append(&MenuItem::with_id(
            app,
            &window.label,
            &window.title,
            true,
            Some(shortcut),
        )?)?;
    }
    Ok(menu)
}

fn show_window(app: &AppHandle, label: &str) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(label) {
        window.unminimize()?;
        return window.set_focus();
    }
    if let Some(config) = app.config().app.windows.iter().find(|w| w.label == label) {
        WebviewWindowBuilder::from_config(app, config)?.build()?;
    }
    Ok(())
}

/// Brings the players' window forward, opening it again if it was closed.
#[tauri::command]
async fn show_physical(app: AppHandle) -> Result<(), String> {
    show_window(&app, "physical").map_err(|error| error.to_string())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            notes::load_notes,
            notes::save_notes,
            notes::load_names,
            notes::load_maps,
            notes::save_maps,
            notes::load_picture,
            notes::save_picture,
            notes::delete_picture,
            show_physical,
        ])
        .menu(menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            CHECK_FOR_UPDATES => updates::check(app, true),
            label => {
                if let Err(error) = show_window(app, label) {
                    eprintln!("Could not show {label}: {error}");
                }
            }
        })
        .setup(|app| {
            updates::check(app.handle(), false);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("GM Companion could not start");
}
