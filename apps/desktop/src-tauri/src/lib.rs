mod data_manager;
mod hijri_cmd;
mod horizons;
mod location_cmd;
mod preferences_cmd;
mod sun_path_cmd;
mod world_map_fast;

use data_manager::{download_dataset, get_data_status, AppState};
use hijri_cmd::{
    convert_gregorian_to_hijri_all_cmd, convert_hijri_to_gregorian_all_cmd, get_dual_month_grid_cmd,
};
use horizons::verify_vs_nasa_horizons;
use location_cmd::{get_windows_location_cmd, open_location_settings_cmd};
use preferences_cmd::{load_preferences_cmd, save_preferences_cmd};
use sun_path_cmd::compute_sun_path_3d_cmd;
use world_map_fast::compute_hilal_world_map_cmd;
use serde::{Deserialize, Serialize};
use tauri::{Manager, State};
use zij_core::eclipse::{
    compute_local_solar_eclipse, compute_lunar_eclipse, LocalSolarEclipse, LunarEclipse,
};
use zij_core::events::manazil::manzil_for_ecliptic_lon;
use zij_core::events::rise_set::{BodyKind, EventStatus};
use zij_core::events::solver::apparent_equatorial;
use zij_core::frames::{
    equatorial_to_ecliptic, gast_iau2006, mean_obliquity_iau2006, nutation_iau2000b,
};
use zij_core::hilal::{compute_crescent_visibility, CrescentKind, CrescentVisibility};
use zij_core::qiblah::{qiblah_bearing, qiblah_sun_times, KAABA_WGS84};
use zij_core::refraction::{GeometricRefraction, HohenkerkSinclairRefraction, RefractionModel};
use zij_core::salat::high_lat::HighLatitudeMethod;
use zij_core::salat::{
    compute_prayer_times, format_hh_mm, format_hh_mm_ss, AsrMadhab, PrayerOffsets, SalatConfig,
    SalatConvention,
};
use zij_core::time::{jd_to_calendar, CalendarDate, DeltaTProvider, EspenakMeeusDeltaT, TimeInstant};
use zij_core::topocentric::{
    compute_telescope_pointing, equatorial_to_horizontal, geocentric_to_topocentric_equatorial,
    EpochMode, RefractionMode, TelescopePointing,
};
use zij_core::{
    AtmosphereParams, CityShiftMode, Degrees, ExplainableResult, JulianDay, Meters,
    ModelProvenance, ObserverLocation, Radians, TraceStep,
};

fn default_true() -> bool {
    true
}

/// Shared observer DTO sent from the frontend on every calculation request.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObserverDto {
    pub latitude_deg: f64,
    pub longitude_deg: f64,
    pub elevation_m: f64,
    pub utc_offset_hours: f64,
    pub timezone_iana: Option<String>,
    pub city_diameter_km: f64,
    pub city_shift_mode: String,
    pub pressure_mbar: f64,
    pub temperature_c: f64,
    pub humidity_pct: f64,
    pub lapse_rate_k_per_m: f64,
    pub wavelength_um: f64,
    pub delta_t_model: Option<String>,
    #[serde(default = "default_true")]
    pub atmosphere_enabled: bool,
}

/// Resolves the UTC offset (in hours, including DST) for an IANA timezone on a civil date.
pub fn resolve_iana_offset_hours(tz_name: &str, year: i32, month: u8, day: u8) -> Option<f64> {
    use chrono::{NaiveDate, Offset, TimeZone};
    if tz_name.is_empty() || tz_name.eq_ignore_ascii_case("Fixed") {
        return None;
    }
    let tz: chrono_tz::Tz = tz_name.parse().ok()?;
    let nd = NaiveDate::from_ymd_opt(year, month as u32, day as u32)?;
    let ndt = nd.and_hms_opt(12, 0, 0)?;
    let dt = tz
        .from_local_datetime(&ndt)
        .earliest()
        .or_else(|| tz.from_local_datetime(&ndt).latest())?;
    Some(dt.offset().fix().local_minus_utc() as f64 / 3600.0)
}

