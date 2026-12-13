use crate::data_manager::AppState;
use crate::{ObserverDto, PrayerOffsetsDto};
use serde::Deserialize;
use tauri::State;
use zij_core::events::sun_path::{compute_sun_path_3d, SunPath3DData};
use zij_core::salat::high_lat::HighLatitudeMethod;
use zij_core::salat::{AsrMadhab, SalatConfig, SalatConvention};
use zij_core::time::CalendarDate;
use zij_core::ExplainableResult;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SunPath3DRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub observer: ObserverDto,
    pub prayer_preset: Option<String>,
    pub asr_method: Option<String>,
    #[serde(default)]
    pub high_latitude: Option<String>,
    #[serde(default)]
    pub custom_fajr_angle_deg: Option<f64>,
    #[serde(default)]
    pub custom_isha_angle_deg: Option<f64>,
    #[serde(default)]
    pub elevation_affects_rise_set: Option<bool>,
    #[serde(default)]
    pub offsets: Option<PrayerOffsetsDto>,
    pub include_annual_mesh: bool,
    pub include_moon_arc: bool,
}

#[tauri::command]
pub async fn compute_sun_path_3d_cmd(
    req: SunPath3DRequest,
    state: State<'_, AppState>,
) -> Result<ExplainableResult<SunPath3DData>, String> {
    let observer = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let date = CalendarDate::new(req.year, req.month, req.day, 0.0).map_err(|e| e.to_string())?;
    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());

    let convention = match req.prayer_preset.as_deref().unwrap_or("Egyptian") {
        "MWL" | "Mwl" => SalatConvention::Mwl,
        "ISNA" | "Isna" => SalatConvention::Isna,
        "UmmAlQura" => SalatConvention::UmmAlQura,
        "Egyptian" => SalatConvention::Egyptian,
        "Karachi" => SalatConvention::Karachi,
        "Diyanet" => SalatConvention::Diyanet,
        "Tehran" => SalatConvention::Tehran,
        "Moonsighting" => SalatConvention::Moonsighting,
        "Custom" => SalatConvention::Custom {
            fajr_angle_deg: req.custom_fajr_angle_deg.unwrap_or(18.0).clamp(1.0, 30.0),
            isha_angle_deg: req.custom_isha_angle_deg.unwrap_or(18.0).clamp(1.0, 30.0),
            isha_minutes_after_maghrib: None,
        },
        _ => SalatConvention::AccurateTimesDefault,
    };
    let asr_madhab = match req.asr_method.as_deref().unwrap_or("Standard") {
        "Hanafi" | "hanafi" => AsrMadhab::Hanafi,
        _ => AsrMadhab::Standard,
    };
    let high_latitude = match req.high_latitude.as_deref().unwrap_or("NearestLatitudeMWL2009") {
        "MiddleOfNight" => HighLatitudeMethod::MiddleOfNight,
        "OneSeventh" | "OneSeventhOfNight" => HighLatitudeMethod::OneSeventhOfNight,
        "AngleBased" => HighLatitudeMethod::AngleBased,
        "None" => HighLatitudeMethod::None,
        _ => HighLatitudeMethod::NearestLatitudeMwl2009 {
            reference_lat_deg: 48.0,
        },
    };
    let cfg = SalatConfig {
        convention,
        asr_madhab,
        high_latitude,
        offsets: req.offsets.unwrap_or_default().into_core(),
        elevation_affects_rise_set: req.elevation_affects_rise_set.unwrap_or(false),
        ..Default::default()
    };

    let include_annual = req.include_annual_mesh;
    let include_moon = req.include_moon_arc;
    let refr = req.observer.refraction_model();
    tokio::task::spawn_blocking(move || {
        compute_sun_path_3d(
            date,
            &observer,
            cfg,
            include_annual,
            include_moon,
            eph.as_ref(),
            dt_provider.as_ref(),
            refr,
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Sun-path task panicked: {e}"))?
}
