use std::sync::Mutex;
use tauri_plugin_updater::UpdaterExt;

static CREDENTIAL_LOCK: Mutex<()> = Mutex::new(());

#[tauri::command]
fn credential_get_access_token() -> Result<Option<String>, String> {
    let _guard = CREDENTIAL_LOCK
        .lock()
        .map_err(|_| "Credential storage is busy.".to_string())?;
    let entry = keyring::Entry::new("com.mindnest.desktop", "session-access-token")
        .map_err(|_| "Windows Credential Manager is unavailable.".to_string())?;
    match entry.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err(
            "Could not read the mindNest sign-in token from Windows Credential Manager."
                .to_string(),
        ),
    }
}

#[tauri::command]
fn credential_set_access_token(token: String) -> Result<(), String> {
    if token.is_empty() || token.len() > 8192 {
        return Err("The sign-in token is invalid.".to_string());
    }
    let _guard = CREDENTIAL_LOCK
        .lock()
        .map_err(|_| "Credential storage is busy.".to_string())?;
    let entry = keyring::Entry::new("com.mindnest.desktop", "session-access-token")
        .map_err(|_| "Windows Credential Manager is unavailable.".to_string())?;
    entry.set_password(&token).map_err(|_| {
        "Could not save the mindNest sign-in token in Windows Credential Manager.".to_string()
    })
}

#[tauri::command]
fn credential_delete_access_token() -> Result<(), String> {
    let _guard = CREDENTIAL_LOCK
        .lock()
        .map_err(|_| "Credential storage is busy.".to_string())?;
    let entry = keyring::Entry::new("com.mindnest.desktop", "session-access-token")
        .map_err(|_| "Windows Credential Manager is unavailable.".to_string())?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err(
            "Could not remove the mindNest sign-in token from Windows Credential Manager."
                .to_string(),
        ),
    }
}

#[tauri::command]
async fn check_for_update(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let update = app
        .updater()
        .map_err(|error| error.to_string())?
        .check()
        .await
        .map_err(|error| error.to_string())?;
    Ok(update.map(|update| update.version))
}

#[tauri::command]
async fn install_desktop_update(app: tauri::AppHandle) -> Result<(), String> {
    let update = app
        .updater()
        .map_err(|error| error.to_string())?
        .check()
        .await
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "No desktop update is available.".to_string())?;

    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|error| error.to_string())?;
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            credential_get_access_token,
            credential_set_access_token,
            credential_delete_access_token,
            check_for_update,
            install_desktop_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running mindNest desktop");
}