impl ObserverDto {
    pub fn refraction_model(&self) -> &'static dyn RefractionModel {
        if self.atmosphere_enabled {
            &HohenkerkSinclairRefraction
        } else {
            &GeometricRefraction
        }
    }

    pub fn to_location(&self) -> Result<ObserverLocation, String> {
        self.to_location_with_offset(self.utc_offset_hours)
    }

    pub fn to_location_for_date(&self, year: i32, month: u8, day: u8) -> Result<ObserverLocation, String> {
        let offset = self
            .timezone_iana
            .as_deref()
            .and_then(|tz| resolve_iana_offset_hours(tz, year, month, day))
            .unwrap_or(self.utc_offset_hours);
        self.to_location_with_offset(offset)
    }

    fn to_location_with_offset(&self, utc_offset_hours: f64) -> Result<ObserverLocation, String> {
        let shift_mode = match self.city_shift_mode.as_str() {
            "WestEdgeLegacy" => CityShiftMode::WestEdgeLegacy,
            _ => CityShiftMode::CenterSymmetric,
        };
        let loc = ObserverLocation {
            latitude: Degrees(self.latitude_deg),
            longitude: Degrees(self.longitude_deg),
            elevation: Meters(self.elevation_m),
            utc_offset_hours,
            city_diameter_km: self.city_diameter_km,
            city_shift_mode: shift_mode,
            atmosphere: AtmosphereParams {
                pressure_mbar: self.pressure_mbar,
                temperature_c: self.temperature_c,
                humidity_pct: self.humidity_pct,
                lapse_rate_k_per_m: self.lapse_rate_k_per_m,
                wavelength_um: self.wavelength_um,
            },
        };
        loc.validate().map_err(|e| e.to_string())?;
        Ok(loc)
    }
}

#[tauri::command]
fn resolve_timezone_offset_cmd(
    timezone_iana: String,
    year: i32,
    month: u8,
    day: u8,
) -> Result<f64, String> {
    resolve_iana_offset_hours(&timezone_iana, year, month, day)
        .ok_or_else(|| format!("Invalid or unknown IANA timezone: '{timezone_iana}'"))
}

