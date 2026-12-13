//! Sun and Moon rise, upper transit (culmination), set, and twilight solver.

use crate::ephemeris::EphemerisProvider;
use crate::error::Result;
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

/// Computes local rise, upper transit, and set times for `body` on `date` (local civil date).
pub fn compute_rise_transit_set(
    date: CalendarDate,
    body: BodyKind,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
    opts: RiseTransitSetOptions,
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

    // Sample 25 hourly points (0..=24h)
    let mut ys = [0.0_f64; 25];
    let mut lhas = [0.0_f64; 25];
    let mut min_y = f64::INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    for i in 0..=24 {
        let h = i as f64;
        ys[i] = eval_alt_diff(h)?;
        lhas[i] = eval_lha(h)?;
        min_y = min_y.min(ys[i]);
        max_y = max_y.max(ys[i]);
    }

    let mut rise_h: Option<f64> = None;
    let mut set_h: Option<f64> = None;
    let mut transit_h: Option<f64> = None;

    for i in 0..24 {
        let h0 = i as f64;
        let h1 = (i + 1) as f64;

        // Rising crossing: y <= 0 -> y > 0
        if rise_h.is_none() && ys[i] <= 0.0 && ys[i + 1] > 0.0 {
            rise_h = brent_root(|x| eval_alt_diff(x).unwrap_or(0.0), h0, h1, 1e-8, 60);
        }
        // Setting crossing: y >= 0 -> y < 0
        if set_h.is_none() && ys[i] >= 0.0 && ys[i + 1] < 0.0 {
            set_h = brent_root(|x| eval_alt_diff(x).unwrap_or(0.0), h0, h1, 1e-8, 60);
        }
        // Upper transit: Local Hour Angle crosses 0 from negative to positive (without wrapping at +/- pi)
        if transit_h.is_none() && lhas[i] <= 0.0 && lhas[i + 1] > 0.0 && (lhas[i + 1] - lhas[i]) < PI {
            transit_h = brent_root(|x| eval_lha(x).unwrap_or(0.0), h0, h1, 1e-9, 60);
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
        rise_local_hours: rise_h.map_or(fallback_status, EventStatus::Occurred),
        transit_local_hours: transit_h.map_or(EventStatus::None, EventStatus::Occurred),
        set_local_hours: set_h.map_or(fallback_status, EventStatus::Occurred),
        rise_jd_ut: rise_h.map(|h| JulianDay(jd0_ut.0 + h / 24.0)),
        transit_jd_ut: transit_h.map(|h| JulianDay(jd0_ut.0 + h / 24.0)),
        set_jd_ut: set_h.map(|h| JulianDay(jd0_ut.0 + h / 24.0)),
    })
}
