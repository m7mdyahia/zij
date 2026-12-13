//! 3D Sun-Path, Celestial Dome, Analemma, and Gnomon Shadow data generator.
//!
//! Pure Rust, WASM-clean (`rayon` gated behind `parallel`), producing all 3D curves,
//! prayer/Qiblah event nodes, solstice/equinox bands, 24 hourly analemmas, and 2D chart
//! series (day-length & Equation of Time) in a single < 20 ms call.

use crate::ephemeris::EphemerisProvider;
use crate::error::Result;
use crate::events::rise_set::{
    compute_rise_transit_set, BodyKind, RiseTransitSetOptions,
};
use crate::events::solver::apparent_equatorial;
use crate::frames::gast_iau2006;
use crate::qiblah::{qiblah_bearing, qiblah_sun_times, KAABA_WGS84};
use crate::refraction::{BennettSaemundssonRefraction, GeometricRefraction, RefractionModel};
use crate::salat::{compute_prayer_times, format_hh_mm_ss, AsrMadhab, SalatConfig};
use crate::time::{CalendarDate, DeltaTProvider, TimeInstant};
use crate::topocentric::{equatorial_to_horizontal, geocentric_to_topocentric_equatorial};
use crate::trace::{ExplainableResult, ModelProvenance, TraceStep};
use crate::units::{Degrees, JulianDay, ObserverLocation, Radians};
use serde::{Deserialize, Serialize};

#[cfg(feature = "parallel")]
use rayon::prelude::*;

/// Single point on the celestial dome (apparent altitude & azimuth).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkyPoint {
    pub minute_of_day: f32,
    pub alt_deg: f32,
    pub az_deg: f32,
    pub is_above_horizon: bool,
}

/// Named astronomical / Islamic event node along the diurnal arc.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkyEventMarker {
    pub kind: String,
    pub alt_deg: f32,
    pub az_deg: f32,
    pub local_time_str: String,
    pub minute_of_day: f32,
}

/// One hourly analemma figure-8 curve across the year.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalemmaCurve {
    pub hour: u8,
    pub points: Vec<SkyPoint>,
}

/// Annual day-length & solar analemma (Equation of Time vs. Declination) sample.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnualMetricPoint {
    pub day_of_year: u16,
    pub daylight_hours: f32,
    pub declination_deg: f32,
    pub eot_minutes: f32,
}

/// Cached per-location/year annual solar dome geometry & 2D chart datasets.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnualSunMesh {
    pub year: i32,
    pub summer_solstice: Vec<SkyPoint>,
    pub equinox: Vec<SkyPoint>,
    pub winter_solstice: Vec<SkyPoint>,
    pub analemmas: Vec<AnalemmaCurve>,
    pub annual_metrics: Vec<AnnualMetricPoint>,
}

/// Complete 3D Sun-Path & Gnomon Shadow payload for a given date & observer.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SunPath3DData {
    pub day_of_year: u16,
    pub day_curve: Vec<SkyPoint>,
    pub moon_curve: Option<Vec<SkyPoint>>,
    pub event_markers: Vec<SkyEventMarker>,
    pub annual_mesh: Option<AnnualSunMesh>,
    pub qiblah_bearing_deg: f32,
    pub daylight_hours: f32,
    pub noon_shadow_ratio: f32,
    pub asr_shafii_shadow_ratio: f32,
    pub asr_hanafi_shadow_ratio: f32,
    pub declination_noon_deg: f32,
    pub eot_noon_minutes: f32,
}

/// Evaluates apparent topocentric `(alt_deg, az_deg)` of `body` at `jd_ut`.
fn sample_sky_point(
    jd_ut: JulianDay,
    minute_of_day: f32,
    body: BodyKind,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<SkyPoint> {
    let inst = TimeInstant::from_ut1(jd_ut, delta_t);
    let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt);
    let geo = apparent_equatorial(ephemeris, body, inst.jd_tt)?;
    let topo = geocentric_to_topocentric_equatorial(geo, gast, observer);
    let hz = equatorial_to_horizontal(topo, gast, observer);
    let alt_deg = if hz.altitude.to_degrees().0 > -2.0 {
        refraction
            .geometric_to_apparent(hz.altitude, observer)
            .to_degrees()
            .0
    } else {
        hz.altitude.to_degrees().0
    };
    let az_deg = hz.azimuth.to_degrees().0;
    Ok(SkyPoint {
        minute_of_day,
        alt_deg: alt_deg as f32,
        az_deg: az_deg as f32,
        is_above_horizon: alt_deg >= 0.0,
    })
}