// ---------------------------------------------------------------------------
// 1. Ephemeris & Time Scales Snapshot (Dashboard)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EphemerisRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub hour_utc: f64,
    pub observer: ObserverDto,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BodySummary {
    pub lon_deg: f64,
    pub lat_deg: f64,
    pub ra_hours: f64,
    pub dec_deg: f64,
    pub alt_deg: f64,
    pub alt_apparent_deg: f64,
    pub az_deg: f64,
    pub refraction_arcmin: f64,
    pub distance_km: f64,
    pub distance_au: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LunarMansionDto {
    pub index: u8,
    pub arabic_name: String,
    pub transliteration: String,
    pub fiducial_star: String,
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
    pub lunar_mansion: LunarMansionDto,
}

#[tauri::command]
async fn get_ephemeris_snapshot(
    req: EphemerisRequest,
    state: State<'_, AppState>,
) -> Result<ExplainableResult<EphemerisSnapshot>, String> {
    let observer = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let date = CalendarDate::new(req.year, req.month, req.day, req.hour_utc)
        .map_err(|e| e.to_string())?;
    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());
    let refr = req.observer.refraction_model();

    tokio::task::spawn_blocking(move || {
        let jd_utc = date.to_jd();
        let instant = TimeInstant::from_utc(jd_utc, dt_provider.as_ref());
        let legacy_dt_sec = EspenakMeeusDeltaT.delta_t(jd_utc).0;

        let jde = instant.jd_tt;
        let nut = nutation_iau2000b(jde);
        let true_eps = Radians(mean_obliquity_iau2006(jde).0 + nut.deps.0);
        let gast = gast_iau2006(instant.jd_ut1, jde);

        let sun_geo =
            apparent_equatorial(eph.as_ref(), BodyKind::Sun, jde).map_err(|e| e.to_string())?;
        let moon_geo =
            apparent_equatorial(eph.as_ref(), BodyKind::Moon, jde).map_err(|e| e.to_string())?;
        let sun_ecl = equatorial_to_ecliptic(sun_geo, true_eps);
        let moon_ecl = equatorial_to_ecliptic(moon_geo, true_eps);

        let sun_topo = geocentric_to_topocentric_equatorial(sun_geo, gast, &observer);
        let moon_topo = geocentric_to_topocentric_equatorial(moon_geo, gast, &observer);
        let sun_hz = equatorial_to_horizontal(sun_topo, gast, &observer);
        let moon_hz = equatorial_to_horizontal(moon_topo, gast, &observer);

        let sun_ref = refr.refraction_from_geometric(sun_hz.altitude, &observer);
        let moon_ref = refr.refraction_from_geometric(moon_hz.altitude, &observer);

        let slon = sun_ecl.lon.to_degrees().normalize_360().0;
        let mlon = moon_ecl.lon.to_degrees().normalize_360().0;
        let elong = (mlon - slon).rem_euclid(360.0);
        let manzil = manzil_for_ecliptic_lon(Degrees(mlon));

        let snapshot = EphemerisSnapshot {
            jd_utc: instant.jd_utc.0,
            jd_tai: instant.jd_tai.0,
            jd_tt: instant.jd_tt.0,
            jd_ut1: instant.jd_ut1.0,
            delta_t_sec: instant.delta_t.0,
            delta_t_legacy_sec: legacy_dt_sec,
            tai_minus_utc_sec: instant.tai_minus_utc_sec,
            sun: BodySummary {
                lon_deg: slon,
                lat_deg: sun_ecl.lat.to_degrees().0,
                ra_hours: sun_topo.ra_hours(),
                dec_deg: sun_topo.dec_deg().0,
                alt_deg: sun_hz.altitude.to_degrees().0,
                alt_apparent_deg: (sun_hz.altitude.0 + sun_ref.0).to_degrees(),
                az_deg: sun_hz.azimuth.to_degrees().normalize_360().0,
                refraction_arcmin: sun_ref.to_degrees().0 * 60.0,
                distance_km: sun_geo.distance_km,
                distance_au: sun_geo.distance_km / zij_core::units::constants::AU_KM,
            },
            moon: BodySummary {
                lon_deg: mlon,
                lat_deg: moon_ecl.lat.to_degrees().0,
                ra_hours: moon_topo.ra_hours(),
                dec_deg: moon_topo.dec_deg().0,
                alt_deg: moon_hz.altitude.to_degrees().0,
                alt_apparent_deg: (moon_hz.altitude.0 + moon_ref.0).to_degrees(),
                az_deg: moon_hz.azimuth.to_degrees().normalize_360().0,
                refraction_arcmin: moon_ref.to_degrees().0 * 60.0,
                distance_km: moon_geo.distance_km,
                distance_au: moon_geo.distance_km / zij_core::units::constants::AU_KM,
            },
            elongation_deg: elong,
            lunar_mansion: LunarMansionDto {
                index: manzil.index,
                arabic_name: manzil.arabic_name.to_string(),
                transliteration: manzil.transliteration.to_string(),
                fiducial_star: manzil.fiducial_star.to_string(),
            },
        };

        let provenance = ModelProvenance {
            ephemeris: eph.name().to_string(),
            delta_t: dt_provider.name().to_string(),
            frame: "IAU-2006/2000B-Topocentric-WGS84".to_string(),
            refraction: refr.name().to_string(),
        };

        let trace = vec![
            TraceStep::new("jd_utc", "Julian Day (UTC)", instant.jd_utc.0, "d")
                .with_citation("Meeus-Ch7"),
            TraceStep::new(
                "tai_minus_utc",
                "Leap Seconds (TAI - UTC)",
                instant.tai_minus_utc_sec,
                "s",
            )
            .with_citation("IERS-Bulletin-C"),
            TraceStep::new("delta_t", "Delta T (TT - UT1)", instant.delta_t.0, "s")
                .with_citation(dt_provider.name()),
            TraceStep::new("jd_tt", "Julian Ephemeris Day (TT/JDE)", instant.jd_tt.0, "d")
                .with_citation("IAU-TT"),
            TraceStep::new("sun_lon", "Solar Apparent Ecliptic Longitude", slon, "deg")
                .with_citation(eph.name()),
            TraceStep::new(
                "sun_alt_app",
                "Solar Apparent Topocentric Altitude",
                snapshot.sun.alt_apparent_deg,
                "deg",
            )
            .with_citation(refr.name()),
            TraceStep::new("moon_lon", "Lunar Apparent Ecliptic Longitude", mlon, "deg")
                .with_citation(eph.name()),
            TraceStep::new(
                "moon_alt_app",
                "Lunar Apparent Topocentric Altitude",
                snapshot.moon.alt_apparent_deg,
                "deg",
            )
            .with_citation(refr.name()),
            TraceStep::new("elongation", "Sun–Moon Ecliptic Elongation", elong, "deg")
                .with_citation("Zij-Core"),
        ];

        Ok(ExplainableResult::new(snapshot, provenance).with_trace(trace))
    })
    .await
    .map_err(|e| format!("Ephemeris task panicked: {e}"))?
}

