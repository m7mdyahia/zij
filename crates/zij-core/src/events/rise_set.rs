//! Sun and Moon rise, upper transit (culmination), set, and twilight solver.

use crate::ephemeris::EphemerisProvider;
use crate::error::{Result, ZijError};
use crate::events::solver::{apparent_equatorial, brent_root};
use crate::frames::gast_iau2006;
use crate::refraction::{horizon_dip_legacy, horizon_dip_spherical, RefractionModel};
use crate::time::{CalendarDate, DeltaTProvider, TimeInstant};
use crate::topocentric::{
    equatorial_to_horizontal, geocentric_to_topocentric_equatorial, moon_semi_diameter,
    sun_semi_diameter,
};
use crate::units::{JulianDay, ObserverLocation, Radians};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// Celestial body for rise/transit/set calculations.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BodyKind {
    Sun,
    Moon,
}

/// Typed status for any diurnal horizon or twilight crossing event.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum EventStatus<T> {
    Occurred(T),
    AlwaysAbove,
    AlwaysBelow,
    AlwaysBright,
    AlwaysDark,
    None,
}

impl<T> EventStatus<T> {
    pub fn occurred(self) -> Option<T> {
        match self {
            EventStatus::Occurred(v) => Some(v),
            _ => None,
        }
    }
}

/// Options controlling rise/transit/set target altitude and elevation dip.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct RiseTransitSetOptions {
    /// If `Some(alt)`, solves for geometric altitude crossing `alt` (e.g., `-18°` for twilight)
    /// instead of apparent upper-limb horizon crossing.
    pub target_altitude: Option<Radians>,
    /// Whether observer elevation above sea level lowers the apparent horizon.
    pub apply_elevation_dip: bool,
    /// When true, uses legacy `Accurate Times` dip (`0.02916666 * sqrt(H)` deg) instead of exact spherical dip.
    pub legacy_dip_formula: bool,
}

impl Default for RiseTransitSetOptions {
    fn default() -> Self {
        Self {
            target_altitude: None,
            apply_elevation_dip: true,
            legacy_dip_formula: false,
        }
    }
}

/// Diurnal rise, upper transit, and set times for a local calendar date (in fractional local hours `[0, 24)`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct RiseTransitSet {
    pub rise_local_hours: EventStatus<f64>,
    pub transit_local_hours: EventStatus<f64>,
    pub set_local_hours: EventStatus<f64>,
    pub rise_jd_ut: Option<JulianDay>,
    pub transit_jd_ut: Option<JulianDay>,
    pub set_jd_ut: Option<JulianDay>,
}

/// Computes local rise, upper transit, and set times for `body` on `date` over `[0h, 24h]` local time.
pub fn compute_rise_transit_set(
    date: CalendarDate,
    body: BodyKind,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
    opts: RiseTransitSetOptions,
) -> Result<RiseTransitSet> {
    compute_rise_transit_set_window(date, body, observer, ephemeris, delta_t, refraction, opts, 0.0, 24.0)
}

