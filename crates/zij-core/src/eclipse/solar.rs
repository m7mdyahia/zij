//! Solar eclipse local circumstances (`C1`, `C2`, `Max`, `C3`, `C4`, magnitude, obscuration, Alt/Az)
//! and global central-line path solver.

use crate::eclipse::besselian::{compute_besselian_elements, BesselianElements};
use crate::ephemeris::EphemerisProvider;
use crate::error::{Result, ZijError};
use crate::events::rise_set::BodyKind;
use crate::events::solver::{apparent_equatorial, brent_root, golden_extremum};
use crate::frames::gast_iau2006;
use crate::refraction::RefractionModel;
use crate::time::{DeltaTProvider, TimeInstant};
use crate::topocentric::{
    equatorial_to_horizontal, geocentric_to_topocentric_equatorial, wgs84_geocentric,
};
use crate::trace::{ExplainableResult, ModelProvenance, TraceStep};
use crate::units::{constants::WGS84_INV_F, Degrees, JulianDay, ObserverLocation};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SolarEclipseType {
    None,
    Partial,
    Annular,
    Total,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct LocalContact {
    pub jd_ut: JulianDay,
    pub sun_altitude_deg: f64,
    pub sun_azimuth_deg: f64,
    pub is_above_horizon: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LocalSolarEclipse {
    pub eclipse_type: SolarEclipseType,
    pub c1_partial_begin: Option<LocalContact>,
    pub c2_central_begin: Option<LocalContact>,
    pub maximum: Option<LocalContact>,
    pub c3_central_end: Option<LocalContact>,
    pub c4_partial_end: Option<LocalContact>,
    /// Maximum eclipse magnitude (`>= 1.0` for Total).
    pub magnitude: f64,
    /// Fraction of solar disk area obscured `[0.0, 1.0]`.
    pub obscuration: f64,
    /// Duration of totality or annularity in seconds (0 for partial).
    pub central_duration_sec: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct CentralLinePoint {
    pub jd_ut: JulianDay,
    pub latitude_deg: f64,
    pub longitude_deg: f64,
    pub is_total: bool,
}

fn observer_fundamental_coords(b: &BesselianElements, observer: &ObserverLocation) -> (f64, f64, f64) {
    let site = wgs84_geocentric(observer);
    let h = b.mu.0 + observer.longitude.to_radians().0;
    let (sh, ch) = h.sin_cos();
    let (sd, cd) = b.d.sin_cos();

    let xi = site.rho_cos_phi_prime * sh;
    let eta = site.rho_sin_phi_prime * cd - site.rho_cos_phi_prime * sd * ch;
    let zeta = site.rho_sin_phi_prime * sd + site.rho_cos_phi_prime * cd * ch;
    (xi, eta, zeta)
}

/// Computes local solar eclipse circumstances (`C1`–`C4`, max, magnitude, obscuration, Alt/Az)
/// for `observer` around `approx_max_jd_ut` (searches ±5 hours).
pub fn compute_local_solar_eclipse(
    approx_max_jd_ut: JulianDay,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<ExplainableResult<LocalSolarEclipse>> {
    let eval_state = |jd_ut: f64| -> Result<(f64, f64, f64, f64)> {
        let b = compute_besselian_elements(JulianDay(jd_ut), ephemeris, delta_t)?;
        let (xi, eta, zeta) = observer_fundamental_coords(&b, observer);
        let dx = b.x - xi;
        let dy = b.y - eta;
        let delta = (dx * dx + dy * dy).sqrt();
        let l1_loc = b.l1 - zeta * b.tan_f1;
        let l2_loc = b.l2 - zeta * b.tan_f2;
        Ok((delta, l1_loc, l2_loc, zeta))
    };

    // Coarse scan over [approx - 5h, approx + 5h] in 5-minute steps to find closest approach
    let span_days = 5.0 / 24.0;
    let steps = 120;
    let mut best_t = approx_max_jd_ut.0;
    let mut best_d = f64::INFINITY;
    for i in 0..=steps {
        let t = approx_max_jd_ut.0 - span_days + (i as f64) * (2.0 * span_days) / (steps as f64);
        let (d, _, _, _) = eval_state(t)?;
        if d < best_d {
            best_d = d;
            best_t = t;
        }
    }

    // Refine maximum eclipse time with golden-section search
    let step_d = 10.0 / 1440.0;
    let mut eval_err: Option<ZijError> = None;
    let (t_max, d_min) = golden_extremum(
        |t| match eval_state(t) {
            Ok((d, _, _, _)) => d,
            Err(e) => {
                if eval_err.is_none() {
                    eval_err = Some(e);
                }
                1e9
            }
        },
        best_t - step_d,
        best_t + step_d,
        1e-8,
        false,
    );
    if let Some(e) = eval_err.take() {
        return Err(e);
    }
    let (_, l1_max, l2_max, zeta_max) = eval_state(t_max)?;

    let make_contact = |jd_ut: f64| -> Result<LocalContact> {
        let inst = TimeInstant::from_ut1(JulianDay(jd_ut), delta_t);
        let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt);
        let sun_geo = apparent_equatorial(ephemeris, BodyKind::Sun, inst.jd_tt)?;
        let sun_topo = geocentric_to_topocentric_equatorial(sun_geo, gast, observer);
        let hz = equatorial_to_horizontal(sun_topo, gast, observer);
        let app_alt = refraction.geometric_to_apparent(hz.altitude, observer);
        let alt_deg = app_alt.to_degrees().0;
        Ok(LocalContact {
            jd_ut: JulianDay(jd_ut),
            sun_altitude_deg: alt_deg,
            sun_azimuth_deg: hz.azimuth.to_degrees().0,
            is_above_horizon: alt_deg >= 0.0,
        })
    };

    let prov = ModelProvenance {
        ephemeris: ephemeris.name().to_string(),
        delta_t: delta_t.name().to_string(),
        frame: "IAU-2006-2000B-Besselian".to_string(),
        refraction: refraction.name().to_string(),
    };

    // Quick geometric rejection: outside penumbra or deep on night hemisphere
    if d_min >= l1_max || zeta_max < -0.35 {
        return Ok(ExplainableResult::new(
            LocalSolarEclipse {
                eclipse_type: SolarEclipseType::None,
                c1_partial_begin: None,
                c2_central_begin: None,
                maximum: None,
                c3_central_end: None,
                c4_partial_end: None,
                magnitude: 0.0,
                obscuration: 0.0,
                central_duration_sec: 0.0,
            },
            prov,
        ));
    }

    // Solve C1 (before t_max) and C4 (after t_max) where delta(t) - L1(t) = 0
    let search_half = 3.5 / 24.0;
    let mut p_err: Option<ZijError> = None;
    let mut f_partial = |t: f64| match eval_state(t) {
        Ok((d, l1, _, _)) => d - l1,
        Err(e) => {
            if p_err.is_none() {
                p_err = Some(e);
            }
            f64::NAN
        }
    };
    let c1_t = brent_root(&mut f_partial, t_max - search_half, t_max, 1e-8, 60);
    let c4_t = brent_root(&mut f_partial, t_max, t_max + search_half, 1e-8, 60);
    if let Some(e) = p_err {
        return Err(e);
    }

    // Solve C2 & C3 if central (Total or Annular)
    let is_central = d_min < l2_max.abs();
    let eclipse_type = if is_central {
        if l2_max < 0.0 {
            SolarEclipseType::Total
        } else {
            SolarEclipseType::Annular
        }
    } else {
        SolarEclipseType::Partial
    };

    let (c2_t, c3_t) = if is_central {
        let mut c_err: Option<ZijError> = None;
        let mut f_central = |t: f64| match eval_state(t) {
            Ok((d, _, l2, _)) => d - l2.abs(),
            Err(e) => {
                if c_err.is_none() {
                    c_err = Some(e);
                }
                f64::NAN
            }
        };
        let c_span = 15.0 / 1440.0; // +/- 15 min around max
        let c2 = brent_root(&mut f_central, t_max - c_span, t_max, 1e-9, 60);
        let c3 = brent_root(&mut f_central, t_max, t_max + c_span, 1e-9, 60);
        if let Some(e) = c_err {
            return Err(e);
        }
        (c2, c3)
    } else {
        (None, None)
    };

    let magnitude = (l1_max - d_min) / (l1_max + l2_max);
    let obscuration = match eclipse_type {
        SolarEclipseType::Total => 1.0,
        SolarEclipseType::Annular => {
            let ratio = (l1_max - l2_max) / (l1_max + l2_max);
            (ratio * ratio).clamp(0.0, 1.0)
        }
        SolarEclipseType::Partial => {
            // Exact circle-circle overlap area fraction
            let r_s = 0.5 * (l1_max + l2_max);
            let r_m = 0.5 * (l1_max - l2_max);
            let d = d_min;
            if d >= r_s + r_m {
                0.0
            } else if d <= (r_s - r_m).abs() {
                (r_m / r_s).min(1.0).powi(2)
            } else {
                let c1 = ((d * d + r_s * r_s - r_m * r_m) / (2.0 * d * r_s)).clamp(-1.0, 1.0).acos();
                let c2 = ((d * d + r_m * r_m - r_s * r_s) / (2.0 * d * r_m)).clamp(-1.0, 1.0).acos();
                let area = r_s * r_s * c1 + r_m * r_m * c2
                    - 0.5 * ((-d + r_s + r_m) * (d + r_s - r_m) * (d - r_s + r_m) * (d + r_s + r_m)).max(0.0).sqrt();
                (area / (PI * r_s * r_s)).clamp(0.0, 1.0)
            }
        }
        SolarEclipseType::None => 0.0,
    };

    let central_duration_sec = match (c2_t, c3_t) {
        (Some(t2), Some(t3)) => (t3 - t2) * 86_400.0,
        _ => 0.0,
    };

    let c1_contact = c1_t.map(make_contact).transpose()?;
    let c2_contact = c2_t.map(make_contact).transpose()?;
    let max_contact = make_contact(t_max)?;
    let c3_contact = c3_t.map(make_contact).transpose()?;
    let c4_contact = c4_t.map(make_contact).transpose()?;

    // Keep sunrise/sunset eclipses whenever any partial/max contact has solar upper limb
    // visible near or above the horizon (alt >= -0.833 deg).
    let any_visible_contact = [c1_contact.as_ref(), Some(&max_contact), c4_contact.as_ref()]
        .into_iter()
        .flatten()
        .any(|c| c.sun_altitude_deg >= -0.833);

    if !any_visible_contact {
        return Ok(ExplainableResult::new(
            LocalSolarEclipse {
                eclipse_type: SolarEclipseType::None,
                c1_partial_begin: None,
                c2_central_begin: None,
                maximum: None,
                c3_central_end: None,
                c4_partial_end: None,
                magnitude: 0.0,
                obscuration: 0.0,
                central_duration_sec: 0.0,
            },
            prov,
        ));
    }

    let res = LocalSolarEclipse {
        eclipse_type,
        c1_partial_begin: c1_contact,
        c2_central_begin: c2_contact,
        maximum: Some(max_contact),
        c3_central_end: c3_contact,
        c4_partial_end: c4_contact,
        magnitude,
        obscuration,
        central_duration_sec,
    };

    let trace = vec![
        TraceStep::new("bessel_d_min_er", "Minimum Distance from Shadow Axis", d_min, "R_earth"),
        TraceStep::new("bessel_l1_er", "Local Penumbral Cone Radius L1", l1_max, "R_earth"),
        TraceStep::new("bessel_l2_er", "Local Umbral Cone Radius L2", l2_max, "R_earth"),
        TraceStep::new("eclipse_magnitude", "Maximum Solar Eclipse Magnitude", magnitude, "ratio"),
        TraceStep::new("central_duration_sec", "Duration of Totality/Annularity", central_duration_sec, "s"),
    ];

    Ok(ExplainableResult::new(res, prov).with_trace(trace))
}

/// Computes the global central-line path (geographic latitude & longitude) where the shadow axis
/// intersects the WGS84 Earth surface around `approx_max_jd_ut` (±3 hours).
pub fn compute_solar_central_line(
    approx_max_jd_ut: JulianDay,
    step_minutes: f64,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<Vec<CentralLinePoint>> {
    let b_over_a = 1.0 - 1.0 / WGS84_INV_F;
    let e2 = 1.0 - b_over_a * b_over_a;
    let step_days = step_minutes.max(0.5) / 1440.0;
    let half_span = 3.0 / 24.0;

    let mut pts = Vec::new();
    let mut t = approx_max_jd_ut.0 - half_span;
    while t <= approx_max_jd_ut.0 + half_span {
        let b = compute_besselian_elements(JulianDay(t), ephemeris, delta_t)?;
        let (sd, cd) = b.d.sin_cos();
        let rho1 = (1.0 - e2 * cd * cd).sqrt();
        let y1 = b.y / rho1;
        let r2 = b.x * b.x + y1 * y1;
        if r2 <= 1.0 {
            let z1 = (1.0 - r2).sqrt();
            let sin_d1 = sd / rho1;
            let cos_d1 = b_over_a * cd / rho1;
            let sin_phi1 = y1 * cos_d1 + z1 * sin_d1;
            let phi1 = sin_phi1.clamp(-1.0, 1.0).asin();
            let lat_deg = (phi1.tan() / b_over_a).atan().to_degrees();
            let h = b.x.atan2(z1 * cos_d1 - y1 * sin_d1);
            let lon_deg = Degrees((h - b.mu.0).to_degrees()).normalize_pm180().0;
            let l2_loc = b.l2 - z1 * b.tan_f2;
            pts.push(CentralLinePoint {
                jd_ut: JulianDay(t),
                latitude_deg: lat_deg,
                longitude_deg: lon_deg,
                is_total: l2_loc < 0.0,
            });
        }
        t += step_days;
    }
    Ok(pts)
}
