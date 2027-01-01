use std::sync::Mutex;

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            credential_get_access_token,
            credential_set_access_token,
            credential_delete_access_token,
        ])
        .run(tauri::generate_context!())
        .expect("error while running mindNest desktop");
}