/// Computes rise, upper transit, and set times for `body` within a custom local-hour window
/// `[window_start_h, window_end_h]` relative to midnight of `date` (e.g., `[12.0, 36.0]` for Isha
/// so post-midnight evening twilight crossings belong to tonight rather than last night).
#[allow(clippy::too_many_arguments)]
pub fn compute_rise_transit_set_window(
    date: CalendarDate,
    body: BodyKind,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
    opts: RiseTransitSetOptions,
    window_start_h: f64,
    window_end_h: f64,
) -> Result<RiseTransitSet> {
    // Local midnight 00:00 in UT
    let midnight_local = CalendarDate::new(date.year, date.month, date.day, 0.0)?;
    let jd0_ut = JulianDay(midnight_local.to_jd().0 - observer.utc_offset_hours / 24.0);

    let dip = if opts.apply_elevation_dip {
        if opts.legacy_dip_formula {
            horizon_dip_legacy(observer.elevation).0
        } else {
            horizon_dip_spherical(observer.elevation).0
        }
    } else {
        0.0
    };

    // Horizon refraction at apparent altitude 0° (for standard rise/set)
    let horiz_refrac = if opts.target_altitude.is_none() {
        refraction.refraction_from_apparent(Radians(0.0), observer).0
    } else {
        0.0
    };

    let eval_alt_diff = |local_h: f64| -> Result<f64> {
        let jd_ut = JulianDay(jd0_ut.0 + local_h / 24.0);
        let inst = TimeInstant::from_ut1(jd_ut, delta_t);
        let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt);
        let geo = apparent_equatorial(ephemeris, body, inst.jd_tt)?;
        let topo = geocentric_to_topocentric_equatorial(geo, gast, observer);
        let hz = equatorial_to_horizontal(topo, gast, observer);

        let target = if let Some(t_alt) = opts.target_altitude {
            t_alt.0 - dip
        } else {
            let sd = match body {
                BodyKind::Sun => sun_semi_diameter(topo.distance_km).0,
                BodyKind::Moon => moon_semi_diameter(topo.distance_km).0,
            };
            -sd - horiz_refrac - dip
        };
        Ok(hz.altitude.0 - target)
    };

    let eval_lha = |local_h: f64| -> Result<f64> {
        let jd_ut = JulianDay(jd0_ut.0 + local_h / 24.0);
        let inst = TimeInstant::from_ut1(jd_ut, delta_t);
        let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt);
        let geo = apparent_equatorial(ephemeris, body, inst.jd_tt)?;
        let topo = geocentric_to_topocentric_equatorial(geo, gast, observer);
        let lon_e = observer.longitude.to_radians().0;
        let mut h = (gast.0 + lon_e - topo.ra.0).rem_euclid(2.0 * PI);
        if h > PI {
            h -= 2.0 * PI;
        }
        Ok(h)
    };

    // Sample at 30-minute intervals across [window_start_h, window_end_h]
    let span_h = (window_end_h - window_start_h).max(1.0);
    let n_steps = ((span_h * 2.0).round() as usize).max(2);
    let dt_h = span_h / (n_steps as f64);

    let mut ys = Vec::with_capacity(n_steps + 1);
    let mut lhas = Vec::with_capacity(n_steps + 1);
    let mut min_y = f64::INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    for i in 0..=n_steps {
        let h = window_start_h + (i as f64) * dt_h;
        let y = eval_alt_diff(h)?;
        let lha = eval_lha(h)?;
        ys.push(y);
        lhas.push(lha);
        min_y = min_y.min(y);
        max_y = max_y.max(y);
    }

    let mut rise_h: Option<f64> = None;
    let mut set_h: Option<f64> = None;
    let mut transit_h: Option<f64> = None;
    let mut eval_err: Option<ZijError> = None;

    for i in 0..n_steps {
        let h0 = window_start_h + (i as f64) * dt_h;
        let h1 = window_start_h + ((i + 1) as f64) * dt_h;

        // Rising crossing: y <= 0 -> y > 0
        if rise_h.is_none() && ys[i] <= 0.0 && ys[i + 1] > 0.0 {
            rise_h = brent_root(
                |x| match eval_alt_diff(x) {
                    Ok(v) => v,
                    Err(e) => {
                        if eval_err.is_none() {
                            eval_err = Some(e);
                        }
                        f64::NAN
                    }
                },
                h0,
                h1,
                1e-8,
                60,
            );
            if let Some(e) = eval_err.take() {
                return Err(e);
            }
        }
        // Setting crossing: y >= 0 -> y < 0
        if set_h.is_none() && ys[i] >= 0.0 && ys[i + 1] < 0.0 {
            set_h = brent_root(
                |x| match eval_alt_diff(x) {
                    Ok(v) => v,
                    Err(e) => {
                        if eval_err.is_none() {
                            eval_err = Some(e);
                        }
                        f64::NAN
                    }
                },
                h0,
                h1,
                1e-8,
                60,
            );
            if let Some(e) = eval_err.take() {
                return Err(e);
            }
        }
        // Upper transit: Local Hour Angle crosses 0 from negative to positive (without wrapping at +/- pi)
        if transit_h.is_none() && lhas[i] <= 0.0 && lhas[i + 1] > 0.0 && (lhas[i + 1] - lhas[i]) < PI {
            transit_h = brent_root(
                |x| match eval_lha(x) {
                    Ok(v) => v,
                    Err(e) => {
                        if eval_err.is_none() {
                            eval_err = Some(e);
                        }
                        f64::NAN
                    }
                },
                h0,
                h1,
                1e-9,
                60,
            );
            if let Some(e) = eval_err.take() {
                return Err(e);
            }
        }
    }

    let is_twilight = opts.target_altitude.is_some();
    let fallback_status = if min_y > 0.0 {
        if is_twilight {
            EventStatus::AlwaysBright
        } else {
            EventStatus::AlwaysAbove
        }
    } else if max_y < 0.0 {
        if is_twilight {
            EventStatus::AlwaysDark
        } else {
            EventStatus::AlwaysBelow
        }
    } else {
        EventStatus::None
    };

    Ok(RiseTransitSet {
        rise_local_hours: rise_h.map_or(fallback_status, |h| EventStatus::Occurred(h.rem_euclid(24.0))),
        transit_local_hours: transit_h.map_or(EventStatus::None, |h| EventStatus::Occurred(h.rem_euclid(24.0))),
        set_local_hours: set_h.map_or(fallback_status, |h| EventStatus::Occurred(h.rem_euclid(24.0))),
        rise_jd_ut: rise_h.map(|h| JulianDay(jd0_ut.0 + h / 24.0)),
        transit_jd_ut: transit_h.map(|h| JulianDay(jd0_ut.0 + h / 24.0)),
        set_jd_ut: set_h.map(|h| JulianDay(jd0_ut.0 + h / 24.0)),
    })
}
