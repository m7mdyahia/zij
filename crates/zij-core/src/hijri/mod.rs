//! Hijri (Islamic Lunar) Calendar & Bidirectional Gregorian Conversion Engine.
//!
//! Implements four distinct calendar methods:
//! 1. **Approximate (Tabular / Kuwaiti Algorithm)**: 30-year arithmetic leap cycle (instant, O(1)).
//! 2. **Crescent Visibility (Local Odeh 2004)**: Astronomical start-of-month when the new crescent
//!    becomes visible (optical aid or naked eye, `V >= -0.97`) at the observer's WGS84 location.
//! 3. **Universal Hejric Calendar (UHC v2.5 — IAC / Mohammad Odeh)**: Two-zone global calendar
//!    (`Eastern Zone` anchored on Mecca/Cairo + Atlantic western coast; `Western Zone` anchored
//!    on Manta/San Francisco + Pacific western coast) using Odeh (2004) `V >= -0.96`.
//! 4. **Official Umm al-Qura (Makkah Astronomical Rule)**: Post-1423 AH rule — geocentric
//!    conjunction before Makkah sunset and Moonset after Makkah sunset (`Lag > 0 min`).

use crate::ephemeris::EphemerisProvider;
use crate::error::Result;
use crate::events::phases::{find_lunar_phase_near, LunarPhaseKind, PhaseFrame};
use crate::events::rise_set::{compute_rise_transit_set, BodyKind, RiseTransitSetOptions};
use crate::events::solver::apparent_equatorial;
use crate::frames::gast_iau2006;
use crate::hilal::criteria::VisibilityCategory;
use crate::hilal::{compute_crescent_visibility, CrescentKind};
use crate::refraction::{BennettSaemundssonRefraction, RefractionModel};
use crate::time::{jd_to_calendar, CalendarDate, DeltaTProvider, TimeInstant};
use crate::topocentric::{equatorial_to_horizontal, geocentric_to_topocentric_equatorial};
use crate::units::{AtmosphereParams, CityShiftMode, Degrees, JulianDay, Meters, ObserverLocation};
use serde::{Deserialize, Serialize};

/// Supported Hijri calendar calculation methods.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum HijriCalendarMethod {
    /// 1. Arithmetic / Tabular Kuwaiti 30-year cycle (approximate).
    TabularApproximate,
    /// 2. Local astronomical crescent visibility (Odeh 2004 at observer location).
    CrescentVisibility,
    /// 3. Universal Hejric Calendar — Eastern Zone (IAC UHC v2.5: Mecca/Cairo + E. Hemisphere Atlantic coast).
    UnifiedHijriEastern,
    /// 4. Universal Hejric Calendar — Western Zone (IAC UHC v2.5: Manta/San Francisco + Americas Pacific coast).
    UnifiedHijriWestern,
    /// 5. Official Umm al-Qura (Makkah conjunction before sunset + moonset after sunset).
    UmmAlQura,
}

/// Hijri date with localized month and weekday names.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HijriDate {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub month_name_en: String,
    pub month_name_ar: String,
    pub weekday_en: String,
    pub weekday_ar: String,
    pub month_length: u8,
}

/// Gregorian civil date summary.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GregorianCivilDate {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub weekday_en: String,
    pub weekday_ar: String,
}

/// Conversion result for a single Hijri calendar method.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HijriMethodResult {
    pub method: HijriCalendarMethod,
    pub hijri: HijriDate,
    pub gregorian: GregorianCivilDate,
    pub conjunction_utc: Option<String>,
    pub month_start_gregorian: String,
    pub note_en: String,
    pub note_ar: String,
}

/// Complete comparison across all four Hijri calendar methods.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HijriConversionComparison {
    pub input_gregorian: GregorianCivilDate,
    pub results: Vec<HijriMethodResult>,
}

const HIJRI_MONTHS_EN: [&str; 12] = [
    "Muharram",
    "Safar",
    "Rabi' al-Awwal",
    "Rabi' al-Thani",
    "Jumada al-Ula",
    "Jumada al-Akhirah",
    "Rajab",
    "Sha'ban",
    "Ramadan",
    "Shawwal",
    "Dhu al-Qi'dah",
    "Dhu al-Hijjah",
];

const HIJRI_MONTHS_AR: [&str; 12] = [
    "محرم",
    "صفر",
    "ربيع الأول",
    "ربيع الآخر",
    "جمادى الأولى",
    "جمادى الآخرة",
    "رجب",
    "شعبان",
    "رمضان",
    "شوال",
    "ذو القعدة",
    "ذو الحجة",
];

const WEEKDAYS_EN: [&str; 7] = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
];

const WEEKDAYS_AR: [&str; 7] = [
    "الإثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
    "الأحد",
];

/// Returns `(English, Arabic)` names for Hijri month `1..=12`.
pub fn hijri_month_names(month: u8) -> (&'static str, &'static str) {
    let idx = month.saturating_sub(1).min(11) as usize;
    (HIJRI_MONTHS_EN[idx], HIJRI_MONTHS_AR[idx])
}

