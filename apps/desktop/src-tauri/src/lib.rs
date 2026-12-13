use serde::{Deserialize, Serialize};
use zij_core::ephemeris::{AnalyticEphemeris, EphemerisProvider};
use zij_core::time::{
    CalendarDate, DeltaTProvider, EspenakMeeusDeltaT, IersBulletinADeltaT, TimeInstant,
};
use zij_core::{ExplainableResult, ModelProvenance, TraceStep};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EphemerisRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub hour_utc: f64,
    /// `"iers"` (default modern Bulletin A) or `"espenak_meeus"` (legacy parity comparison)
    pub delta_t_model: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BodySummary {
    pub lon_deg: f64,
    pub lat_deg: f64,
    pub distance_km: f64,
    pub distance_au: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EphemerisSnapshot {
    pub jd_utc: f64,
    pub jd_tai: f64,
    pub jd_tt: f64,
    pub jd_ut1: f64,
    pub delta_t_sec: f64,
    pub delta_t_legacy_sec: f64,
    pub tai_minus_utc_sec: f64,
    pub sun: BodySummary,
    pub moon: BodySummary,
    pub elongation_deg: f64,
}

/// Thin IPC bridge calling `zij-core` and returning an `ExplainableResult<EphemerisSnapshot>`.
#[tauri::command]
fn get_ephemeris_snapshot(req: EphemerisRequest) -> Result<ExplainableResult<EphemerisSnapshot>, String> {
    let date = CalendarDate::new(req.year, req.month, req.day, req.hour_utc)
        .map_err(|e| e.to_string())?;
    let jd_utc = date.to_jd();

    let iers = IersBulletinADeltaT::builtin();
    let legacy_dt = EspenakMeeusDeltaT;
    let use_legacy = req.delta_t_model.as_deref() == Some("espenak_meeus");
    let dt_provider: &dyn DeltaTProvider = if use_legacy { &legacy_dt } else { &iers };

    let instant = TimeInstant::from_utc(jd_utc, dt_provider);
    let legacy_dt_sec = legacy_dt.delta_t(jd_utc).0;

    let eph = AnalyticEphemeris;
    let sun_state = eph.solar_geocentric(instant.jd_tt).map_err(|e| e.to_string())?;
    let moon_state = eph.lunar_geocentric(instant.jd_tt).map_err(|e| e.to_string())?;

    let (slon, slat, sdist) = sun_state.to_spherical_deg();
    let (mlon, mlat, mdist) = moon_state.to_spherical_deg();
    let elong = (mlon.0 - slon.0).rem_euclid(360.0);

    let snapshot = EphemerisSnapshot {
        jd_utc: instant.jd_utc.0,
        jd_tai: instant.jd_tai.0,
        jd_tt: instant.jd_tt.0,
        jd_ut1: instant.jd_ut1.0,
        delta_t_sec: instant.delta_t.0,
        delta_t_legacy_sec: legacy_dt_sec,
        tai_minus_utc_sec: instant.tai_minus_utc_sec,
        sun: BodySummary {
            lon_deg: slon.0,
            lat_deg: slat.0,
            distance_km: sdist.0,
            distance_au: sdist.to_au().0,
        },
        moon: BodySummary {
            lon_deg: mlon.0,
            lat_deg: mlat.0,
            distance_km: mdist.0,
            distance_au: mdist.to_au().0,
        },
        elongation_deg: elong,
    };

    let provenance = ModelProvenance {
        ephemeris: eph.name().to_string(),
        delta_t: dt_provider.name().to_string(),
        frame: "ApparentEclipticOfDate (IAU 2006/2000A pending Milestone 2)".to_string(),
        refraction: "Hohenkerk-Sinclair (pending Milestone 2)".to_string(),
    };

    let trace = vec![
        TraceStep::new("jd_utc", "Julian Day (UTC)", instant.jd_utc.0, "d")
            .with_citation("Meeus-Ch7"),
        TraceStep::new("tai_minus_utc", "Leap Seconds (TAI - UTC)", instant.tai_minus_utc_sec, "s")
            .with_citation("IERS-Bulletin-C"),
        TraceStep::new("delta_t", "Delta T (TT - UT1)", instant.delta_t.0, "s")
            .with_citation(dt_provider.name()),
        TraceStep::new("jd_tt", "Julian Ephemeris Day (TT/JDE)", instant.jd_tt.0, "d")
            .with_citation("IAU-TT"),
        TraceStep::new("sun_lon", "Geocentric Solar Ecliptic Longitude", slon.0, "deg")
            .with_citation(eph.name()),
        TraceStep::new("moon_lon", "Geocentric Lunar Ecliptic Longitude", mlon.0, "deg")
            .with_citation(eph.name()),
        TraceStep::new("moon_dist", "Geocentric Lunar Distance", mdist.0, "km")
            .with_citation(eph.name()),
        TraceStep::new("elongation", "Lunar-Solar Ecliptic Elongation", elong, "deg")
            .with_citation("Zij-Core"),
    ];

    Ok(ExplainableResult::new(snapshot, provenance).with_trace(trace))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_ephemeris_snapshot])
        .run(tauri::generate_context!())
        .expect("error while running Zij desktop application");
}
