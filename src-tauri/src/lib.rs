use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use tauri_plugin_sql::{Migration, MigrationKind};

const VAULT_FILENAME: &str = ".opencal_vault.json";

fn vault_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app_data_dir: {e}"))?;
    Ok(dir.join(VAULT_FILENAME))
}

fn read_vault_map(app: &AppHandle) -> Result<HashMap<String, String>, String> {
    let path = vault_path(app)?;
    if !path.exists() {
        return Ok(HashMap::new());
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("Failed to read vault: {e}"))?;
    Ok(serde_json::from_str(&content).unwrap_or_default())
}

fn write_vault_map(app: &AppHandle, map: &HashMap<String, String>) -> Result<(), String> {
    let path = vault_path(app)?;
    let serialized =
        serde_json::to_string_pretty(map).map_err(|e| format!("Failed to serialize vault: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Failed to write vault: {e}"))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let perms = fs::Permissions::from_mode(0o600);
        let _ = fs::set_permissions(&path, perms);
    }

    Ok(())
}

#[tauri::command]
fn vault_get_secret(app: AppHandle, key_ref: String) -> Result<String, String> {
    let map = read_vault_map(&app)?;
    Ok(map.get(&key_ref).cloned().unwrap_or_default())
}

#[tauri::command]
fn vault_set_secret(app: AppHandle, key_ref: String, value: String) -> Result<(), String> {
    let mut map = read_vault_map(&app)?;
    let trimmed = value.trim().to_string();
    if trimmed.is_empty() {
        map.remove(&key_ref);
    } else {
        map.insert(key_ref, trimmed);
    }
    write_vault_map(&app, &map)
}

#[tauri::command]
fn vault_delete_secret(app: AppHandle, key_ref: String) -> Result<(), String> {
    let mut map = read_vault_map(&app)?;
    map.remove(&key_ref);
    write_vault_map(&app, &map)
}

/// Saves a data URL image under <app_data_dir>/media/meals/ and returns its relative path.
#[tauri::command]
fn save_media_data_url(
    app: AppHandle,
    filename: String,
    data_url: String,
) -> Result<String, String> {
    // Keep remote URLs (e.g. Open Food Facts thumbnails) as-is instead of downloading them
    if data_url.starts_with("http://") || data_url.starts_with("https://") {
        return Ok(data_url);
    }
    if data_url.starts_with("media/") {
        return Ok(data_url);
    }

    let safe_name: String = filename
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
        .collect();

    let comma_idx = data_url
        .find(',')
        .ok_or_else(|| "Invalid data URL".to_string())?;
    let b64 = &data_url[(comma_idx + 1)..];
    let bytes = BASE64
        .decode(b64)
        .map_err(|e| format!("Failed to decode base64 image: {e}"))?;

    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?
        .join("media")
        .join("meals");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create media directory: {e}"))?;

    let full_path = dir.join(&safe_name);
    fs::write(&full_path, bytes).map_err(|e| format!("Failed to write image to disk: {e}"))?;

    Ok(format!("media/meals/{safe_name}"))
}

/// Reads a stored relative media path as a base64 data URL for WebView display.
#[tauri::command]
fn read_media_data_url(app: AppHandle, rel_path: String) -> Result<Option<String>, String> {
    if rel_path.is_empty() {
        return Ok(None);
    }
    if rel_path.starts_with("http://")
        || rel_path.starts_with("https://")
        || rel_path.starts_with("data:")
    {
        return Ok(Some(rel_path));
    }

    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;
    let full_path = dir.join(&rel_path);
    if !full_path.exists() {
        return Ok(None);
    }

    let bytes = fs::read(&full_path).map_err(|e| format!("Failed to read image: {e}"))?;
    let mime = if rel_path.ends_with(".webp") {
        "image/webp"
    } else if rel_path.ends_with(".png") {
        "image/png"
    } else {
        "image/jpeg"
    };
    Ok(Some(format!("data:{mime};base64,{}", BASE64.encode(bytes))))
}

#[tauri::command]
fn read_local_file_bytes(path: String) -> Result<Vec<u8>, String> {
    fs::read(&path).map_err(|e| format!("Failed to read selected file ({path}): {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![Migration {
        version: 1,
        description: "create_initial_opencal_tables",
        sql: include_str!("../migrations/001_init.sql"),
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:opencal.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            vault_get_secret,
            vault_set_secret,
            vault_delete_secret,
            save_media_data_url,
            read_media_data_url,
            read_local_file_bytes
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenCal Tauri application");
}