/// Returns `(English, Arabic)` weekday names for an integer Julian Day Number (JDN, noon-based).
pub fn weekday_names_from_jdn(jdn: i64) -> (&'static str, &'static str) {
    let idx = jdn.rem_euclid(7) as usize;
    (WEEKDAYS_EN[idx], WEEKDAYS_AR[idx])
}

/// Converts Gregorian `(year, month, day)` to integer Julian Day Number (JDN at 12:00 UT).
pub fn gregorian_to_jdn(year: i32, month: u8, day: u8) -> i64 {
    let y = year as i64;
    let m = month as i64;
    let d = day as i64;
    let a = (14 - m) / 12;
    let y2 = y + 4800 - a;
    let m2 = m + 12 * a - 3;
    d + (153 * m2 + 2) / 5 + 365 * y2 + y2 / 4 - y2 / 100 + y2 / 400 - 32045
}

/// Converts integer Julian Day Number (JDN) to Gregorian `(year, month, day)`.
pub fn jdn_to_gregorian(jdn: i64) -> (i32, u8, u8) {
    let a = jdn + 32044;
    let b = (4 * a + 3) / 146097;
    let c = a - (146097 * b) / 4;
    let d = (4 * c + 3) / 1461;
    let e = c - (1461 * d) / 4;
    let m = (5 * e + 2) / 153;
    let day = (e - (153 * m + 2) / 5 + 1) as u8;
    let month = (m + 3 - 12 * (m / 10)) as u8;
    let year = (100 * b + d - 4800 + (m / 10)) as i32;
    (year, month, day)
}

fn make_gregorian_civil(jdn: i64) -> GregorianCivilDate {
    let (year, month, day) = jdn_to_gregorian(jdn);
    let (weekday_en, weekday_ar) = weekday_names_from_jdn(jdn);
    GregorianCivilDate {
        year,
        month,
        day,
        weekday_en: weekday_en.to_string(),
        weekday_ar: weekday_ar.to_string(),
    }
}

fn fmt_jdn_iso(jdn: i64) -> String {
    let (y, m, d) = jdn_to_gregorian(jdn);
    format!("{y:04}-{m:02}-{d:02}")
}

fn fmt_jd_utc(jd: JulianDay) -> String {
    let c = jd_to_calendar(jd);
    let total_sec = (c.hour * 3600.0).round() as i32;
    let hh = (total_sec / 3600).clamp(0, 23);
    let mm = ((total_sec % 3600) / 60).clamp(0, 59);
    format!("{:04}-{:02}-{:02} {:02}:{:02} UT", c.year, c.month, c.day, hh, mm)
}

// ---------------------------------------------------------------------------
// Method 1: Approximate Tabular / Kuwaiti Arithmetic Algorithm
// ---------------------------------------------------------------------------

/// Leap year check in the standard 30-year Kuwaiti / Tabular Islamic cycle.
pub fn is_tabular_hijri_leap(year: i32) -> bool {
    let rem = (year as i64).rem_euclid(30);
    matches!(rem, 2 | 5 | 7 | 10 | 13 | 16 | 18 | 21 | 24 | 26 | 29)
}

/// Month length (29 or 30 days) in the Tabular Islamic calendar.
pub fn tabular_hijri_month_length(year: i32, month: u8) -> u8 {
    if month % 2 == 1 || (month == 12 && is_tabular_hijri_leap(year)) {
        30
    } else {
        29
    }
}

/// Converts a Tabular Hijri date to integer Julian Day Number (JDN).
/// Uses the civil Islamic epoch `JDN 1948440` (16 July 622 CE Julian = 1 Muharram 1 AH).
pub fn hijri_tabular_to_jdn(year: i32, month: u8, day: u8) -> i64 {
    let y = year as i64;
    let m = month as i64;
    let d = day as i64;
    let completed_months = m - 1;
    let days_in_months = 29 * completed_months + (completed_months + 1) / 2;
    let leap_days = (3 + 11 * y).div_euclid(30);
    1948440 + (y - 1) * 354 + leap_days + days_in_months + (d - 1)
}

/// Converts an integer Julian Day Number (JDN) to a Tabular Hijri date.
pub fn jdn_to_hijri_tabular(jdn: i64) -> HijriDate {
    let days = jdn - 1948440;
    let cycles = days.div_euclid(10631);
    let mut rem = days.rem_euclid(10631);
    let mut year = cycles * 30 + 1;

    loop {
        let y_len = if is_tabular_hijri_leap(year as i32) { 355 } else { 354 };
        if rem < y_len {
            break;
        }
        rem -= y_len;
        year += 1;
    }

    let mut month: u8 = 1;
    while month < 12 {
        let m_len = tabular_hijri_month_length(year as i32, month) as i64;
        if rem < m_len {
            break;
        }
        rem -= m_len;
        month += 1;
    }

    let day = (rem + 1) as u8;
    let (month_name_en, month_name_ar) = hijri_month_names(month);
    let (weekday_en, weekday_ar) = weekday_names_from_jdn(jdn);
    HijriDate {
        year: year as i32,
        month,
        day,
        month_name_en: month_name_en.to_string(),
        month_name_ar: month_name_ar.to_string(),
        weekday_en: weekday_en.to_string(),
        weekday_ar: weekday_ar.to_string(),
        month_length: tabular_hijri_month_length(year as i32, month),
    }
}

