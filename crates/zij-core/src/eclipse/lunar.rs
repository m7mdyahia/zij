//! Lunar eclipse solver (`P1`, `U1`, `U2`, `Max`, `U3`, `U4`, `P4`, penumbral & umbral magnitudes)
//! computed dynamically from any `EphemerisProvider` using the Danjon 2% atmospheric enlargement factor.

use crate::ephemeris::EphemerisProvider;
use crate::error::{Result, ZijError};
use crate::events::rise_set::BodyKind;
use crate::events::solver::{apparent_equatorial, brent_root, golden_extremum};
use crate::time::{DeltaTProvider, TimeInstant};
use crate::topocentric::{horizontal_parallax, moon_semi_diameter, sun_semi_diameter};
use crate::trace::{ExplainableResult, ModelProvenance, TraceStep};
use crate::units::JulianDay;
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// Standard Danjon (1951) / NASA Five Millennium Canon Earth-atmosphere shadow enlargement factor (+1%).
const DANJON_ENLARGEMENT: f64 = 1.01;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LunarEclipseType {
    None,
    Penumbral,
    Partial,
    Total,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LunarEclipse {
    pub eclipse_type: LunarEclipseType,
    pub p1_penumbral_begin: Option<JulianDay>,
    pub u1_umbral_begin: Option<JulianDay>,
    pub u2_totality_begin: Option<JulianDay>,
    pub maximum: Option<JulianDay>,
    pub u3_totality_end: Option<JulianDay>,
    pub u4_umbral_end: Option<JulianDay>,
    pub p4_penumbral_end: Option<JulianDay>,
    pub penumbral_magnitude: f64,
    pub umbral_magnitude: f64,
}

/// Computes lunar eclipse contact times (`P1..P4`, `U1..U4`) and magnitudes around `approx_max_jd_ut` (±5h).
pub fn compute_lunar_eclipse(
    approx_max_jd_ut: JulianDay,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<ExplainableResult<LunarEclipse>> {
    // Returns (angular_sep_rad, r_penumbra_rad, r_umbra_rad, sd_moon_rad)
    let eval_geom = |jd_ut: f64| -> Result<(f64, f64, f64, f64)> {
        let inst = TimeInstant::from_ut1(JulianDay(jd_ut), delta_t);
        let sun = apparent_equatorial(ephemeris, BodyKind::Sun, inst.jd_tt)?;
        let moon = apparent_equatorial(ephemeris, BodyKind::Moon, inst.jd_tt)?;

        // Anti-solar center of Earth's shadow
        let anti_ra = (sun.ra.0 + PI).rem_euclid(2.0 * PI);
        let anti_dec = -sun.dec.0;

        let cos_sep = (anti_dec.sin() * moon.dec.0.sin()
            + anti_dec.cos() * moon.dec.0.cos() * (anti_ra - moon.ra.0).cos())
        .clamp(-1.0, 1.0);
        let sep = cos_sep.acos();

        let pi_m = horizontal_parallax(moon.distance_km).0;
        let pi_s = horizontal_parallax(sun.distance_km).0;
        let s_s = sun_semi_diameter(sun.distance_km).0;
        let s_m = moon_semi_diameter(moon.distance_km).0;

        let r_pen = DANJON_ENLARGEMENT * (pi_m + pi_s + s_s);
        let r_umb = DANJON_ENLARGEMENT * (pi_m + pi_s - s_s);
        Ok((sep, r_pen, r_umb, s_m))
    };

    // Coarse scan +/- 5 hours in 5-minute steps
    let span = 5.0 / 24.0;
    let mut best_t = approx_max_jd_ut.0;
    let mut best_sep = f64::INFINITY;
    for i in 0..=120 {
        let t = approx_max_jd_ut.0 - span + (i as f64) * (2.0 * span) / 120.0;
        let (sep, _, _, _) = eval_geom(t)?;
        if sep < best_sep {
            best_sep = sep;
            best_t = t;
        }
    }

    let step_d = 10.0 / 1440.0;
    let mut eval_err: Option<ZijError> = None;
    let (t_max, sep_min) = golden_extremum(
        |t| match eval_geom(t) {
            Ok((s, _, _, _)) => s,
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
    if let Some(e) = eval_err {
        return Err(e);
    }
    let (_, r_pen, r_umb, s_m) = eval_geom(t_max)?;

    let pen_mag = (r_pen + s_m - sep_min) / (2.0 * s_m);
    let umb_mag = (r_umb + s_m - sep_min) / (2.0 * s_m);

    let eclipse_type = if umb_mag >= 1.0 {
        LunarEclipseType::Total
    } else if umb_mag > 0.0 {
        LunarEclipseType::Partial
    } else if pen_mag > 0.0 {
        LunarEclipseType::Penumbral
    } else {
        LunarEclipseType::None
    };

    let solve_pair = |target_fn: fn(f64, f64, f64) -> f64, half_win: f64| -> Result<(Option<JulianDay>, Option<JulianDay>)> {
        let mut p_err: Option<ZijError> = None;
        let mut f = |t: f64| match eval_geom(t) {
            Ok((sep, rp, ru, sm)) => sep - target_fn(rp, ru, sm),
            Err(e) => {
                if p_err.is_none() {
                    p_err = Some(e);
                }
                f64::NAN
            }
        };
        let a = brent_root(&mut f, t_max - half_win, t_max, 1e-8, 60).map(JulianDay);
        let b = brent_root(&mut f, t_max, t_max + half_win, 1e-8, 60).map(JulianDay);
        if let Some(e) = p_err {
            return Err(e);
        }
        Ok((a, b))
    };

    let (p1, p4) = if pen_mag > 0.0 {
        solve_pair(|rp, _, sm| rp + sm, 4.5 / 24.0)?
    } else {
        (None, None)
    };
    let (u1, u4) = if umb_mag > 0.0 {
        solve_pair(|_, ru, sm| ru + sm, 3.0 / 24.0)?
    } else {
        (None, None)
    };
    let (u2, u3) = if umb_mag >= 1.0 {
        solve_pair(|_, ru, sm| ru - sm, 1.5 / 24.0)?
    } else {
        (None, None)
    };

    let res = LunarEclipse {
        eclipse_type,
        p1_penumbral_begin: p1,
        u1_umbral_begin: u1,
        u2_totality_begin: u2,
        maximum: if eclipse_type != LunarEclipseType::None {
            Some(JulianDay(t_max))
        } else {
            None
        },
        u3_totality_end: u3,
        u4_umbral_end: u4,
        p4_penumbral_end: p4,
        penumbral_magnitude: pen_mag.max(0.0),
        umbral_magnitude: umb_mag.max(0.0),
    };

    let prov = ModelProvenance {
        ephemeris: ephemeris.name().to_string(),
        delta_t: delta_t.name().to_string(),
        frame: "IAU-2006-2000B-Danjon".to_string(),
        refraction: "N/A".to_string(),
    };
    let trace = vec![
        TraceStep::new("min_sep_arcmin", "Minimum Moon-Shadow Angular Separation", sep_min.to_degrees() * 60.0, "arcmin"),
        TraceStep::new("umbra_radius_arcmin", "Umbral Shadow Radius (Danjon 1.01x)", r_umb.to_degrees() * 60.0, "arcmin"),
        TraceStep::new("umbral_magnitude", "Umbral Eclipse Magnitude", umb_mag, "ratio"),
        TraceStep::new("penumbral_magnitude", "Penumbral Eclipse Magnitude", pen_mag, "ratio"),
    ];

    Ok(ExplainableResult::new(res, prov).with_trace(trace))
}
