//! Keeps the game master's notes and pictures in the app's own folder on this Mac:
//! ~/Library/Application Support/io.github.maxxtus629.gm-companion
//!
//! Only the Spiritual window may call these. See capabilities/spiritual.json.

use std::{
    fs::{self, File},
    io::{self, ErrorKind, Write},
    path::{Path, PathBuf},
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager,
};

type Result<T> = std::result::Result<T, String>;

#[tauri::command]
pub fn load_notes(app: AppHandle) -> Result<Option<String>> {
    let bytes = read(&folder(&app)?.join("notes.json"))?;
    bytes
        .map(|bytes| String::from_utf8(bytes).map_err(|error| error.to_string()))
        .transpose()
}

#[tauri::command]
pub fn save_notes(app: AppHandle, notes: String) -> Result<()> {
    write(&folder(&app)?.join("notes.json"), notes.as_bytes())
}

/// The picture's bytes, or none at all if there is no such picture.
#[tauri::command]
pub fn load_picture(app: AppHandle, id: String) -> Result<Response> {
    let bytes = read(&picture(&app, &id)?)?;
    Ok(Response::new(bytes.unwrap_or_default()))
}

#[tauri::command]
pub fn save_picture(app: AppHandle, request: Request) -> Result<()> {
    let id = request
        .headers()
        .get("picture-id")
        .and_then(|id| id.to_str().ok())
        .ok_or("No picture id")?;
    let path = picture(&app, id)?;
    match request.body() {
        InvokeBody::Raw(bytes) => write(&path, bytes),
        // How the bytes arrive if the web view falls back to its slower way of sending them.
        InvokeBody::Json(json) => {
            let bytes: Vec<u8> = serde_json::from_value(json.clone()).map_err(|e| e.to_string())?;
            write(&path, &bytes)
        }
    }
}

#[tauri::command]
pub fn delete_picture(app: AppHandle, id: String) -> Result<()> {
    match fs::remove_file(picture(&app, &id)?) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error.to_string()),
        _ => Ok(()),
    }
}

fn folder(app: &AppHandle) -> Result<PathBuf> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn picture(app: &AppHandle, id: &str) -> Result<PathBuf> {
    let safe = !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    if !safe {
        return Err("Bad picture id".into());
    }
    Ok(folder(app)?.join("pictures").join(id))
}

fn read(path: &Path) -> Result<Option<Vec<u8>>> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

/// Writes to a second file and then swaps it in, so a crash can't leave half a file behind.
fn write(path: &Path, bytes: &[u8]) -> Result<()> {
    let swap = || -> io::Result<()> {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder)?;
        }
        let new = path.with_extension("new");
        let mut file = File::create(&new)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        fs::rename(new, path)
    };
    swap().map_err(|error| error.to_string())
}
