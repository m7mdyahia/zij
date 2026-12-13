use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, RwLock};
use std::time::{Duration, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};
use tokio::io::AsyncWriteExt;
use zij_core::ephemeris::{AnalyticEphemeris, EphemerisProvider, SpkEphemeris};
use zij_core::time::{DeltaTProvider, EspenakMeeusDeltaT, IersBulletinADeltaT};

pub const DE440S_URL: &str =
    "https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp";
pub const IERS_PRIMARY_URL: &str = "https://datacenter.iers.org/data/9/finals2000A.all";
pub const IERS_MIRROR_URL: &str = "https://maia.usno.navy.mil/ser7/finals2000A.all";
const MAX_DOWNLOAD_BYTES: u64 = 100 * 1024 * 1024;

pub struct EngineState {
    pub ephemeris: Arc<dyn EphemerisProvider>,
    pub iers_dt: Arc<IersBulletinADeltaT>,
}

pub struct AppState {
    pub data_dir: PathBuf,
    pub engine: RwLock<EngineState>,
    pub downloading: AtomicBool,
}

impl AppState {
    pub fn initialize(data_dir: PathBuf) -> Self {
        let _ = std::fs::create_dir_all(&data_dir);

        // Priority: 1) downloaded de440s.bsp in app_data_dir, 2) local de421.bsp, 3) AnalyticEphemeris
        let de440s_path = data_dir.join("de440s.bsp");
        let ephemeris: Arc<dyn EphemerisProvider> = if de440s_path.exists() {
            match SpkEphemeris::from_file(&de440s_path) {
                Ok(spk) => Arc::new(spk),
                Err(_) => Self::fallback_ephemeris(),
            }
        } else {
            Self::fallback_ephemeris()
        };

        // Priority: 1) downloaded finals2000A.all in app_data_dir, 2) builtin IERS anchors
        let iers_path = data_dir.join("finals2000A.all");
        let iers_dt = if iers_path.exists() {
            match IersBulletinADeltaT::from_finals2000a_file(&iers_path) {
                Ok(dt) => Arc::new(dt),
                Err(_) => Arc::new(IersBulletinADeltaT::builtin()),
            }
        } else {
            Arc::new(IersBulletinADeltaT::builtin())
        };

        Self {
            data_dir,
            engine: RwLock::new(EngineState { ephemeris, iers_dt }),
            downloading: AtomicBool::new(false),
        }
    }

    fn fallback_ephemeris() -> Arc<dyn EphemerisProvider> {
        if let Ok(spk_path) = std::env::var("ZIJ_SPK_PATH") {
            let p = Path::new(&spk_path);
            if p.exists() {
                if let Ok(spk) = SpkEphemeris::from_file(p) {
                    return Arc::new(spk);
                }
            }
        }
        Arc::new(AnalyticEphemeris)
    }

