use crate::data_manager::AppState;
use serde_json::Value;
use std::path::Path;
use tauri::State;

const PREFS_FILENAME: &str = "preferences.json";

fn load_preferences_from_dir(data_dir: &Path) -> Result<Option<Value>, String> {
    let path = data_dir.join(PREFS_FILENAME);
    if !path.exists() {
        return Ok(None);
    }
    let text = std::fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read preferences ({}): {e}", path.display()))?;
    let val = serde_json::from_str::<Value>(&text)
        .map_err(|e| format!("Failed to parse preferences ({}): {e}", path.display()))?;
    Ok(Some(val))
}

fn save_preferences_to_dir(data_dir: &Path, prefs: &Value) -> Result<String, String> {
    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("Failed to create preferences dir: {e}"))?;
    let path = data_dir.join(PREFS_FILENAME);
    let tmp_path = data_dir.join(format!("{PREFS_FILENAME}.tmp"));
    let json = serde_json::to_string_pretty(prefs)
        .map_err(|e| format!("Failed to serialize preferences: {e}"))?;
    std::fs::write(&tmp_path, json.as_bytes())
        .map_err(|e| format!("Failed to write temporary preferences file: {e}"))?;
    if path.exists() {
        let _ = std::fs::remove_file(&path);
    }
    std::fs::rename(&tmp_path, &path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp_path);
        format!("Failed to finalize preferences file: {e}")
    })?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn load_preferences_cmd(state: State<'_, AppState>) -> Result<Option<Value>, String> {
    let dir = state.data_dir.clone();
    tokio::task::spawn_blocking(move || load_preferences_from_dir(&dir))
        .await
        .map_err(|e| format!("Load preferences task panicked: {e}"))?
}

#[tauri::command]
pub async fn save_preferences_cmd(
    prefs: Value,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let dir = state.data_dir.clone();
    tokio::task::spawn_blocking(move || save_preferences_to_dir(&dir, &prefs))
        .await
        .map_err(|e| format!("Save preferences task panicked: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn roundtrips_preferences_json_on_disk() {
        let dir = std::env::temp_dir().join(format!("zij-prefs-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(load_preferences_from_dir(&dir).unwrap(), None);

        let sample = json!({
            "version": 1,
            "locale": "ar",
            "activeSection": "salat",
            "salat": {
                "convention": "Egyptian",
                "asrMadhab": "Hanafi"
            }
        });
        let written_path = save_preferences_to_dir(&dir, &sample).unwrap();
        assert!(Path::new(&written_path).exists());

        let loaded = load_preferences_from_dir(&dir).unwrap();
        assert_eq!(loaded, Some(sample));

        let _ = std::fs::remove_dir_all(&dir);
    }
}