fn sample_day_curve(
    date: CalendarDate,
    body: BodyKind,
    step_minutes: usize,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<Vec<SkyPoint>> {
    let jd0_ut = CalendarDate::new(date.year, date.month, date.day, 0.0)?.to_jd().0
        - observer.utc_offset_hours / 24.0;
    let count = (1440 / step_minutes) + 1;
    let mut pts = Vec::with_capacity(count);
    for i in 0..count {
        let m = (i * step_minutes) as f64;
        let jd_ut = JulianDay(jd0_ut + m / 1440.0);
        pts.push(sample_sky_point(
            jd_ut,
            m as f32,
            body,
            observer,
            ephemeris,
            delta_t,
            refraction,
        )?);
    }
    Ok(pts)
}

/// Computes day-of-year `1..=366` for a Gregorian date.
pub fn day_of_year(year: i32, month: u8, day: u8) -> u16 {
    let jd_cur = CalendarDate::new(year, month, day, 0.0)
        .map(|d| d.to_jd().0)
        .unwrap_or(0.0);
    let jd_jan1 = CalendarDate::new(year, 1, 1, 0.0)
        .map(|d| d.to_jd().0)
        .unwrap_or(0.0);
    ((jd_cur - jd_jan1).round() as i32 + 1).clamp(1, 366) as u16
}

/// Computes the complete 3D Sun-Path, Celestial Dome, and Gnomon Shadow dataset.
#[allow(clippy::too_many_arguments)]
pub fn compute_sun_path_3d(
    date: CalendarDate,
    observer: &ObserverLocation,
    salat_config: SalatConfig,
    include_annual_mesh: bool,
    include_moon_arc: bool,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<ExplainableResult<SunPath3DData>> {
    // Fast Bennett refraction for dense visualization curves unless caller selected Geometric (airless)
    let is_airless = refraction.refraction_from_apparent(Radians(0.0), observer).0 == 0.0;
    let curve_refr: &dyn RefractionModel = if is_airless {
        &GeometricRefraction
    } else {
        &BennettSaemundssonRefraction
    };

    // 1. Daily Sun curve (145 points, every 10 minutes across 00:00..=24:00)
    let day_curve = sample_day_curve(
        date,
        BodyKind::Sun,
        10,
        observer,
        ephemeris,
        delta_t,
        curve_refr,
    )?;

    // 2. Optional Moon curve (97 points, every 15 minutes)
    let moon_curve = if include_moon_arc {
        Some(sample_day_curve(
            date,
            BodyKind::Moon,
            15,
            observer,
            ephemeris,
            delta_t,
            curve_refr,
        )?)
    } else {
        None
    };

    // 3. Exact Prayer Times (both Shafi'i and Hanafi Asr) & Qiblah Sun/Shadow times
    let mut cfg_shafii = salat_config;
    cfg_shafii.asr_madhab = AsrMadhab::Standard;
    let prayers_shafii =
        compute_prayer_times(date, observer, cfg_shafii, ephemeris, delta_t, refraction)?;

    let mut cfg_hanafi = salat_config;
    cfg_hanafi.asr_madhab = AsrMadhab::Hanafi;
    let prayers_hanafi =
        compute_prayer_times(date, observer, cfg_hanafi, ephemeris, delta_t, refraction)?;

    let qiblah_res = qiblah_bearing(observer, KAABA_WGS84);
    let qiblah_times = qiblah_sun_times(date, observer, KAABA_WGS84, ephemeris, delta_t)?;

    // Civil (-6°) and Nautical (-12°) twilight
    let civil_rts = compute_rise_transit_set(
        date,
        BodyKind::Sun,
        observer,
        ephemeris,
        delta_t,
        refraction,
        RiseTransitSetOptions {
            target_altitude: Some(Degrees(-6.0).to_radians()),
            apply_elevation_dip: false,
            legacy_dip_formula: false,
        },
    )?;
    let nautical_rts = compute_rise_transit_set(
        date,
        BodyKind::Sun,
        observer,
        ephemeris,
        delta_t,
        refraction,
        RiseTransitSetOptions {
            target_altitude: Some(Degrees(-12.0).to_radians()),
            apply_elevation_dip: false,
            legacy_dip_formula: false,
        },
    )?;

    let jd0_ut = CalendarDate::new(date.year, date.month, date.day, 0.0)?.to_jd().0
        - observer.utc_offset_hours / 24.0;

    let mut event_markers = Vec::with_capacity(14);
    let mut push_marker = |kind: &str, local_h: Option<f64>| -> Result<()> {
        if let Some(h) = local_h {
            let jd_ut = JulianDay(jd0_ut + h / 24.0);
            let pt = sample_sky_point(
                jd_ut,
                (h * 60.0) as f32,
                BodyKind::Sun,
                observer,
                ephemeris,
                delta_t,
                refraction,
            )?;
            event_markers.push(SkyEventMarker {
                kind: kind.to_string(),
                alt_deg: pt.alt_deg,
                az_deg: pt.az_deg,
                local_time_str: format_hh_mm_ss(h),
                minute_of_day: (h * 60.0) as f32,
            });
        }
        Ok(())
    };

    let ps = prayers_shafii.value;
    push_marker("Fajr", ps.fajr.occurred())?;
    push_marker("NauticalDawn", nautical_rts.rise_local_hours.occurred())?;
    push_marker("CivilDawn", civil_rts.rise_local_hours.occurred())?;
    push_marker("Shurooq", ps.shurooq.occurred())?;
    push_marker("Dhuhr", ps.dhuhr.occurred())?;
    push_marker("AsrShafii", ps.asr.occurred())?;
    push_marker("AsrHanafi", prayers_hanafi.value.asr.occurred())?;
    push_marker("Maghrib", ps.maghrib.occurred())?;
    push_marker("CivilDusk", civil_rts.set_local_hours.occurred())?;
    push_marker("NauticalDusk", nautical_rts.set_local_hours.occurred())?;
    push_marker("Isha", ps.isha.occurred())?;
    push_marker("QiblahSun", qiblah_times.sun_at_qiblah_local_hours)?;
    push_marker("QiblahShadow", qiblah_times.shadow_at_qiblah_local_hours)?;

    // Daylight duration & Solar Noon shadow ratio / declination / Equation of Time
    let daylight_hours = match (ps.shurooq.occurred(), ps.maghrib.occurred()) {
        (Some(sr), Some(ss)) => (ss - sr).rem_euclid(24.0) as f32,
        _ => {
            // Polar day or polar night
            let above_count = day_curve.iter().filter(|p| p.is_above_horizon).count();
            if above_count > day_curve.len() / 2 { 24.0 } else { 0.0 }
        }
    };

    let noon_h = ps.dhuhr.occurred().unwrap_or(12.0);
    let noon_jd_ut = JulianDay(jd0_ut + noon_h / 24.0);
    let noon_inst = TimeInstant::from_ut1(noon_jd_ut, delta_t);
    let sun_noon_eq = apparent_equatorial(ephemeris, BodyKind::Sun, noon_inst.jd_tt)?;
    let dec_noon_deg = sun_noon_eq.dec.to_degrees().0;
    let noon_shadow_ratio = (observer.latitude.to_radians().0 - sun_noon_eq.dec.0)
        .abs()
        .tan() as f32;
    // Equation of Time at solar noon: EoT = (12.0 + tz - lon/15.0 - dhuhr_local) * 60 min
    let mean_noon_local = 12.0 + observer.utc_offset_hours - observer.longitude.0 / 15.0;
    let eot_noon_minutes = ((mean_noon_local - noon_h) * 60.0) as f32;

    // 4. Optional Annual Sun Mesh (solstices, equinox, 24 hourly analemmas, 73 annual metrics)
    let annual_mesh = if include_annual_mesh {
        let year = date.year;
        let summer_solstice = sample_day_curve(
            CalendarDate::new(year, 6, 21, 0.0)?,
            BodyKind::Sun,
            15,
            observer,
            ephemeris,
            delta_t,
            curve_refr,
        )?;
        let equinox = sample_day_curve(
            CalendarDate::new(year, 3, 20, 0.0)?,
            BodyKind::Sun,
            15,
            observer,
            ephemeris,
            delta_t,
            curve_refr,
        )?;
        let winter_solstice = sample_day_curve(
            CalendarDate::new(year, 12, 21, 0.0)?,
            BodyKind::Sun,
            15,
            observer,
            ephemeris,
            delta_t,
            curve_refr,
        )?;

        let jan1_jd0 =
            CalendarDate::new(year, 1, 1, 0.0)?.to_jd().0 - observer.utc_offset_hours / 24.0;

        // 24 hourly analemma curves (37 samples every 10 days, closing loop back to day 0)
        let build_analemma = |hour: u8| -> AnalemmaCurve {
            let mut points = Vec::with_capacity(38);
            for step in 0..=36 {
                let d_offset = (step as f64) * (365.25 / 36.0);
                let jd_ut = JulianDay(jan1_jd0 + d_offset + (hour as f64) / 24.0);
                if let Ok(pt) = sample_sky_point(
                    jd_ut,
                    (hour as f32) * 60.0,
                    BodyKind::Sun,
                    observer,
                    ephemeris,
                    delta_t,
                    curve_refr,
                ) {
                    points.push(pt);
                }
            }
            AnalemmaCurve { hour, points }
        };

        #[cfg(feature = "parallel")]
        let analemmas: Vec<AnalemmaCurve> = (0u8..24).into_par_iter().map(build_analemma).collect();
        #[cfg(not(feature = "parallel"))]
        let analemmas: Vec<AnalemmaCurve> = (0u8..24).map(build_analemma).collect();

        // 73 annual metric points (every 5 days: day-length, declination, EoT)
        let build_metric = |idx: usize| -> AnnualMetricPoint {
            let doy = (idx * 5 + 1).min(365) as u16;
            let jd_noon = JulianDay(jan1_jd0 + ((doy - 1) as f64) + 0.5);
            let inst = TimeInstant::from_ut1(jd_noon, delta_t);
            let sun_eq = apparent_equatorial(ephemeris, BodyKind::Sun, inst.jd_tt).ok();
            let (dec_deg, eot_min, dl_h) = if let Some(eq) = sun_eq {
                let dec = eq.dec.0;
                let phi = observer.latitude.to_radians().0;
                // Sunrise hour angle with standard -0.833° horizon
                let cos_h0 = ((-0.833_f64.to_radians().sin()) - phi.sin() * dec.sin())
                    / (phi.cos() * dec.cos()).max(1e-9);
                let dl = if cos_h0 <= -1.0 {
                    24.0
                } else if cos_h0 >= 1.0 {
                    0.0
                } else {
                    2.0 * cos_h0.acos().to_degrees() / 15.0
                };
                // Equation of Time from GAST vs RA at local mean noon:
                // EoT = (LHA_mean - LHA_true) = (RA_true - (GAST - (UT_rad - pi)))
                let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt).0;
                let ut_frac = (inst.jd_ut1.0 + 0.5).rem_euclid(1.0);
                let lha_true = (gast + observer.longitude.to_radians().0 - eq.ra.0)
                    .rem_euclid(2.0 * std::f64::consts::PI);
                let lha_mean = ((ut_frac * 24.0 + observer.longitude.0 / 15.0 - 12.0) * 15.0)
                    .to_radians()
                    .rem_euclid(2.0 * std::f64::consts::PI);
                let mut diff = lha_true - lha_mean;
                if diff > std::f64::consts::PI {
                    diff -= 2.0 * std::f64::consts::PI;
                } else if diff < -std::f64::consts::PI {
                    diff += 2.0 * std::f64::consts::PI;
                }
                let eot = diff.to_degrees() * 4.0; // 4 minutes per degree
                (dec.to_degrees(), eot, dl)
            } else {
                (0.0, 0.0, 12.0)
            };
            AnnualMetricPoint {
                day_of_year: doy,
                daylight_hours: dl_h as f32,
                declination_deg: dec_deg as f32,
                eot_minutes: eot_min as f32,
            }
        };

        #[cfg(feature = "parallel")]
        let annual_metrics: Vec<AnnualMetricPoint> =
            (0usize..74).into_par_iter().map(build_metric).collect();
        #[cfg(not(feature = "parallel"))]
        let annual_metrics: Vec<AnnualMetricPoint> = (0usize..74).map(build_metric).collect();

        Some(AnnualSunMesh {
            year,
            summer_solstice,
            equinox,
            winter_solstice,
            analemmas,
            annual_metrics,
        })
    } else {
        None
    };

    let data = SunPath3DData {
        day_of_year: day_of_year(date.year, date.month, date.day),
        day_curve,
        moon_curve,
        event_markers,
        annual_mesh,
        qiblah_bearing_deg: qiblah_res.value.0 as f32,
        daylight_hours,
        noon_shadow_ratio,
        asr_shafii_shadow_ratio: 1.0 + noon_shadow_ratio,
        asr_hanafi_shadow_ratio: 2.0 + noon_shadow_ratio,
        declination_noon_deg: dec_noon_deg as f32,
        eot_noon_minutes,
    };

    let prov = ModelProvenance {
        ephemeris: ephemeris.name().to_string(),
        delta_t: delta_t.name().to_string(),
        frame: "IAU-2006-2000B-WGS84".to_string(),
        refraction: refraction.name().to_string(),
    };
    let trace = vec![
        TraceStep::new("qiblah_bearing_deg", "Qiblah Bearing (WGS84)", qiblah_res.value.0, "deg"),
        TraceStep::new("daylight_hours", "Daylight Duration", daylight_hours as f64, "h"),
        TraceStep::new("declination_noon_deg", "Solar Declination at Noon", dec_noon_deg, "deg"),
        TraceStep::new("eot_noon_minutes", "Equation of Time at Noon", eot_noon_minutes as f64, "min"),
        TraceStep::new("noon_shadow_ratio", "Solar Noon Gnomon Shadow Ratio (s/h)", noon_shadow_ratio as f64, "ratio")
            .with_citation("Al-Biruni-Gnomon"),
        TraceStep::new("asr_shafii_shadow_ratio", "Asr Shafi'i Shadow Ratio (1 + s_noon)", (1.0 + noon_shadow_ratio) as f64, "ratio"),
        TraceStep::new("asr_hanafi_shadow_ratio", "Asr Hanafi Shadow Ratio (2 + s_noon)", (2.0 + noon_shadow_ratio) as f64, "ratio"),
    ];

    Ok(ExplainableResult::new(data, prov).with_trace(trace))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ephemeris::AnalyticEphemeris;
    use crate::refraction::HohenkerkSinclairRefraction;
    use crate::time::IersBulletinADeltaT;

    #[test]
    fn sun_path_3d_generates_curves_analemmas_and_events() {
        let cairo = ObserverLocation::new(30.0569, 31.2228, 50.0, 2.0).unwrap();
        let date = CalendarDate::new(2026, 6, 21, 0.0).unwrap();
        let res = compute_sun_path_3d(
            date,
            &cairo,
            SalatConfig::default(),
            true,
            true,
            &AnalyticEphemeris,
            &IersBulletinADeltaT::builtin(),
            &HohenkerkSinclairRefraction,
        )
        .unwrap();

        assert_eq!(res.value.day_curve.len(), 145);
        assert_eq!(res.value.moon_curve.as_ref().unwrap().len(), 97);
        let mesh = res.value.annual_mesh.as_ref().unwrap();
        assert_eq!(mesh.analemmas.len(), 24);
        assert_eq!(mesh.summer_solstice.len(), 97);
        assert!(res.value.daylight_hours > 13.5 && res.value.daylight_hours < 14.5);
        assert!(res.value.event_markers.iter().any(|m| m.kind == "Fajr"));
        assert!(res.value.event_markers.iter().any(|m| m.kind == "AsrShafii"));
    }
}