fn next_hijri_ym(year: i32, month: u8) -> (i32, u8) {
    if month >= 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    }
}

fn prev_hijri_ym(year: i32, month: u8) -> (i32, u8) {
    if month <= 1 {
        (year - 1, 12)
    } else {
        (year, month - 1)
    }
}

// ---------------------------------------------------------------------------
// Astronomical Month-Start Solvers (Methods 2, 3, 4)
// ---------------------------------------------------------------------------

fn make_obs(lat: f64, lon: f64, tz: f64, elev: f64) -> ObserverLocation {
    ObserverLocation {
        latitude: Degrees(lat),
        longitude: Degrees(lon),
        elevation: Meters(elev),
        utc_offset_hours: tz,
        city_diameter_km: 0.0,
        city_shift_mode: CityShiftMode::CenterSymmetric,
        atmosphere: AtmosphereParams::default(),
    }
}

fn makkah_observer() -> ObserverLocation {
    make_obs(21.4225, 39.8262, 3.0, 277.0)
}

/// Representative westernmost land coastline anchors of the Eastern Hemisphere (IAC UHC v2.5).
const UHC_EASTERN_COAST: &[(f64, f64, &str, &str)] = &[
    (54.0, -10.0, "Ireland", "أيرلندا"),
    (38.0, -9.5, "Portugal", "البرتغال"),
    (32.53, -9.26, "Morocco", "المغرب"),
    (24.0, -15.5, "Morocco", "المغرب"),
    (20.0, -17.0, "Mauritania", "موريتانيا"),
    (14.7, -17.5, "Senegal", "السنغال"),
    (10.0, -15.0, "Guinea", "غينيا"),
    (6.0, -10.8, "Liberia", "ليبيريا"),
    (-10.0, 13.0, "Angola", "أنغولا"),
    (-22.0, 14.0, "Namibia", "ناميبيا"),
    (-34.36, 18.47, "South Africa", "جنوب أفريقيا"),
];

/// Representative westernmost land coastline anchors of the Western Hemisphere (IAC UHC v2.5).
const UHC_WESTERN_COAST: &[(f64, f64, &str, &str)] = &[
    (60.36, -164.88, "Alaska (USA)", "ألاسكا (الولايات المتحدة)"),
    (54.39, -130.47, "Canada", "كندا"),
    (40.0, -124.4, "California (USA)", "كاليفورنيا (الولايات المتحدة)"),
    (32.0, -117.2, "Baja California (Mexico)", "المكسيك"),
    (24.0, -112.0, "Mexico", "المكسيك"),
    (16.0, -98.0, "Mexico", "المكسيك"),
    (10.0, -85.8, "Costa Rica", "كوستاريكا"),
    (0.0, -80.5, "Ecuador", "الإكوادور"),
    (-12.0, -77.2, "Peru", "بيرو"),
    (-24.0, -70.5, "Chile", "تشيلي"),
    (-40.0, -73.8, "Chile", "تشيلي"),
    (-54.40, -72.32, "Chile", "تشيلي"),
];

/// Evaluates Odeh (2004) V-value at local sunset for a given `(lat, lon)` on civil date `jdn`.
fn uhc_sunset_odeh_v(
    jdn: i64,
    lat: f64,
    lon: f64,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<Option<f64>> {
    let (y, m, d) = jdn_to_gregorian(jdn);
    let date = CalendarDate::new(y, m, d, 0.0)?;
    let obs = make_obs(lat, lon, (lon / 15.0).round(), 0.0);
    let fast_refr = BennettSaemundssonRefraction;
    let sun_rts = compute_rise_transit_set(
        date,
        BodyKind::Sun,
        &obs,
        ephemeris,
        delta_t,
        &fast_refr,
        RiseTransitSetOptions {
            target_altitude: None,
            apply_elevation_dip: false,
            legacy_dip_formula: false,
        },
    )?;
    let Some(sunset_jd) = sun_rts.set_jd_ut else {
        return Ok(None);
    };
    let inst = TimeInstant::from_ut1(sunset_jd, delta_t);
    let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt);
    let sun_geo = apparent_equatorial(ephemeris, BodyKind::Sun, inst.jd_tt)?;
    let moon_geo = apparent_equatorial(ephemeris, BodyKind::Moon, inst.jd_tt)?;
    let sun_topo = geocentric_to_topocentric_equatorial(sun_geo, gast, &obs);
    let moon_topo = geocentric_to_topocentric_equatorial(moon_geo, gast, &obs);
    let sun_hz = equatorial_to_horizontal(sun_topo, gast, &obs);
    let moon_hz = equatorial_to_horizontal(moon_topo, gast, &obs);

    let arcv = (moon_hz.altitude.0 - sun_hz.altitude.0).to_degrees();
    let cos_psi = (sun_topo.dec.0.sin() * moon_topo.dec.0.sin()
        + sun_topo.dec.0.cos() * moon_topo.dec.0.cos() * (sun_topo.ra.0 - moon_topo.ra.0).cos())
    .clamp(-1.0, 1.0);
    let sd_arcmin = crate::topocentric::moon_semi_diameter(moon_topo.distance_km)
        .to_degrees()
        .0
        * 60.0;
    let w = sd_arcmin * (1.0 - cos_psi);
    let arcv_min = -0.1018 * w.powi(3) + 0.7319 * w.powi(2) - 6.3226 * w + 7.1651;
    Ok(Some(arcv - arcv_min))
}

