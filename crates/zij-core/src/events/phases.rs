//! High-precision geocentric & topocentric lunar phase solver (New Moon / Conjunction,
//! First Quarter, Full Moon, Last Quarter).

use crate::ephemeris::EphemerisProvider;
use crate::error::{Result, ZijError};
use crate::events::rise_set::BodyKind;
use crate::events::solver::{apparent_equatorial, brent_root};
use crate::frames::{
    equatorial_to_ecliptic, gast_iau2006, mean_obliquity_iau2006, nutation_iau2000b,
};
use crate::time::{CalendarDate, DeltaTProvider, TimeInstant};
use crate::topocentric::geocentric_to_topocentric_equatorial;
use crate::units::{JulianDay, ObserverLocation, Radians};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// Mean synodic month in days.
const SYNODIC_MONTH: f64 = 29.530_588_861;
/// Reference J2000 New Moon JDE (2000-01-06 18:14 TT).
const J2000_NEW_MOON_JDE: f64 = 2_451_550.259_7;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LunarPhaseKind {
    NewMoon,
    FirstQuarter,
    FullMoon,
    LastQuarter,
}

impl LunarPhaseKind {
    pub fn target_elongation_rad(self) -> f64 {
        match self {
            LunarPhaseKind::NewMoon => 0.0,
            LunarPhaseKind::FirstQuarter => 0.5 * PI,
            LunarPhaseKind::FullMoon => PI,
            LunarPhaseKind::LastQuarter => 1.5 * PI,
        }
    }

    pub fn fraction_of_lunation(self) -> f64 {
        match self {
            LunarPhaseKind::NewMoon => 0.0,
            LunarPhaseKind::FirstQuarter => 0.25,
            LunarPhaseKind::FullMoon => 0.50,
            LunarPhaseKind::LastQuarter => 0.75,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum PhaseFrame {
    Geocentric,
    Topocentric(ObserverLocation),
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct LunarPhaseEvent {
    pub kind: LunarPhaseKind,
    pub jd_ut: JulianDay,
    pub jd_tt: JulianDay,
}

/// Finds the exact lunar phase (`NewMoon`, `FirstQuarter`, `FullMoon`, `LastQuarter`)
/// closest to `approx_jd_ut` by solving `(lon_moon - lon_sun - target) == 0 (mod 2pi)` to `1e-8` days.
pub fn find_lunar_phase_near(
    approx_jd_ut: JulianDay,
    kind: LunarPhaseKind,
    frame: &PhaseFrame,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<LunarPhaseEvent> {
    let target = kind.target_elongation_rad();

    let signed_diff = |jd_ut: f64| -> Result<f64> {
        let inst = TimeInstant::from_ut1(JulianDay(jd_ut), delta_t);
        let jde = inst.jd_tt;
        let nut = nutation_iau2000b(jde);
        let eps = Radians(mean_obliquity_iau2006(jde).0 + nut.deps.0);

        let mut sun_eq = apparent_equatorial(ephemeris, BodyKind::Sun, jde)?;
        let mut moon_eq = apparent_equatorial(ephemeris, BodyKind::Moon, jde)?;
        if let PhaseFrame::Topocentric(obs) = frame {
            let gast = gast_iau2006(inst.jd_ut1, jde);
            sun_eq = geocentric_to_topocentric_equatorial(sun_eq, gast, obs);
            moon_eq = geocentric_to_topocentric_equatorial(moon_eq, gast, obs);
        }
        let sun_ecl = equatorial_to_ecliptic(sun_eq, eps);
        let moon_ecl = equatorial_to_ecliptic(moon_eq, eps);

        let mut d = (moon_ecl.lon.0 - sun_ecl.lon.0 - target).rem_euclid(2.0 * PI);
        if d > PI {
            d -= 2.0 * PI;
        }
        Ok(d)
    };

    // Bracket +/- 16.0 days around approx_jd_ut in 0.5-day steps, selecting the closest crossing
    let mut best_bracket: Option<(f64, f64, f64)> = None;
    let start = approx_jd_ut.0 - 16.0;
    let mut prev_t = start;
    let mut prev_v = signed_diff(prev_t)?;
    for step in 1..=64 {
        let t = start + (step as f64) * 0.5;
        let v = signed_diff(t)?;
        if prev_v <= 0.0 && v >= 0.0 && (v - prev_v) < PI {
            let dist = ((0.5 * (prev_t + t)) - approx_jd_ut.0).abs();
            if best_bracket.is_none_or(|(_, _, bd)| dist < bd) {
                best_bracket = Some((prev_t, t, dist));
            }
        }
        prev_t = t;
        prev_v = v;
    }

    let (a, b, _) = best_bracket.ok_or_else(|| {
        ZijError::NonConvergence(format!(
            "failed to bracket lunar phase {:?} near JD {:.3}",
            kind, approx_jd_ut.0
        ))
    })?;

    let mut eval_err: Option<ZijError> = None;
    let root_ut = brent_root(
        |x| match signed_diff(x) {
            Ok(val) => val,
            Err(e) => {
                if eval_err.is_none() {
                    eval_err = Some(e);
                }
                f64::NAN
            }
        },
        a,
        b,
        1e-8,
        60,
    );
    if let Some(err) = eval_err {
        return Err(err);
    }
    let root_ut = root_ut.ok_or_else(|| {
        ZijError::NonConvergence(format!("Brent solver failed for lunar phase {:?}", kind))
    })?;

    let inst = TimeInstant::from_ut1(JulianDay(root_ut), delta_t);
    Ok(LunarPhaseEvent {
        kind,
        jd_ut: inst.jd_ut1,
        jd_tt: inst.jd_tt,
    })
}

/// Computes all lunar phases occurring within a Gregorian calendar year.
pub fn lunar_phases_in_year(
    year: i32,
    frame: &PhaseFrame,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<Vec<LunarPhaseEvent>> {
    let jd_start = CalendarDate::new(year, 1, 1, 0.0)?.to_jd().0;
    let jd_end = CalendarDate::new(year + 1, 1, 1, 0.0)?.to_jd().0;

    let k_start = ((jd_start - J2000_NEW_MOON_JDE) / SYNODIC_MONTH).floor() as i64 - 1;
    let k_end = ((jd_end - J2000_NEW_MOON_JDE) / SYNODIC_MONTH).ceil() as i64 + 1;

    let kinds = [
        LunarPhaseKind::NewMoon,
        LunarPhaseKind::FirstQuarter,
        LunarPhaseKind::FullMoon,
        LunarPhaseKind::LastQuarter,
    ];

    let mut events = Vec::new();
    for k in k_start..=k_end {
        for &kind in &kinds {
            let approx = J2000_NEW_MOON_JDE + ((k as f64) + kind.fraction_of_lunation()) * SYNODIC_MONTH;
            if approx < jd_start - 3.0 || approx > jd_end + 3.0 {
                continue;
            }
            if let Ok(ev) = find_lunar_phase_near(JulianDay(approx), kind, frame, ephemeris, delta_t) {
                if ev.jd_ut.0 >= jd_start && ev.jd_ut.0 < jd_end {
                    events.push(ev);
                }
            }
        }
    }
    events.sort_by(|a, b| a.jd_ut.0.total_cmp(&b.jd_ut.0));
    Ok(events)
}