// ---------------------------------------------------------------------------
// 2. Islamic Prayer Times (Salat)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PrayerOffsetsDto {
    #[serde(default)]
    pub fajr_min: f64,
    #[serde(default)]
    pub shurooq_min: f64,
    #[serde(default)]
    pub dhuhr_min: f64,
    #[serde(default)]
    pub asr_min: f64,
    #[serde(default)]
    pub maghrib_min: f64,
    #[serde(default)]
    pub isha_min: f64,
}

impl PrayerOffsetsDto {
    pub fn into_core(self) -> PrayerOffsets {
        let clamp_min = |v: f64| if v.is_finite() { v.clamp(-60.0, 60.0) } else { 0.0 };
        PrayerOffsets {
            fajr_min: clamp_min(self.fajr_min),
            shurooq_min: clamp_min(self.shurooq_min),
            dhuhr_min: clamp_min(self.dhuhr_min),
            asr_min: clamp_min(self.asr_min),
            maghrib_min: clamp_min(self.maghrib_min),
            isha_min: clamp_min(self.isha_min),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrayerTimesRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub convention: String,
    pub asr_madhab: String,
    pub high_latitude: String,
    #[serde(default)]
    pub custom_fajr_angle_deg: Option<f64>,
    #[serde(default)]
    pub custom_isha_angle_deg: Option<f64>,
    #[serde(default)]
    pub elevation_affects_rise_set: Option<bool>,
    #[serde(default)]
    pub offsets: Option<PrayerOffsetsDto>,
    pub observer: ObserverDto,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrayerTimeEntry {
    pub status: String,
    pub local_hours: Option<f64>,
    pub hh_mm: String,
    pub hh_mm_ss: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrayerTimesResponse {
    pub fajr: PrayerTimeEntry,
    pub shurooq: PrayerTimeEntry,
    pub dhuhr: PrayerTimeEntry,
    pub asr: PrayerTimeEntry,
    pub maghrib: PrayerTimeEntry,
    pub isha: PrayerTimeEntry,
    pub high_latitude_fallback_applied: bool,
}

fn map_event_status(ev: EventStatus<f64>) -> PrayerTimeEntry {
    match ev {
        EventStatus::Occurred(h) => PrayerTimeEntry {
            status: "occurred".to_string(),
            local_hours: Some(h),
            hh_mm: format_hh_mm(h),
            hh_mm_ss: format_hh_mm_ss(h),
        },
        EventStatus::AlwaysAbove => PrayerTimeEntry {
            status: "always_above".to_string(),
            local_hours: None,
            hh_mm: "Up".to_string(),
            hh_mm_ss: "Up".to_string(),
        },
        EventStatus::AlwaysBelow => PrayerTimeEntry {
            status: "always_below".to_string(),
            local_hours: None,
            hh_mm: "Down".to_string(),
            hh_mm_ss: "Down".to_string(),
        },
        EventStatus::AlwaysBright => PrayerTimeEntry {
            status: "always_bright".to_string(),
            local_hours: None,
            hh_mm: "Bright".to_string(),
            hh_mm_ss: "Bright".to_string(),
        },
        EventStatus::AlwaysDark => PrayerTimeEntry {
            status: "always_dark".to_string(),
            local_hours: None,
            hh_mm: "Dark".to_string(),
            hh_mm_ss: "Dark".to_string(),
        },
        EventStatus::None => PrayerTimeEntry {
            status: "none".to_string(),
            local_hours: None,
            hh_mm: "----".to_string(),
            hh_mm_ss: "----".to_string(),
        },
    }
}

#[tauri::command]
async fn compute_prayer_times_cmd(
    req: PrayerTimesRequest,
    state: State<'_, AppState>,
) -> Result<ExplainableResult<PrayerTimesResponse>, String> {
    let observer = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let date = CalendarDate::new(req.year, req.month, req.day, 0.0).map_err(|e| e.to_string())?;

    let convention = match req.convention.as_str() {
        "Egyptian" => SalatConvention::Egyptian,
        "UmmAlQura" => SalatConvention::UmmAlQura,
        "ISNA" | "Isna" => SalatConvention::Isna,
        "Karachi" => SalatConvention::Karachi,
        "Diyanet" => SalatConvention::Diyanet,
        "Tehran" => SalatConvention::Tehran,
        "Moonsighting" => SalatConvention::Moonsighting,
        "MWL" | "Mwl" => SalatConvention::Mwl,
        "Custom" => SalatConvention::Custom {
            fajr_angle_deg: req.custom_fajr_angle_deg.unwrap_or(18.0).clamp(1.0, 30.0),
            isha_angle_deg: req.custom_isha_angle_deg.unwrap_or(18.0).clamp(1.0, 30.0),
            isha_minutes_after_maghrib: None,
        },
        "AccurateTimesDefault" | "AccurateTimes" => SalatConvention::AccurateTimesDefault,
        _ => SalatConvention::Mwl,
    };
    let asr_madhab = match req.asr_madhab.as_str() {
        "hanafi" | "Hanafi" => AsrMadhab::Hanafi,
        _ => AsrMadhab::Standard,
    };
    let high_latitude = match req.high_latitude.as_str() {
        "MiddleOfNight" => HighLatitudeMethod::MiddleOfNight,
        "OneSeventh" | "OneSeventhOfNight" => HighLatitudeMethod::OneSeventhOfNight,
        "AngleBased" => HighLatitudeMethod::AngleBased,
        "None" => HighLatitudeMethod::None,
        _ => HighLatitudeMethod::NearestLatitudeMwl2009 {
            reference_lat_deg: 48.0,
        },
    };
    let config = SalatConfig {
        convention,
        asr_madhab,
        high_latitude,
        offsets: req.offsets.unwrap_or_default().into_core(),
        elevation_affects_rise_set: req.elevation_affects_rise_set.unwrap_or(false),
        elevation_affects_twilight: false,
        legacy_dip_formula: false,
    };

    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());
    let refr = req.observer.refraction_model();
    tokio::task::spawn_blocking(move || {
        let res = compute_prayer_times(
            date,
            &observer,
            config,
            eph.as_ref(),
            dt_provider.as_ref(),
            refr,
        )
        .map_err(|e| e.to_string())?;

        let dto = PrayerTimesResponse {
            fajr: map_event_status(res.value.fajr),
            shurooq: map_event_status(res.value.shurooq),
            dhuhr: map_event_status(res.value.dhuhr),
            asr: map_event_status(res.value.asr),
            maghrib: map_event_status(res.value.maghrib),
            isha: map_event_status(res.value.isha),
            high_latitude_fallback_applied: res.value.high_latitude_fallback_applied,
        };
        Ok(ExplainableResult::new(dto, res.provenance).with_trace(res.trace))
    })
    .await
    .map_err(|e| format!("Prayer times task panicked: {e}"))?
}

// ---------------------------------------------------------------------------
// 3. Crescent (Hilal) Visibility & Parallel World Map
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HilalRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub waxing: bool,
    pub observer: ObserverDto,
}

#[tauri::command]
async fn compute_hilal_cmd(
    req: HilalRequest,
    state: State<'_, AppState>,
) -> Result<ExplainableResult<CrescentVisibility>, String> {
    let observer = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let date = CalendarDate::new(req.year, req.month, req.day, 0.0).map_err(|e| e.to_string())?;
    let kind = if req.waxing {
        CrescentKind::WaxingNewEvening
    } else {
        CrescentKind::WaningOldMorning
    };
    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());
    let refr = req.observer.refraction_model();
    tokio::task::spawn_blocking(move || {
        compute_crescent_visibility(
            date,
            kind,
            &observer,
            eph.as_ref(),
            dt_provider.as_ref(),
            refr,
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Hilal task panicked: {e}"))?
}

// ---------------------------------------------------------------------------
// 4. Qiblah Direction & Sun/Shadow Alignment Times
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QiblahRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub observer: ObserverDto,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QiblahResponse {
    pub bearing_deg: f64,
    pub sun_at_qiblah: Option<String>,
    pub shadow_at_qiblah: Option<String>,
}

#[tauri::command]
async fn compute_qiblah_cmd(
    req: QiblahRequest,
    state: State<'_, AppState>,
) -> Result<ExplainableResult<QiblahResponse>, String> {
    let observer = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let date = CalendarDate::new(req.year, req.month, req.day, 0.0).map_err(|e| e.to_string())?;
    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());

    tokio::task::spawn_blocking(move || {
        let bearing_res = qiblah_bearing(&observer, KAABA_WGS84);
        let times = qiblah_sun_times(
            date,
            &observer,
            KAABA_WGS84,
            eph.as_ref(),
            dt_provider.as_ref(),
        )
        .map_err(|e| e.to_string())?;

        let mut prov = bearing_res.provenance;
        prov.ephemeris = eph.name().to_string();
        prov.delta_t = dt_provider.name().to_string();

        let mut trace = bearing_res.trace;
        if let Some(h) = times.sun_at_qiblah_local_hours {
            trace.push(TraceStep::new("sun_at_qiblah_h", "Sun at Qiblah Local Time", h, "h"));
        }
        if let Some(h) = times.shadow_at_qiblah_local_hours {
            trace.push(TraceStep::new(
                "shadow_at_qiblah_h",
                "Shadow at Qiblah Local Time",
                h,
                "h",
            ));
        }

        let dto = QiblahResponse {
            bearing_deg: times.bearing_deg.0,
            sun_at_qiblah: times.sun_at_qiblah_local_hours.map(format_hh_mm_ss),
            shadow_at_qiblah: times.shadow_at_qiblah_local_hours.map(format_hh_mm_ss),
        };
        Ok(ExplainableResult::new(dto, prov).with_trace(trace))
    })
    .await
    .map_err(|e| format!("Qiblah task panicked: {e}"))?
}

// ---------------------------------------------------------------------------
// 5. Telescope Crescent Pointing
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelescopeRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub hour_utc: f64,
    pub epoch_mode: String,
    pub refraction_mode: String,
    pub observer: ObserverDto,
}

#[tauri::command]
async fn compute_telescope_crescent_cmd(
    req: TelescopeRequest,
    state: State<'_, AppState>,
) -> Result<ExplainableResult<TelescopePointing>, String> {
    let observer = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let date = CalendarDate::new(req.year, req.month, req.day, req.hour_utc)
        .map_err(|e| e.to_string())?;
    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());

    let epoch_mode = if req.epoch_mode == "J2000" {
        EpochMode::J2000
    } else {
        EpochMode::JNow
    };
    let refraction_mode = if !req.observer.atmosphere_enabled || req.refraction_mode == "Airless" {
        RefractionMode::Airless
    } else {
        RefractionMode::Refracted
    };
    let refr = req.observer.refraction_model();

    tokio::task::spawn_blocking(move || {
        let instant = TimeInstant::from_utc(date.to_jd(), dt_provider.as_ref());
        compute_telescope_pointing(
            instant,
            &observer,
            eph.as_ref(),
            refr,
            refraction_mode,
            epoch_mode,
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Telescope task panicked: {e}"))?
}

// ---------------------------------------------------------------------------
// 6. Solar & Lunar Eclipses
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EclipseRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub approx_hour_utc: f64,
    pub observer: ObserverDto,
}

fn format_jd_utc(jd: JulianDay) -> String {
    let d = jd_to_calendar(jd);
    format!("{:04}-{:02}-{:02} {}", d.year, d.month, d.day, format_hh_mm_ss(d.hour))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SolarEclipseResponse {
    pub raw: LocalSolarEclipse,
    pub c1_utc: Option<String>,
    pub c2_utc: Option<String>,
    pub max_utc: Option<String>,
    pub c3_utc: Option<String>,
    pub c4_utc: Option<String>,
}

#[tauri::command]
async fn compute_solar_eclipse_cmd(
    req: EclipseRequest,
    state: State<'_, AppState>,
) -> Result<ExplainableResult<SolarEclipseResponse>, String> {
    let observer = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let approx = CalendarDate::new(req.year, req.month, req.day, req.approx_hour_utc)
        .map_err(|e| e.to_string())?
        .to_jd();
    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());
    let refr = req.observer.refraction_model();

    tokio::task::spawn_blocking(move || {
        let res = compute_local_solar_eclipse(
            approx,
            &observer,
            eph.as_ref(),
            dt_provider.as_ref(),
            refr,
        )
        .map_err(|e| e.to_string())?;

        let v = res.value;
        let dto = SolarEclipseResponse {
            c1_utc: v.c1_partial_begin.map(|c| format_jd_utc(c.jd_ut)),
            c2_utc: v.c2_central_begin.map(|c| format_jd_utc(c.jd_ut)),
            max_utc: v.maximum.map(|c| format_jd_utc(c.jd_ut)),
            c3_utc: v.c3_central_end.map(|c| format_jd_utc(c.jd_ut)),
            c4_utc: v.c4_partial_end.map(|c| format_jd_utc(c.jd_ut)),
            raw: v,
        };
        Ok(ExplainableResult::new(dto, res.provenance).with_trace(res.trace))
    })
    .await
    .map_err(|e| format!("Solar eclipse task panicked: {e}"))?
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LunarEclipseResponse {
    pub raw: LunarEclipse,
    pub p1_utc: Option<String>,
    pub u1_utc: Option<String>,
    pub u2_utc: Option<String>,
    pub max_utc: Option<String>,
    pub u3_utc: Option<String>,
    pub u4_utc: Option<String>,
    pub p4_utc: Option<String>,
}

#[tauri::command]
async fn compute_lunar_eclipse_cmd(
    req: EclipseRequest,
    state: State<'_, AppState>,
) -> Result<ExplainableResult<LunarEclipseResponse>, String> {
    let approx = CalendarDate::new(req.year, req.month, req.day, req.approx_hour_utc)
        .map_err(|e| e.to_string())?
        .to_jd();
    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());

    tokio::task::spawn_blocking(move || {
        let res = compute_lunar_eclipse(approx, eph.as_ref(), dt_provider.as_ref())
            .map_err(|e| e.to_string())?;

        let v = res.value;
        let dto = LunarEclipseResponse {
            p1_utc: v.p1_penumbral_begin.map(format_jd_utc),
            u1_utc: v.u1_umbral_begin.map(format_jd_utc),
            u2_utc: v.u2_totality_begin.map(format_jd_utc),
            max_utc: v.maximum.map(format_jd_utc),
            u3_utc: v.u3_totality_end.map(format_jd_utc),
            u4_utc: v.u4_umbral_end.map(format_jd_utc),
            p4_utc: v.p4_penumbral_end.map(format_jd_utc),
            raw: v,
        };
        Ok(ExplainableResult::new(dto, res.provenance).with_trace(res.trace))
    })
    .await
    .map_err(|e| format!("Lunar eclipse task panicked: {e}"))?
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only http:// and https:// URLs are permitted".into());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("Failed opening URL: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("Failed opening URL: {e}"))?;
    }
    #[cfg(all(unix, not(target_os = "macos"), not(target_os = "android"), not(target_os = "ios")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("Failed opening URL: {e}"))?;
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = url;
        return Err("OPEN_IN_WEBVIEW".into());
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(mobile)]
    let builder = builder.plugin(tauri_plugin_geolocation::init());

    builder
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("zij-data"));
            app.manage(AppState::initialize(data_dir));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_ephemeris_snapshot,
            compute_prayer_times_cmd,
            compute_hilal_cmd,
            compute_hilal_world_map_cmd,
            compute_qiblah_cmd,
            compute_sun_path_3d_cmd,
            compute_telescope_crescent_cmd,
            compute_solar_eclipse_cmd,
            compute_lunar_eclipse_cmd,
            get_data_status,
            download_dataset,
            verify_vs_nasa_horizons,
            open_external_url,
            get_windows_location_cmd,
            open_location_settings_cmd,
            convert_gregorian_to_hijri_all_cmd,
            convert_hijri_to_gregorian_all_cmd,
            get_dual_month_grid_cmd,
            resolve_timezone_offset_cmd,
            load_preferences_cmd,
            save_preferences_cmd
        ])
        .run(tauri::generate_context!())
        .expect("error while running Zij desktop application");
}
