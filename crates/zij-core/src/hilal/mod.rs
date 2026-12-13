//! Crescent (*Hilal*) visibility solver (waxing new evening & waning old morning crescents).

pub mod criteria;
pub mod world_map;

use crate::ephemeris::EphemerisProvider;
use crate::error::Result;
use crate::events::phases::{find_lunar_phase_near, LunarPhaseKind, PhaseFrame};
use crate::events::rise_set::{
    compute_rise_transit_set, BodyKind, RiseTransitSetOptions,
};
use crate::events::solver::apparent_equatorial;
use crate::frames::gast_iau2006;
use crate::hilal::criteria::{
    evaluate_mabims, evaluate_odeh, evaluate_saao, evaluate_umm_al_qura, evaluate_yallop,
    CriterionVerdict, VisibilityCategory, VisibilityCriterion,
};
use crate::refraction::RefractionModel;
use crate::time::{CalendarDate, DeltaTProvider, TimeInstant};
use crate::topocentric::{
    equatorial_to_horizontal, geocentric_to_topocentric_equatorial, horizontal_parallax,
    moon_semi_diameter,
};
use crate::trace::{ExplainableResult, ModelProvenance, TraceStep};
use crate::units::{constants::AU_KM, JulianDay, ObserverLocation};
use serde::{Deserialize, Serialize};

pub use world_map::{compute_crescent_world_map, CrescentWorldMap, MapCell};

/// Waxing (new evening) or waning (old morning) crescent observation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CrescentKind {
    WaxingNewEvening,
    WaningOldMorning,
}

/// Complete crescent visibility report at both Sunset/Sunrise and Best Time.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CrescentVisibility {
    pub kind: CrescentKind,
    pub geocentric_conjunction_jd_ut: JulianDay,
    pub topocentric_conjunction_jd_ut: JulianDay,
    pub sun_event_local_hours: Option<f64>,
    pub moon_event_local_hours: Option<f64>,
    pub best_time_local_hours: Option<f64>,
    /// Moon age in hours at Sunset (waxing: `sunset - conj`) or Sunrise (waning: `conj - sunrise`) from Geocentric conjunction.
    pub moon_age_hours: Option<f64>,
    /// Moon age in hours from Topocentric conjunction.
    pub topocentric_moon_age_hours: Option<f64>,
    /// Lag time in minutes (`moonset - sunset` for waxing; `sunrise - moonrise` for waning).
    pub lag_minutes: Option<f64>,
    /// Topocentric metrics evaluated at Best Time (used by Odeh & Yallop).
    pub best_time_arcv_deg: f64,
    pub best_time_daz_deg: f64,
    pub best_time_arcl_deg: f64,
    pub best_time_width_arcmin: f64,
    pub best_time_moon_alt_deg: f64,
    pub best_time_illumination_pct: f64,
    pub best_time_magnitude: f64,
    pub moon_sd_arcmin: f64,
    pub moon_hp_arcmin: f64,
    pub moon_distance_km: f64,
    /// Geocentric metrics evaluated at Best Time (parallax-free center-of-Earth frame).
    pub geocentric_arcv_deg: f64,
    pub geocentric_daz_deg: f64,
    pub geocentric_arcl_deg: f64,
    pub geocentric_width_arcmin: f64,
    pub geocentric_moon_alt_deg: f64,
    pub geocentric_moon_sd_arcmin: f64,
    /// Sunset (or Sunrise for waning) metrics used by Neo-MABIMS (2021) & SAAO (Caldwell & Laney 2001).
    pub sunset_moon_alt_deg: f64,
    pub sunset_arcl_deg: f64,
    pub sunset_dalt_deg: f64,
    pub sunset_daz_deg: f64,
    pub geocentric_sunset_moon_alt_deg: f64,
    pub geocentric_sunset_arcl_deg: f64,
    pub geocentric_sunset_dalt_deg: f64,
    pub geocentric_sunset_daz_deg: f64,
    pub odeh: CriterionVerdict,
    pub yallop: CriterionVerdict,
    pub saao: CriterionVerdict,
    pub mabims: CriterionVerdict,
    pub umm_al_qura: CriterionVerdict,
    pub geocentric_odeh: CriterionVerdict,
    pub geocentric_yallop: CriterionVerdict,
    pub geocentric_saao: CriterionVerdict,
    pub geocentric_mabims: CriterionVerdict,
}