    pub fn snapshot_providers(
        &self,
        delta_t_model: Option<&str>,
    ) -> (Arc<dyn EphemerisProvider>, Arc<dyn DeltaTProvider>) {
        let guard = self.engine.read().expect("engine lock poisoned");
        let eph = Arc::clone(&guard.ephemeris);
        let dt: Arc<dyn DeltaTProvider> = if delta_t_model == Some("espenak_meeus") {
            Arc::new(EspenakMeeusDeltaT)
        } else {
            Arc::clone(&guard.iers_dt) as Arc<dyn DeltaTProvider>
        };
        (eph, dt)
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatasetFileStatus {
    pub installed: bool,
    pub path: String,
    pub size_bytes: Option<u64>,
    pub updated_unix_sec: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DataStatusResponse {
    pub active_ephemeris: String,
    pub active_delta_t: String,
    pub de440s: DatasetFileStatus,
    pub iers_finals: DatasetFileStatus,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgressEvent {
    pub kind: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
}

fn inspect_file(path: &Path) -> DatasetFileStatus {
    if let Ok(meta) = std::fs::metadata(path) {
        let updated = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs());
        DatasetFileStatus {
            installed: true,
            path: path.display().to_string(),
            size_bytes: Some(meta.len()),
            updated_unix_sec: updated,
        }
    } else {
        DatasetFileStatus {
            installed: false,
            path: path.display().to_string(),
            size_bytes: None,
            updated_unix_sec: None,
        }
    }
}

pub fn build_data_status(state: &AppState) -> DataStatusResponse {
    let guard = state.engine.read().expect("engine lock poisoned");
    DataStatusResponse {
        active_ephemeris: guard.ephemeris.name().to_string(),
        active_delta_t: guard.iers_dt.name().to_string(),
        de440s: inspect_file(&state.data_dir.join("de440s.bsp")),
        iers_finals: inspect_file(&state.data_dir.join("finals2000A.all")),
    }
}

#[tauri::command]
pub fn get_data_status(state: State<'_, AppState>) -> DataStatusResponse {
    build_data_status(&state)
}

async fn stream_to_tmp(
    client: &reqwest::Client,
    url: &str,
    tmp_path: &Path,
    kind: &str,
    app: &AppHandle,
) -> Result<Vec<u8>, String> {
    let mut resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Network request failed ({url}): {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {} downloading {url}", resp.status()));
    }

    let total = resp.content_length();
    if total.is_some_and(|t| t > MAX_DOWNLOAD_BYTES) {
        return Err("Remote dataset exceeds 100 MB safety limit".into());
    }
    let mut file = tokio::fs::File::create(tmp_path)
        .await
        .map_err(|e| format!("Failed creating temp file: {e}"))?;

    let mut downloaded: u64 = 0;
    let mut last_emit: u64 = 0;
    let mut all_bytes = Vec::with_capacity(total.unwrap_or(0).min(MAX_DOWNLOAD_BYTES) as usize);

    while let Some(chunk) = match resp.chunk().await {
        Ok(c) => c,
        Err(e) => {
            let _ = tokio::fs::remove_file(tmp_path).await;
            return Err(format!("Download interrupted: {e}"));
        }
    } {
        downloaded += chunk.len() as u64;
        if downloaded > MAX_DOWNLOAD_BYTES {
            let _ = tokio::fs::remove_file(tmp_path).await;
            return Err("Downloaded dataset exceeded 100 MB safety limit".into());
        }
        if let Err(e) = file.write_all(&chunk).await {
            let _ = tokio::fs::remove_file(tmp_path).await;
            return Err(format!("Disk write error: {e}"));
        }
        all_bytes.extend_from_slice(&chunk);
        if downloaded - last_emit >= 256 * 1024 || total.is_some_and(|t| downloaded >= t) {
            last_emit = downloaded;
            let _ = app.emit(
                "dataset-download-progress",
                DownloadProgressEvent {
                    kind: kind.to_string(),
                    downloaded_bytes: downloaded,
                    total_bytes: total,
                },
            );
        }
    }
    if let Err(e) = file.flush().await {
        let _ = tokio::fs::remove_file(tmp_path).await;
        return Err(format!("Flush failed: {e}"));
    }
    Ok(all_bytes)
}

struct DownloadGuard<'a>(&'a AtomicBool);
impl Drop for DownloadGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

#[tauri::command]
pub async fn download_dataset(
    kind: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DataStatusResponse, String> {
    if state
        .downloading
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("Another dataset download is already in progress.".into());
    }
    let _guard = DownloadGuard(&state.downloading);

    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(180))
        .user_agent("Project-Zij-Desktop/0.1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let _ = std::fs::create_dir_all(&state.data_dir);

    match kind.as_str() {
        "de440s" => {
            let final_path = state.data_dir.join("de440s.bsp");
            let tmp_path = state.data_dir.join("de440s.bsp.tmp");
            let bytes = stream_to_tmp(&client, DE440S_URL, &tmp_path, "de440s", &app).await?;

            // Validate SPK binary before atomic rename & hot-swap
            let spk = SpkEphemeris::from_bytes("de440s.bsp", bytes).map_err(|e| {
                let _ = std::fs::remove_file(&tmp_path);
                format!("Downloaded de440s.bsp failed validation: {e}")
            })?;

            std::fs::rename(&tmp_path, &final_path)
                .map_err(|e| format!("Failed finalizing de440s.bsp: {e}"))?;

            let mut guard = state.engine.write().expect("engine lock poisoned");
            guard.ephemeris = Arc::new(spk);
        }
        "iers_finals" => {
            let final_path = state.data_dir.join("finals2000A.all");
            let tmp_path = state.data_dir.join("finals2000A.all.tmp");

            let bytes = match stream_to_tmp(
                &client,
                IERS_PRIMARY_URL,
                &tmp_path,
                "iers_finals",
                &app,
            )
            .await
            {
                Ok(b) => b,
                Err(_) => stream_to_tmp(
                    &client,
                    IERS_MIRROR_URL,
                    &tmp_path,
                    "iers_finals",
                    &app,
                )
                .await?,
            };

            let text = String::from_utf8_lossy(&bytes);
            let iers = IersBulletinADeltaT::from_finals2000a_str(&text).map_err(|e| {
                let _ = std::fs::remove_file(&tmp_path);
                format!("Downloaded finals2000A.all failed validation: {e}")
            })?;

            std::fs::rename(&tmp_path, &final_path)
                .map_err(|e| format!("Failed finalizing finals2000A.all: {e}"))?;

            let mut guard = state.engine.write().expect("engine lock poisoned");
            guard.iers_dt = Arc::new(iers);
        }
        other => return Err(format!("Unknown dataset kind: {other}")),
    }

    Ok(build_data_status(&state))
}
