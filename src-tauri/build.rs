fn main() {
    // Listing the commands here means a window can only use them if a capability allows it.
    let commands = tauri_build::AppManifest::new().commands(&[
        "load_notes",
        "save_notes",
        "load_picture",
        "save_picture",
        "delete_picture",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))
        .expect("could not prepare the app");
}