/// Checks whether `sunset > topo_conj` AND `moonset > sunset` on civil date `jdn` at `obs`.
fn uhc_ref_condition_met(
    jdn: i64,
    geo_conj_jd: JulianDay,
    obs: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<bool> {
    let (y, m, d) = jdn_to_gregorian(jdn);
    let date = CalendarDate::new(y, m, d, 0.0)?;
    let fast_refr = BennettSaemundssonRefraction;
    let topo_conj = find_lunar_phase_near(
        geo_conj_jd,
        LunarPhaseKind::NewMoon,
        &PhaseFrame::Topocentric(obs.clone()),
        ephemeris,
        delta_t,
    )
    .map(|p| p.jd_ut)
    .unwrap_or(geo_conj_jd);

    let rts_opts = RiseTransitSetOptions {
        target_altitude: None,
        apply_elevation_dip: false,
        legacy_dip_formula: false,
    };
    let sun_rts = compute_rise_transit_set(
        date,
        BodyKind::Sun,
        obs,
        ephemeris,
        delta_t,
        &fast_refr,
        rts_opts,
    )?;
    let moon_rts = compute_rise_transit_set(
        date,
        BodyKind::Moon,
        obs,
        ephemeris,
        delta_t,
        &fast_refr,
        rts_opts,
    )?;

    match (sun_rts.set_jd_ut, moon_rts.set_jd_ut) {
        (Some(ss), Some(ms)) => {
            // Handle moonset shortly after midnight
            let lag_days = if ms.0 < ss.0 - 0.5 {
                ms.0 + 1.0 - ss.0
            } else {
                ms.0 - ss.0
            };
            Ok(ss.0 > topo_conj.0 && lag_days > 0.0)
        }
        _ => Ok(false),
    }
}

/// Solves IAC Universal Hejric Calendar (UHC v2.5) month start for Eastern or Western Zone.
fn solve_uhc_v25_month_start(
    eastern: bool,
    geo_conj_jd: JulianDay,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<MonthStartInfo> {
    let mecca = makkah_observer();
    let cairo = make_obs(30.0444, 31.2357, 2.0, 23.0);
    let manta = make_obs(-0.9677, -80.7089, -5.0, 6.0);
    let sf = make_obs(37.7749, -122.4194, -8.0, 16.0);

    let base_jdn = (geo_conj_jd.0 + 0.5).floor() as i64;
    let (obs_jdn, strict_valid) = if eastern {
        // UHC v2.5 Eastern Zone: first day Mecca meets sunset>topo_conj & moonset>sunset;
        // strictValid requires BOTH Mecca and Cairo to satisfy on that day.
        let mut chosen = base_jdn + 1;
        for off in -1..=3 {
            let cand = base_jdn + off;
            if uhc_ref_condition_met(cand, geo_conj_jd, &mecca, ephemeris, delta_t)? {
                chosen = cand;
                break;
            }
        }
        let cairo_ok = uhc_ref_condition_met(chosen, geo_conj_jd, &cairo, ephemeris, delta_t)?;
        (chosen, cairo_ok)
    } else {
        // UHC v2.5 Western Zone: earliest day ANY Western reference (Manta or San Francisco) meets condition
        let mut chosen = base_jdn + 1;
        for off in -1..=3 {
            let cand = base_jdn + off;
            if uhc_ref_condition_met(cand, geo_conj_jd, &manta, ephemeris, delta_t)?
                || uhc_ref_condition_met(cand, geo_conj_jd, &sf, ephemeris, delta_t)?
            {
                chosen = cand;
                break;
            }
        }
        (chosen, true)
    };

    let anchors = if eastern {
        UHC_EASTERN_COAST
    } else {
        UHC_WESTERN_COAST
    };
    let mut best_v = f64::NEG_INFINITY;
    let mut best_en = "—";
    let mut best_ar = "—";
    for &(lat, lon, name_en, name_ar) in anchors {
        if let Some(v) = uhc_sunset_odeh_v(obs_jdn, lat, lon, ephemeris, delta_t)? {
            if v > best_v {
                best_v = v;
                best_en = name_en;
                best_ar = name_ar;
            }
        }
    }

    // UHC v2.5 rule: visible if Odeh V >= -0.96
    let visible = best_v >= -0.96;
    let start_jdn = obs_jdn + if strict_valid && visible { 1 } else { 2 };
    let zone_en = if eastern { "Eastern Zone" } else { "Western Zone" };
    let zone_ar = if eastern { "المنطقة الشرقية" } else { "المنطقة الغربية" };
    let vis_en = if best_v >= 5.65 {
        "Naked Eye"
    } else if best_v >= 2.0 {
        "Naked Eye / Telescope"
    } else if best_v >= -0.96 {
        "Telescope"
    } else {
        "Not Visible"
    };
    let vis_ar = if best_v >= 5.65 {
        "عين مجردة"
    } else if best_v >= 2.0 {
        "تلسكوب/عين مجردة"
    } else if best_v >= -0.96 {
        "تلسكوب"
    } else {
        "غير ممكنة"
    };

    Ok(MonthStartInfo {
        start_jdn,
        conj_jd_ut: Some(geo_conj_jd),
        note_en: format!(
            "UHC v2.5 ({zone_en}) · Obs {}: {vis_en} in {best_en} (Odeh V = {best_v:.2}).",
            fmt_jdn_iso(obs_jdn)
        ),
        note_ar: format!(
            "التقويم العالمي UHC ({zone_ar}) · الرصد {}: {vis_ar} في {best_ar} (V = {best_v:.2}).",
            fmt_jdn_iso(obs_jdn)
        ),
    })
}

struct MonthStartInfo {
    start_jdn: i64,
    conj_jd_ut: Option<JulianDay>,
    note_en: String,
    note_ar: String,
}

/// Computes the exact civil Gregorian JDN of Day 1 of `(hijri_year, hijri_month)` under `method`.
fn month_start_jdn(
    method: HijriCalendarMethod,
    hijri_year: i32,
    hijri_month: u8,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<MonthStartInfo> {
    let tab_jdn = hijri_tabular_to_jdn(hijri_year, hijri_month, 1);

    if method == HijriCalendarMethod::TabularApproximate {
        return Ok(MonthStartInfo {
            start_jdn: tab_jdn,
            conj_jd_ut: None,
            note_en: "30-year Kuwaiti arithmetic cycle (no astronomical crescent evaluation).".to_string(),
            note_ar: "دورة حسابية تقليدية من 30 سنة (خوارزمية كويتية تقريبية دون حساب فلكي للهلال).".to_string(),
        });
    }

    // Approximate conjunction is ~1.5 days before the tabular 1st of the month
    let approx_conj_jd = JulianDay((tab_jdn as f64) - 1.5);
    let geo_conj = find_lunar_phase_near(
        approx_conj_jd,
        LunarPhaseKind::NewMoon,
        &PhaseFrame::Geocentric,
        ephemeris,
        delta_t,
    )?;

    // Civil day (UT) containing the geocentric conjunction
    let conj_day_jdn = (geo_conj.jd_ut.0 + 0.5).floor() as i64;

    match method {
        HijriCalendarMethod::TabularApproximate => unreachable!(),

        HijriCalendarMethod::UmmAlQura => {
            let makkah = makkah_observer();
            for offset in 0..=2 {
                let test_jdn = conj_day_jdn + offset;
                let (y, m, d) = jdn_to_gregorian(test_jdn);
                let date = CalendarDate::new(y, m, d, 0.0)?;
                let vis = compute_crescent_visibility(
                    date,
                    CrescentKind::WaxingNewEvening,
                    &makkah,
                    ephemeris,
                    delta_t,
                    refraction,
                )?;
                if vis.value.umm_al_qura.category == VisibilityCategory::EasilyNakedEye {
                    let lag = vis.value.lag_minutes.unwrap_or(0.0);
                    return Ok(MonthStartInfo {
                        start_jdn: test_jdn + 1,
                        conj_jd_ut: Some(geo_conj.jd_ut),
                        note_en: format!(
                            "Makkah rule met on {}: conjunction before sunset & Moonset after sunset (Lag +{:.1} min).",
                            fmt_jdn_iso(test_jdn),
                            lag
                        ),
                        note_ar: format!(
                            "تحقق شرط أم القرى في مكة يوم {}: الاقتران قبل الغروب ومكث القمر بعد الشمس (+{:.1} د).",
                            fmt_jdn_iso(test_jdn),
                            lag
                        ),
                    });
                }
            }
            Ok(MonthStartInfo {
                start_jdn: conj_day_jdn + 2,
                conj_jd_ut: Some(geo_conj.jd_ut),
                note_en: "Umm al-Qura Makkah fallback.".to_string(),
                note_ar: "تقدير تقويم أم القرى لمكة المكرمة.".to_string(),
            })
        }

        HijriCalendarMethod::CrescentVisibility => {
            for offset in 0..=3 {
                let test_jdn = conj_day_jdn + offset;
                let (y, m, d) = jdn_to_gregorian(test_jdn);
                let date = CalendarDate::new(y, m, d, 0.0)?;
                let vis = compute_crescent_visibility(
                    date,
                    CrescentKind::WaxingNewEvening,
                    observer,
                    ephemeris,
                    delta_t,
                    refraction,
                )?;
                let cat = vis.value.odeh.category;
                if matches!(
                    cat,
                    VisibilityCategory::EasilyNakedEye
                        | VisibilityCategory::NakedEyePerfect
                        | VisibilityCategory::OpticalOrNakedEye
                        | VisibilityCategory::OpticalAidOnly
                ) {
                    return Ok(MonthStartInfo {
                        start_jdn: test_jdn + 1,
                        conj_jd_ut: Some(geo_conj.jd_ut),
                        note_en: format!(
                            "Local Odeh (2004) sighting possible on {} (V = {:.2}, ARCV = {:.2}°).",
                            fmt_jdn_iso(test_jdn),
                            vis.value.odeh.metric,
                            vis.value.best_time_arcv_deg
                        ),
                        note_ar: format!(
                            "إمكانية رؤية الهلال محلياً (معيار عودة 2004) مساء {} (V = {:.2}، قوس الرؤية {:.2}°).",
                            fmt_jdn_iso(test_jdn),
                            vis.value.odeh.metric,
                            vis.value.best_time_arcv_deg
                        ),
                    });
                }
            }
            Ok(MonthStartInfo {
                start_jdn: conj_day_jdn + 2,
                conj_jd_ut: Some(geo_conj.jd_ut),
                note_en: "Local crescent visibility fallback.".to_string(),
                note_ar: "تقدير الرؤية المحلية للهلال.".to_string(),
            })
        }

        HijriCalendarMethod::UnifiedHijriEastern => {
            solve_uhc_v25_month_start(true, geo_conj.jd_ut, ephemeris, delta_t)
        }

        HijriCalendarMethod::UnifiedHijriWestern => {
            solve_uhc_v25_month_start(false, geo_conj.jd_ut, ephemeris, delta_t)
        }
    }
}

/// Converts a Gregorian civil date `(year, month, day)` to Hijri under `method`.
#[allow(clippy::too_many_arguments)]
pub fn gregorian_to_hijri(
    year: i32,
    month: u8,
    day: u8,
    method: HijriCalendarMethod,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<HijriMethodResult> {
    let target_jdn = gregorian_to_jdn(year, month, day);
    let greg = make_gregorian_civil(target_jdn);

    if method == HijriCalendarMethod::TabularApproximate {
        let h = jdn_to_hijri_tabular(target_jdn);
        let start_jdn = hijri_tabular_to_jdn(h.year, h.month, 1);
        return Ok(HijriMethodResult {
            method,
            hijri: h,
            gregorian: greg,
            conjunction_utc: None,
            month_start_gregorian: fmt_jdn_iso(start_jdn),
            note_en: "Approximate 30-year Kuwaiti arithmetic cycle.".to_string(),
            note_ar: "الطريقة التقريبية (الحساب الجدولي بدورة 30 سنة).".to_string(),
        });
    }

    // Estimate Hijri (year, month) via tabular, then bracket using exact astronomical month starts
    let est = jdn_to_hijri_tabular(target_jdn);
    let mut hy = est.year;
    let mut hm = est.month;
    let mut cur = month_start_jdn(method, hy, hm, observer, ephemeris, delta_t, refraction)?;

    if target_jdn < cur.start_jdn {
        let (py, pm) = prev_hijri_ym(hy, hm);
        hy = py;
        hm = pm;
        cur = month_start_jdn(method, hy, hm, observer, ephemeris, delta_t, refraction)?;
    } else {
        let (ny, nm) = next_hijri_ym(hy, hm);
        let nxt = month_start_jdn(method, ny, nm, observer, ephemeris, delta_t, refraction)?;
        if target_jdn >= nxt.start_jdn {
            hy = ny;
            hm = nm;
            cur = nxt;
        }
    }

    let (ny, nm) = next_hijri_ym(hy, hm);
    let nxt = month_start_jdn(method, ny, nm, observer, ephemeris, delta_t, refraction)?;
    let month_length = (nxt.start_jdn - cur.start_jdn).clamp(29, 30) as u8;
    let h_day = (target_jdn - cur.start_jdn + 1).clamp(1, 30) as u8;
    let (month_name_en, month_name_ar) = hijri_month_names(hm);
    let (weekday_en, weekday_ar) = weekday_names_from_jdn(target_jdn);

    Ok(HijriMethodResult {
        method,
        hijri: HijriDate {
            year: hy,
            month: hm,
            day: h_day,
            month_name_en: month_name_en.to_string(),
            month_name_ar: month_name_ar.to_string(),
            weekday_en: weekday_en.to_string(),
            weekday_ar: weekday_ar.to_string(),
            month_length,
        },
        gregorian: greg,
        conjunction_utc: cur.conj_jd_ut.map(fmt_jd_utc),
        month_start_gregorian: fmt_jdn_iso(cur.start_jdn),
        note_en: cur.note_en,
        note_ar: cur.note_ar,
    })
}

/// Converts a Hijri date `(hijri_year, hijri_month, hijri_day)` to Gregorian under `method`.
#[allow(clippy::too_many_arguments)]
pub fn hijri_to_gregorian(
    hijri_year: i32,
    hijri_month: u8,
    hijri_day: u8,
    method: HijriCalendarMethod,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<HijriMethodResult> {
    let cur = month_start_jdn(
        method,
        hijri_year,
        hijri_month,
        observer,
        ephemeris,
        delta_t,
        refraction,
    )?;
    let (ny, nm) = next_hijri_ym(hijri_year, hijri_month);
    let nxt = month_start_jdn(method, ny, nm, observer, ephemeris, delta_t, refraction)?;
    let month_length = (nxt.start_jdn - cur.start_jdn).clamp(29, 30) as u8;
    let clamped_day = hijri_day.clamp(1, month_length);
    let target_jdn = cur.start_jdn + (clamped_day as i64) - 1;

    let greg = make_gregorian_civil(target_jdn);
    let (month_name_en, month_name_ar) = hijri_month_names(hijri_month);
    let (weekday_en, weekday_ar) = weekday_names_from_jdn(target_jdn);

    Ok(HijriMethodResult {
        method,
        hijri: HijriDate {
            year: hijri_year,
            month: hijri_month,
            day: clamped_day,
            month_name_en: month_name_en.to_string(),
            month_name_ar: month_name_ar.to_string(),
            weekday_en: weekday_en.to_string(),
            weekday_ar: weekday_ar.to_string(),
            month_length,
        },
        gregorian: greg,
        conjunction_utc: cur.conj_jd_ut.map(fmt_jd_utc),
        month_start_gregorian: fmt_jdn_iso(cur.start_jdn),
        note_en: cur.note_en,
        note_ar: cur.note_ar,
    })
}

/// Evaluates all Hijri calendar methods side-by-side for a Gregorian date
/// (Approximate Tabular, Local Crescent Visibility, UHC Eastern & Western Zones, Official Umm al-Qura).
pub fn convert_gregorian_all_methods(
    year: i32,
    month: u8,
    day: u8,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<HijriConversionComparison> {
    let methods = [
        HijriCalendarMethod::TabularApproximate,
        HijriCalendarMethod::CrescentVisibility,
        HijriCalendarMethod::UnifiedHijriEastern,
        HijriCalendarMethod::UnifiedHijriWestern,
        HijriCalendarMethod::UmmAlQura,
    ];
    let mut results = Vec::with_capacity(5);
    for method in methods {
        results.push(gregorian_to_hijri(
            year, month, day, method, observer, ephemeris, delta_t, refraction,
        )?);
    }
    let jdn = gregorian_to_jdn(year, month, day);
    Ok(HijriConversionComparison {
        input_gregorian: make_gregorian_civil(jdn),
        results,
    })
}

/// Evaluates all Hijri calendar methods side-by-side for a Hijri date.
pub fn convert_hijri_all_methods(
    hijri_year: i32,
    hijri_month: u8,
    hijri_day: u8,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<Vec<HijriMethodResult>> {
    let methods = [
        HijriCalendarMethod::TabularApproximate,
        HijriCalendarMethod::CrescentVisibility,
        HijriCalendarMethod::UnifiedHijriEastern,
        HijriCalendarMethod::UnifiedHijriWestern,
        HijriCalendarMethod::UmmAlQura,
    ];
    let mut results = Vec::with_capacity(5);
    for method in methods {
        results.push(hijri_to_gregorian(
            hijri_year,
            hijri_month,
            hijri_day,
            method,
            observer,
            ephemeris,
            delta_t,
            refraction,
        )?);
    }
    Ok(results)
}

/// Single day cell in a Dual Gregorian + Hijri monthly calendar grid.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DualCalendarDay {
    pub gregorian_year: i32,
    pub gregorian_month: u8,
    pub gregorian_day: u8,
    pub weekday_index: u8, // 0 = Sunday .. 6 = Saturday
    pub hijri_year: i32,
    pub hijri_month: u8,
    pub hijri_day: u8,
    pub hijri_month_name_en: String,
    pub hijri_month_name_ar: String,
}

/// Complete Dual Gregorian + Hijri month grid for a Gregorian `(year, month)`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DualMonthGrid {
    pub gregorian_year: i32,
    pub gregorian_month: u8,
    pub method: HijriCalendarMethod,
    pub hijri_header_en: String,
    pub hijri_header_ar: String,
    pub days: Vec<DualCalendarDay>,
}

/// Computes a full Dual Gregorian + Hijri month grid for `(year, month)` under `method`.
/// Only evaluates the 2–3 overlapping Hijri month boundaries for fast (< 5 ms) rendering.
#[allow(clippy::too_many_arguments)]
pub fn compute_dual_month_grid(
    year: i32,
    month: u8,
    method: HijriCalendarMethod,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<DualMonthGrid> {
    let first_jdn = gregorian_to_jdn(year, month, 1);
    let (ny, nm) = if month >= 12 { (year + 1, 1) } else { (year, month + 1) };
    let next_first_jdn = gregorian_to_jdn(ny, nm, 1);
    let num_days = (next_first_jdn - first_jdn).clamp(28, 31) as usize;

    // Anchor on Day 1 under `method`, then compute the next two Hijri month boundaries
    let day1 = gregorian_to_hijri(year, month, 1, method, observer, ephemeris, delta_t, refraction)?;
    let mut cur_hy = day1.hijri.year;
    let mut cur_hm = day1.hijri.month;
    let mut cur_start_jdn = first_jdn - (day1.hijri.day as i64 - 1);

    let (hy2, hm2) = next_hijri_ym(cur_hy, cur_hm);
    let start2 = month_start_jdn(method, hy2, hm2, observer, ephemeris, delta_t, refraction)?.start_jdn;
    let (hy3, hm3) = next_hijri_ym(hy2, hm2);
    let start3 = month_start_jdn(method, hy3, hm3, observer, ephemeris, delta_t, refraction)?.start_jdn;

    let mut days = Vec::with_capacity(num_days);
    let mut header_en_parts: Vec<String> = Vec::new();
    let mut header_ar_parts: Vec<String> = Vec::new();

    for offset in 0..num_days {
        let jdn = first_jdn + offset as i64;
        if jdn >= start3 {
            cur_hy = hy3;
            cur_hm = hm3;
            cur_start_jdn = start3;
        } else if jdn >= start2 {
            cur_hy = hy2;
            cur_hm = hm2;
            cur_start_jdn = start2;
        }
        let h_day = (jdn - cur_start_jdn + 1).clamp(1, 30) as u8;
        let (mn_en, mn_ar) = hijri_month_names(cur_hm);
        let tag_en = format!("{mn_en} {cur_hy}");
        let tag_ar = format!("{mn_ar} {cur_hy}");
        if !header_en_parts.contains(&tag_en) {
            header_en_parts.push(tag_en);
            header_ar_parts.push(tag_ar);
        }
        // JDN % 7: 0=Mon..6=Sun -> convert to 0=Sun..6=Sat
        let wd_sun0 = ((jdn + 1).rem_euclid(7)) as u8;
        days.push(DualCalendarDay {
            gregorian_year: year,
            gregorian_month: month,
            gregorian_day: (offset + 1) as u8,
            weekday_index: wd_sun0,
            hijri_year: cur_hy,
            hijri_month: cur_hm,
            hijri_day: h_day,
            hijri_month_name_en: mn_en.to_string(),
            hijri_month_name_ar: mn_ar.to_string(),
        });
    }

    Ok(DualMonthGrid {
        gregorian_year: year,
        gregorian_month: month,
        method,
        hijri_header_en: header_en_parts.join(" / "),
        hijri_header_ar: header_ar_parts.join(" / "),
        days,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ephemeris::AnalyticEphemeris;
    use crate::refraction::HohenkerkSinclairRefraction;
    use crate::time::EspenakMeeusDeltaT;

    #[test]
    fn tabular_hijri_roundtrip_and_known_epoch() {
        // 2027-03-08 is near 29 Ramadan 1448 AH
        let jdn = gregorian_to_jdn(2027, 3, 8);
        let h = jdn_to_hijri_tabular(jdn);
        assert_eq!(h.year, 1448);
        assert_eq!(h.month, 9); // Ramadan
        assert_eq!(hijri_tabular_to_jdn(h.year, h.month, h.day), jdn);
    }

    #[test]
    fn all_four_methods_convert_2027_03_08_ramadan_1448() {
        let eph = AnalyticEphemeris;
        let dt = EspenakMeeusDeltaT;
        let refr = HohenkerkSinclairRefraction;
        let obs = makkah_observer();

        let cmp = convert_gregorian_all_methods(2027, 3, 8, &obs, &eph, &dt, &refr).unwrap();
        assert_eq!(cmp.results.len(), 5);
        for r in &cmp.results {
            assert_eq!(r.hijri.year, 1448);
            assert!(r.hijri.month == 9 || r.hijri.month == 10);
            assert!((1..=30).contains(&r.hijri.day));
        }

        // Roundtrip Hijri -> Gregorian for 1 Shawwal 1448 under Umm al-Qura
        let eid = hijri_to_gregorian(
            1448,
            10,
            1,
            HijriCalendarMethod::UmmAlQura,
            &obs,
            &eph,
            &dt,
            &refr,
        )
        .unwrap();
        assert_eq!(eid.gregorian.year, 2027);
        assert_eq!(eid.gregorian.month, 3);
        assert!((8..=10).contains(&eid.gregorian.day));
    }
}
