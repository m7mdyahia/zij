use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemLocationResponse {
    pub latitude_deg: f64,
    pub longitude_deg: f64,
    pub elevation_m: Option<f64>,
    pub accuracy_m: f64,
    pub source: String,
    pub label: Option<String>,
}

#[cfg(target_os = "windows")]
fn query_windows_geolocator() -> Result<SystemLocationResponse, String> {
    use windows::Devices::Geolocation::{
        GeolocationAccessStatus, Geolocator, PositionAccuracy, PositionSource,
    };
    use windows::Foundation::TimeSpan;

    // Ask Windows Location Services for permission (respects OS privacy settings)
    let access = Geolocator::RequestAccessAsync()
        .map_err(|e| format!("Failed to request Windows location access: {e}"))?
        .join()
        .map_err(|e| format!("Windows location permission check failed: {e}"))?;

    if access == GeolocationAccessStatus::Denied {
        return Err(
            "LOCATION_DENIED: Windows Location access is disabled. Enable 'Location services' and 'Let desktop apps access your location' in Windows Settings."
                .to_string(),
        );
    }

    let geolocator =
        Geolocator::new().map_err(|e| format!("Failed to initialize Windows Geolocator: {e}"))?;

    // Request high-accuracy positioning (GNSS / Wi-Fi triangulation)
    geolocator
        .SetDesiredAccuracy(PositionAccuracy::High)
        .map_err(|e| format!("Failed to set high location accuracy: {e}"))?;

    // WinRT TimeSpan uses 100-nanosecond ticks
    let max_age = TimeSpan {
        Duration: 60 * 10_000_000, // 60 seconds
    };
    let timeout = TimeSpan {
        Duration: 15 * 10_000_000, // 15 seconds
    };

    let geoposition = geolocator
        .GetGeopositionAsyncWithAgeAndTimeout(max_age, timeout)
        .map_err(|e| format!("Failed to query Windows Geolocator: {e}"))?
        .join()
        .map_err(|e| {
            let msg = e.to_string();
            if msg.contains("0x80070005") || msg.to_lowercase().contains("access is denied") {
                "LOCATION_DENIED: Windows denied location access. Enable 'Location services' and 'Let desktop apps access your location' in Windows Settings.".to_string()
            } else {
                format!("Could not obtain Windows location fix (check Location Services or timeout): {msg}")
            }
        })?;

    let coord = geoposition
        .Coordinate()
        .map_err(|e| format!("Failed reading Geocoordinate: {e}"))?;
    let point = coord
        .Point()
        .map_err(|e| format!("Failed reading Geopoint: {e}"))?;
    let basic = point
        .Position()
        .map_err(|e| format!("Failed reading BasicGeoposition: {e}"))?;

    let accuracy_m = coord.Accuracy().unwrap_or(0.0);

    // Only report elevation if Windows provides an AltitudeAccuracy reference (meaning altitude was actually measured)
    let elevation_m = match coord.AltitudeAccuracy() {
        Ok(alt_acc) => {
            if alt_acc.Value().is_ok() && basic.Altitude.is_finite() {
                Some((basic.Altitude * 10.0).round() / 10.0)
            } else {
                None
            }
        }
        Err(_) => None,
    };

    let source = match coord.PositionSource() {
        Ok(PositionSource::Satellite) => "GPS / Satellite",
        Ok(PositionSource::WiFi) => "Wi-Fi",
        Ok(PositionSource::Cellular) => "Cellular",
        Ok(PositionSource::IPAddress) => "IP Address",
        Ok(PositionSource::Default) => "Windows Default",
        Ok(PositionSource::Obfuscated) => "Obfuscated",
        _ => "Windows Location",
    }
    .to_string();

    Ok(SystemLocationResponse {
        latitude_deg: (basic.Latitude * 1_000_000.0).round() / 1_000_000.0,
        longitude_deg: (basic.Longitude * 1_000_000.0).round() / 1_000_000.0,
        elevation_m,
        accuracy_m: accuracy_m.round(),
        source,
        label: None,
    })
}

async fn reverse_geocode_label(lat: f64, lon: f64) -> Option<String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(2500))
        .user_agent("Zij-Astronomy/0.1")
        .build()
        .ok()?;

    let url = format!(
        "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat={lat:.6}&lon={lon:.6}&zoom=10&accept-language=en"
    );
    let resp = client.get(&url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let json: serde_json::Value = resp.json().await.ok()?;
    let addr = json.get("address")?;
    let city = addr
        .get("city")
        .or_else(|| addr.get("town"))
        .or_else(|| addr.get("village"))
        .or_else(|| addr.get("state"))
        .and_then(|v| v.as_str());
    let country = addr.get("country").and_then(|v| v.as_str());

    match (city, country) {
        (Some(c), Some(co)) => Some(format!("{c}, {co}")),
        (Some(c), None) => Some(c.to_string()),
        (None, Some(co)) => Some(co.to_string()),
        _ => None,
    }
}

#[tauri::command]
pub async fn get_windows_location_cmd(
    reverse_geocode: Option<bool>,
) -> Result<SystemLocationResponse, String> {
    #[cfg(target_os = "windows")]
    {
        let mut loc = tokio::task::spawn_blocking(query_windows_geolocator)
            .await
            .map_err(|e| format!("Location task panicked: {e}"))??;

        // Only query Nominatim when explicitly opted in by the user
        if reverse_geocode.unwrap_or(false) {
            loc.label = reverse_geocode_label(loc.latitude_deg, loc.longitude_deg).await;
        }
        Ok(loc)
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = reverse_geocode;
        Err("Native Windows Geolocation is only available on Windows.".to_string())
    }
}

#[tauri::command]
pub fn open_location_settings_cmd() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg("ms-settings:privacy-location")
            .spawn()
            .map_err(|e| format!("Failed opening Windows Location Settings: {e}"))?;
        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        Err("Opening Windows Location Settings is only supported on Windows.".to_string())
    }
}
