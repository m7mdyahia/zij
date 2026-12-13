use crate::data_manager::AppState;
use crate::ObserverDto;
use serde::Deserialize;
use tauri::State;
use zij_core::hijri::{
    compute_dual_month_grid, convert_gregorian_all_methods, convert_hijri_all_methods,
    DualMonthGrid, HijriCalendarMethod, HijriConversionComparison, HijriMethodResult,
};
use zij_core::refraction::HohenkerkSinclairRefraction;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GregorianToHijriRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub observer: ObserverDto,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HijriToGregorianRequest {
    pub hijri_year: i32,
    pub hijri_month: u8,
    pub hijri_day: u8,
    pub observer: ObserverDto,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DualMonthGridRequest {
    pub year: i32,
    pub month: u8,
    pub method: String,
    pub observer: ObserverDto,
}

fn parse_method(s: &str) -> HijriCalendarMethod {
    match s {
        "TabularApproximate" => HijriCalendarMethod::TabularApproximate,
        "CrescentVisibility" => HijriCalendarMethod::CrescentVisibility,
        "UnifiedHijriEastern" => HijriCalendarMethod::UnifiedHijriEastern,
        "UnifiedHijriWestern" => HijriCalendarMethod::UnifiedHijriWestern,
        _ => HijriCalendarMethod::UmmAlQura,
    }
}

#[tauri::command]
pub async fn convert_gregorian_to_hijri_all_cmd(
    req: GregorianToHijriRequest,
    state: State<'_, AppState>,
) -> Result<HijriConversionComparison, String> {
    let obs = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let (eph, dt) = state.snapshot_providers(req.observer.delta_t_model.as_deref());
    tokio::task::spawn_blocking(move || {
        let refr = HohenkerkSinclairRefraction;
        convert_gregorian_all_methods(
            req.year,
            req.month,
            req.day,
            &obs,
            eph.as_ref(),
            dt.as_ref(),
            &refr,
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Hijri conversion task panicked: {e}"))?
}

#[tauri::command]
pub async fn convert_hijri_to_gregorian_all_cmd(
    req: HijriToGregorianRequest,
    state: State<'_, AppState>,
) -> Result<Vec<HijriMethodResult>, String> {
    let obs = req.observer.to_location()?;
    let (eph, dt) = state.snapshot_providers(req.observer.delta_t_model.as_deref());
    tokio::task::spawn_blocking(move || {
        let refr = HohenkerkSinclairRefraction;
        convert_hijri_all_methods(
            req.hijri_year,
            req.hijri_month,
            req.hijri_day,
            &obs,
            eph.as_ref(),
            dt.as_ref(),
            &refr,
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Hijri conversion task panicked: {e}"))?
}

#[tauri::command]
pub async fn get_dual_month_grid_cmd(
    req: DualMonthGridRequest,
    state: State<'_, AppState>,
) -> Result<DualMonthGrid, String> {
    let obs = req.observer.to_location_for_date(req.year, req.month, 1)?;
    let (eph, dt) = state.snapshot_providers(req.observer.delta_t_model.as_deref());
    tokio::task::spawn_blocking(move || {
        let refr = HohenkerkSinclairRefraction;
        let method = parse_method(&req.method);
        compute_dual_month_grid(
            req.year,
            req.month,
            method,
            &obs,
            eph.as_ref(),
            dt.as_ref(),
            &refr,
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Dual month grid task panicked: {e}"))?
}