/// Computes full crescent visibility geometry and verdicts across Odeh, Yallop, SAAO, MABIMS, and Umm al-Qura.
pub fn compute_crescent_visibility(
    date: CalendarDate,
    kind: CrescentKind,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<ExplainableResult<CrescentVisibility>> {
    let rts_opts = RiseTransitSetOptions {
        target_altitude: None,
        apply_elevation_dip: true,
        legacy_dip_formula: false,
    };
    let sun_rts = compute_rise_transit_set(
        date,
        BodyKind::Sun,
        observer,
        ephemeris,
        delta_t,
        refraction,
        rts_opts,
    )?;
    let moon_rts = compute_rise_transit_set(
        date,
        BodyKind::Moon,
        observer,
        ephemeris,
        delta_t,
        refraction,
        rts_opts,
    )?;

    let (sun_ev_h, sun_ev_jd, moon_ev_h, moon_ev_jd) = match kind {
        CrescentKind::WaxingNewEvening => (
            sun_rts.set_local_hours.occurred(),
            sun_rts.set_jd_ut,
            moon_rts.set_local_hours.occurred(),
            moon_rts.set_jd_ut,
        ),
        CrescentKind::WaningOldMorning => (
            sun_rts.rise_local_hours.occurred(),
            sun_rts.rise_jd_ut,
            moon_rts.rise_local_hours.occurred(),
            moon_rts.rise_jd_ut,
        ),
    };

    let ref_jd = sun_ev_jd.unwrap_or_else(|| {
        JulianDay(
            CalendarDate::new(date.year, date.month, date.day, 18.0)
                .unwrap()
                .to_jd()
                .0
                - observer.utc_offset_hours / 24.0,
        )
    });

    // Find nearest geocentric & topocentric New Moon conjunction
    let geo_conj = find_lunar_phase_near(
        ref_jd,
        LunarPhaseKind::NewMoon,
        &PhaseFrame::Geocentric,
        ephemeris,
        delta_t,
    )?;
    let topo_conj = find_lunar_phase_near(
        geo_conj.jd_ut,
        LunarPhaseKind::NewMoon,
        &PhaseFrame::Topocentric(observer.clone()),
        ephemeris,
        delta_t,
    )
    .unwrap_or(geo_conj);

    let (lag_min, best_h, best_jd_ut, age_h, topo_age_h) = match (sun_ev_h, sun_ev_jd, moon_ev_h, moon_ev_jd) {
        (Some(sh), Some(sjd), Some(mh), Some(mjd)) => {
            let mut lag_h = match kind {
                CrescentKind::WaxingNewEvening => mh - sh,
                CrescentKind::WaningOldMorning => sh - mh,
            };
            // Handle moonset shortly after midnight (e.g., sunset 22:00, moonset 00:30)
            if lag_h < -12.0 {
                lag_h += 24.0;
            } else if lag_h > 12.0 {
                lag_h -= 24.0;
            }
            let best_offset_h = (4.0 / 9.0) * lag_h.max(0.0);
            let bh = match kind {
                CrescentKind::WaxingNewEvening => (sh + best_offset_h).rem_euclid(24.0),
                CrescentKind::WaningOldMorning => (sh - best_offset_h).rem_euclid(24.0),
            };
            let bjd = match kind {
                CrescentKind::WaxingNewEvening => JulianDay(sjd.0 + best_offset_h / 24.0),
                CrescentKind::WaningOldMorning => JulianDay(sjd.0 - best_offset_h / 24.0),
            };
            let _ = mjd;
            let age = match kind {
                CrescentKind::WaxingNewEvening => (sjd.0 - geo_conj.jd_ut.0) * 24.0,
                CrescentKind::WaningOldMorning => (geo_conj.jd_ut.0 - sjd.0) * 24.0,
            };
            let t_age = match kind {
                CrescentKind::WaxingNewEvening => (sjd.0 - topo_conj.jd_ut.0) * 24.0,
                CrescentKind::WaningOldMorning => (topo_conj.jd_ut.0 - sjd.0) * 24.0,
            };
            (Some(lag_h * 60.0), Some(bh), bjd, Some(age), Some(t_age))
        }
        _ => (None, None, ref_jd, None, None),
    };

    // Evaluate topocentric geometry at Best Time
    let inst_best = TimeInstant::from_ut1(best_jd_ut, delta_t);
    let gast = gast_iau2006(inst_best.jd_ut1, inst_best.jd_tt);
    let sun_geo = apparent_equatorial(ephemeris, BodyKind::Sun, inst_best.jd_tt)?;
    let moon_geo = apparent_equatorial(ephemeris, BodyKind::Moon, inst_best.jd_tt)?;

    let sun_topo = geocentric_to_topocentric_equatorial(sun_geo, gast, observer);
    let moon_topo = geocentric_to_topocentric_equatorial(moon_geo, gast, observer);
    let sun_hz = equatorial_to_horizontal(sun_topo, gast, observer);
    let moon_hz = equatorial_to_horizontal(moon_topo, gast, observer);

    let arcv_deg = (moon_hz.altitude.0 - sun_hz.altitude.0).to_degrees();
    let mut daz_deg = (moon_hz.azimuth.0 - sun_hz.azimuth.0).to_degrees().abs();
    if daz_deg > 180.0 {
        daz_deg = 360.0 - daz_deg;
    }

    // Topocentric elongation (ARCL)
    let cos_psi = (sun_topo.dec.0.sin() * moon_topo.dec.0.sin()
        + sun_topo.dec.0.cos() * moon_topo.dec.0.cos() * (sun_topo.ra.0 - moon_topo.ra.0).cos())
    .clamp(-1.0, 1.0);
    let psi_rad = cos_psi.acos();
    let arcl_deg = psi_rad.to_degrees();

    // Phase angle i, illumination k, crescent width W (arcmin), visual magnitude (modbri)
    let r_sun_km = sun_topo.distance_km.max(AU_KM * 0.9);
    let d_moon_km = moon_topo.distance_km;
    let phase_i_rad = (r_sun_km * psi_rad.sin()).atan2(d_moon_km - r_sun_km * cos_psi);
    let phase_i_deg = phase_i_rad.to_degrees().abs();
    let illum_pct = 50.0 * (1.0 + phase_i_rad.cos());
    let magnitude = -12.73 + 0.026 * phase_i_deg + 4.0e-9 * phase_i_deg.powi(4);

    let sd_arcmin = moon_semi_diameter(d_moon_km).to_degrees().0 * 60.0;
    let hp_arcmin = horizontal_parallax(moon_geo.distance_km).to_degrees().0 * 60.0;
    let width_arcmin = sd_arcmin * (1.0 - cos_psi);

    // Geocentric geometry at Best Time (center-of-Earth, parallax-free)
    let sun_geo_hz = equatorial_to_horizontal(sun_geo, gast, observer);
    let moon_geo_hz = equatorial_to_horizontal(moon_geo, gast, observer);
    let geo_arcv_deg = (moon_geo_hz.altitude.0 - sun_geo_hz.altitude.0).to_degrees();
    let mut geo_daz_deg = (moon_geo_hz.azimuth.0 - sun_geo_hz.azimuth.0).to_degrees().abs();
    if geo_daz_deg > 180.0 {
        geo_daz_deg = 360.0 - geo_daz_deg;
    }
    let cos_psi_geo = (sun_geo.dec.0.sin() * moon_geo.dec.0.sin()
        + sun_geo.dec.0.cos() * moon_geo.dec.0.cos() * (sun_geo.ra.0 - moon_geo.ra.0).cos())
    .clamp(-1.0, 1.0);
    let geo_arcl_deg = cos_psi_geo.acos().to_degrees();
    let geo_sd_arcmin = moon_semi_diameter(moon_geo.distance_km).to_degrees().0 * 60.0;
    let geo_width_arcmin = geo_sd_arcmin * (1.0 - cos_psi_geo);
    let geo_moon_alt_deg = moon_geo_hz.altitude.to_degrees().0;

    // Evaluate Sunset (or Sunrise for waning) Moon altitude, DALT (lower limb), DAZ & elongation
    // for Neo-MABIMS (2021) and SAAO (Caldwell & Laney 2001).
    let sun_ev_eval_jd = sun_ev_jd.unwrap_or(best_jd_ut);
    let (
        sunset_moon_alt_deg,
        sunset_arcl_deg,
        sunset_dalt_deg,
        sunset_daz_deg,
        geo_sunset_moon_alt_deg,
        geo_sunset_arcl_deg,
        geo_sunset_dalt_deg,
        geo_sunset_daz_deg,
    ) = {
        let inst_ss = TimeInstant::from_ut1(sun_ev_eval_jd, delta_t);
        let gast_ss = gast_iau2006(inst_ss.jd_ut1, inst_ss.jd_tt);
        let s_geo_ss = apparent_equatorial(ephemeris, BodyKind::Sun, inst_ss.jd_tt)?;
        let m_geo_ss = apparent_equatorial(ephemeris, BodyKind::Moon, inst_ss.jd_tt)?;
        let s_topo_ss = geocentric_to_topocentric_equatorial(s_geo_ss, gast_ss, observer);
        let m_topo_ss = geocentric_to_topocentric_equatorial(m_geo_ss, gast_ss, observer);
        let s_topo_hz_ss = equatorial_to_horizontal(s_topo_ss, gast_ss, observer);
        let m_topo_hz_ss = equatorial_to_horizontal(m_topo_ss, gast_ss, observer);
        let s_geo_hz_ss = equatorial_to_horizontal(s_geo_ss, gast_ss, observer);
        let m_geo_hz_ss = equatorial_to_horizontal(m_geo_ss, gast_ss, observer);

        let cos_psi_ss = (s_topo_ss.dec.0.sin() * m_topo_ss.dec.0.sin()
            + s_topo_ss.dec.0.cos()
                * m_topo_ss.dec.0.cos()
                * (s_topo_ss.ra.0 - m_topo_ss.ra.0).cos())
        .clamp(-1.0, 1.0);
        let cos_psi_geo_ss = (s_geo_ss.dec.0.sin() * m_geo_ss.dec.0.sin()
            + s_geo_ss.dec.0.cos()
                * m_geo_ss.dec.0.cos()
                * (s_geo_ss.ra.0 - m_geo_ss.ra.0).cos())
        .clamp(-1.0, 1.0);

        let ss_topo_sd_deg = moon_semi_diameter(m_topo_ss.distance_km).to_degrees().0;
        let ss_geo_sd_deg = moon_semi_diameter(m_geo_ss.distance_km).to_degrees().0;
        let ss_topo_app_alt_deg = refraction
            .geometric_to_apparent(m_topo_hz_ss.altitude, observer)
            .to_degrees()
            .0;
        let ss_geo_app_alt_deg = refraction
            .geometric_to_apparent(m_geo_hz_ss.altitude, observer)
            .to_degrees()
            .0;

        let mut ss_daz = (m_topo_hz_ss.azimuth.0 - s_topo_hz_ss.azimuth.0)
            .to_degrees()
            .abs();
        if ss_daz > 180.0 {
            ss_daz = 360.0 - ss_daz;
        }
        let mut ss_geo_daz = (m_geo_hz_ss.azimuth.0 - s_geo_hz_ss.azimuth.0)
            .to_degrees()
            .abs();
        if ss_geo_daz > 180.0 {
            ss_geo_daz = 360.0 - ss_geo_daz;
        }

        (
            m_topo_hz_ss.altitude.to_degrees().0,
            cos_psi_ss.acos().to_degrees(),
            ss_topo_app_alt_deg - ss_topo_sd_deg,
            ss_daz,
            m_geo_hz_ss.altitude.to_degrees().0,
            cos_psi_geo_ss.acos().to_degrees(),
            ss_geo_app_alt_deg - ss_geo_sd_deg,
            ss_geo_daz,
        )
    };

    // Universal impossible / unknown checks
    let (
        odeh,
        yallop,
        saao,
        mabims,
        umm_al_qura,
        geocentric_odeh,
        geocentric_yallop,
        geocentric_saao,
        geocentric_mabims,
    ) = match (lag_min, age_h, topo_age_h) {
        (None, _, _) => {
            let unk = |c| CriterionVerdict {
                criterion: c,
                category: VisibilityCategory::Unknown,
                metric: f64::NAN,
            };
            (
                unk(VisibilityCriterion::Odeh),
                unk(VisibilityCriterion::Yallop),
                unk(VisibilityCriterion::Saao),
                unk(VisibilityCriterion::Mabims),
                unk(VisibilityCriterion::UmmAlQura),
                unk(VisibilityCriterion::Odeh),
                unk(VisibilityCriterion::Yallop),
                unk(VisibilityCriterion::Saao),
                unk(VisibilityCriterion::Mabims),
            )
        }
        (Some(lag), Some(g_age), Some(t_age)) if lag <= 0.0 || t_age <= 0.0 => {
            let imp = |c| CriterionVerdict {
                criterion: c,
                category: VisibilityCategory::Impossible,
                metric: lag.min(t_age * 60.0),
            };
            let g_imp = |c| CriterionVerdict {
                criterion: c,
                category: VisibilityCategory::Impossible,
                metric: lag.min(g_age * 60.0),
            };
            let (go, gy, gs, gm) = if lag <= 0.0 || g_age <= 0.0 {
                (
                    g_imp(VisibilityCriterion::Odeh),
                    g_imp(VisibilityCriterion::Yallop),
                    g_imp(VisibilityCriterion::Saao),
                    g_imp(VisibilityCriterion::Mabims),
                )
            } else {
                (
                    evaluate_odeh(geo_arcv_deg, geo_width_arcmin),
                    evaluate_yallop(geo_arcv_deg, geo_width_arcmin),
                    evaluate_saao(geo_sunset_dalt_deg, geo_sunset_daz_deg),
                    evaluate_mabims(geo_sunset_moon_alt_deg, geo_sunset_arcl_deg),
                )
            };
            (
                imp(VisibilityCriterion::Odeh),
                imp(VisibilityCriterion::Yallop),
                imp(VisibilityCriterion::Saao),
                imp(VisibilityCriterion::Mabims),
                evaluate_umm_al_qura(g_age, lag),
                go,
                gy,
                gs,
                gm,
            )
        }
        (Some(lag), Some(g_age), Some(_)) => {
            let (go, gy, gs, gm) = if lag <= 0.0 || g_age <= 0.0 {
                let g_imp = |c| CriterionVerdict {
                    criterion: c,
                    category: VisibilityCategory::Impossible,
                    metric: lag.min(g_age * 60.0),
                };
                (
                    g_imp(VisibilityCriterion::Odeh),
                    g_imp(VisibilityCriterion::Yallop),
                    g_imp(VisibilityCriterion::Saao),
                    g_imp(VisibilityCriterion::Mabims),
                )
            } else {
                (
                    evaluate_odeh(geo_arcv_deg, geo_width_arcmin),
                    evaluate_yallop(geo_arcv_deg, geo_width_arcmin),
                    evaluate_saao(geo_sunset_dalt_deg, geo_sunset_daz_deg),
                    evaluate_mabims(geo_sunset_moon_alt_deg, geo_sunset_arcl_deg),
                )
            };
            (
                evaluate_odeh(arcv_deg, width_arcmin),
                // Yallop (1997) NAO TN 69: geocentric ARCV with topocentric width W'
                evaluate_yallop(geo_arcv_deg, width_arcmin),
                // SAAO (Caldwell & Laney 2001): apparent lower-limb DALT vs DAZ at Sunset/Sunrise
                evaluate_saao(sunset_dalt_deg, sunset_daz_deg),
                // Neo-MABIMS (2021): evaluated at Sunset
                evaluate_mabims(sunset_moon_alt_deg, sunset_arcl_deg),
                evaluate_umm_al_qura(g_age, lag),
                go,
                gy,
                gs,
                gm,
            )
        }
        _ => unreachable!(),
    };

    let result = CrescentVisibility {
        kind,
        geocentric_conjunction_jd_ut: geo_conj.jd_ut,
        topocentric_conjunction_jd_ut: topo_conj.jd_ut,
        sun_event_local_hours: sun_ev_h,
        moon_event_local_hours: moon_ev_h,
        best_time_local_hours: best_h,
        moon_age_hours: age_h,
        topocentric_moon_age_hours: topo_age_h,
        lag_minutes: lag_min,
        best_time_arcv_deg: arcv_deg,
        best_time_daz_deg: daz_deg,
        best_time_arcl_deg: arcl_deg,
        best_time_width_arcmin: width_arcmin,
        best_time_moon_alt_deg: moon_hz.altitude.to_degrees().0,
        best_time_illumination_pct: illum_pct,
        best_time_magnitude: magnitude,
        moon_sd_arcmin: sd_arcmin,
        moon_hp_arcmin: hp_arcmin,
        moon_distance_km: moon_geo.distance_km,
        geocentric_arcv_deg: geo_arcv_deg,
        geocentric_daz_deg: geo_daz_deg,
        geocentric_arcl_deg: geo_arcl_deg,
        geocentric_width_arcmin: geo_width_arcmin,
        geocentric_moon_alt_deg: geo_moon_alt_deg,
        geocentric_moon_sd_arcmin: geo_sd_arcmin,
        sunset_moon_alt_deg,
        sunset_arcl_deg,
        sunset_dalt_deg,
        sunset_daz_deg,
        geocentric_sunset_moon_alt_deg: geo_sunset_moon_alt_deg,
        geocentric_sunset_arcl_deg: geo_sunset_arcl_deg,
        geocentric_sunset_dalt_deg: geo_sunset_dalt_deg,
        geocentric_sunset_daz_deg: geo_sunset_daz_deg,
        odeh,
        yallop,
        saao,
        mabims,
        umm_al_qura,
        geocentric_odeh,
        geocentric_yallop,
        geocentric_saao,
        geocentric_mabims,
    };

    let prov = ModelProvenance {
        ephemeris: ephemeris.name().to_string(),
        delta_t: delta_t.name().to_string(),
        frame: "IAU-2006-2000B-Topocentric".to_string(),
        refraction: refraction.name().to_string(),
    };
    let trace = vec![
        TraceStep::new("best_time_arcv_deg", "Topocentric Arc of Vision (ARCV) at Best Time", arcv_deg, "deg")
            .with_citation("Odeh-2004"),
        TraceStep::new("best_time_width_arcmin", "Topocentric Crescent Width (W) at Best Time", width_arcmin, "arcmin")
            .with_citation("Odeh-2004"),
        TraceStep::new("odeh_v", "Odeh Visibility Parameter V", odeh.metric, "deg")
            .with_citation("Odeh-2004"),
        TraceStep::new("yallop_q", "Yallop Visibility Parameter q", yallop.metric, "unitless")
            .with_citation("Yallop-1997"),
        TraceStep::new(
            "saao_sunset_dalt_deg",
            "Apparent Lower-Limb Moon Altitude (DALT) at Sunset/Sunrise",
            sunset_dalt_deg,
            "deg",
        )
        .with_citation("Caldwell-Laney-2001"),
        TraceStep::new(
            "saao_sunset_daz_deg",
            "Relative Azimuth (DAZ) at Sunset/Sunrise",
            sunset_daz_deg,
            "deg",
        )
        .with_citation("Caldwell-Laney-2001"),
    ];

    Ok(ExplainableResult::new(result, prov).with_trace(trace))
}
