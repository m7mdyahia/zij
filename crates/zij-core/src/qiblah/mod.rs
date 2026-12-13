//! Qiblah great-circle bearing, Qiblah Sun & Shadow alignment times, and world-map grid.

use crate::ephemeris::EphemerisProvider;
use crate::error::Result;
use crate::events::rise_set::BodyKind;
use crate::events::solver::{apparent_equatorial, brent_root};
use crate::frames::gast_iau2006;
use crate::time::{CalendarDate, DeltaTProvider, TimeInstant};
use crate::topocentric::{equatorial_to_horizontal, geocentric_to_topocentric_equatorial};
use crate::trace::{ExplainableResult, ModelProvenance, TraceStep};
use crate::units::{Degrees, JulianDay, ObserverLocation};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// Reference Ka'bah geographic coordinates.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct KaabaCoords {
    pub latitude_deg: f64,
    pub longitude_deg: f64,
}

/// Modern WGS84 surveyed Ka'bah center coordinates.
pub const KAABA_WGS84: KaabaCoords = KaabaCoords {
    latitude_deg: 21.422_487,
    longitude_deg: 39.826_206,
};

/// Legacy *Accurate Times 5.7* Ka'bah coordinates (`frmqib` / `FUN_004c4560`).
pub const KAABA_ACCURATE_TIMES: KaabaCoords = KaabaCoords {
    latitude_deg: 21.422_63,
    longitude_deg: 39.826_116_7,
};

/// Local times when the Sun or the Sun's shadow aligns with the Qiblah direction.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct QiblahSunTimes {
    pub bearing_deg: Degrees,
    /// Local hour when the Sun's azimuth equals the Qiblah bearing (while Sun altitude > 0).
    pub sun_at_qiblah_local_hours: Option<f64>,
    /// Local hour when the Sun's shadow points toward the Qiblah (Sun azimuth == Qiblah + 180°).
    pub shadow_at_qiblah_local_hours: Option<f64>,
}

/// Computes the great-circle Qiblah bearing clockwise from True North (`[0°, 360°)`).
pub fn qiblah_bearing(observer: &ObserverLocation, kaaba: KaabaCoords) -> ExplainableResult<Degrees> {
    let phi = observer.latitude.to_radians().0;
    let lam = observer.longitude.to_radians().0;
    let phi_k = kaaba.latitude_deg.to_radians();
    let lam_k = kaaba.longitude_deg.to_radians();

    let dlam = lam_k - lam;
    let q = dlam
        .sin()
        .atan2(phi.cos() * phi_k.tan() - phi.sin() * dlam.cos())
        .to_degrees()
        .rem_euclid(360.0);

    let prov = ModelProvenance {
        frame: "Spherical-Great-Circle".to_string(),
        ..Default::default()
    };
    ExplainableResult::new(Degrees(q), prov).with_trace(vec![
        TraceStep::new("qiblah_bearing_deg", "Qiblah Bearing (Clockwise from True North)", q, "deg"),
        TraceStep::new("kaaba_lat_deg", "Ka'bah Latitude", kaaba.latitude_deg, "deg"),
        TraceStep::new("kaaba_lon_deg", "Ka'bah Longitude", kaaba.longitude_deg, "deg"),
    ])
}

/// Finds the local times on `date` when the Sun or its shadow aligns with the Qiblah direction.
pub fn qiblah_sun_times(
    date: CalendarDate,
    observer: &ObserverLocation,
    kaaba: KaabaCoords,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<QiblahSunTimes> {
    let bearing = qiblah_bearing(observer, kaaba).value;
    let target_sun = bearing.to_radians().0;
    let target_shadow = (target_sun + PI).rem_euclid(2.0 * PI);

    let midnight_local = CalendarDate::new(date.year, date.month, date.day, 0.0)?;
    let jd0_ut = JulianDay(midnight_local.to_jd().0 - observer.utc_offset_hours / 24.0);

    let eval_az_diff = |local_h: f64, target_rad: f64| -> Result<(f64, f64)> {
        let jd_ut = JulianDay(jd0_ut.0 + local_h / 24.0);
        let inst = TimeInstant::from_ut1(jd_ut, delta_t);
        let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt);
        let geo = apparent_equatorial(ephemeris, BodyKind::Sun, inst.jd_tt)?;
        let topo = geocentric_to_topocentric_equatorial(geo, gast, observer);
        let hz = equatorial_to_horizontal(topo, gast, observer);
        let mut d = (hz.azimuth.0 - target_rad).rem_euclid(2.0 * PI);
        if d > PI {
            d -= 2.0 * PI;
        }
        Ok((d, hz.altitude.0))
    };

    let find_crossing = |target_rad: f64| -> Result<Option<f64>> {
        let mut prev_h = 0.0;
        let (mut prev_d, mut prev_alt) = eval_az_diff(prev_h, target_rad)?;
        for step in 1..=48 {
            let h = (step as f64) * 0.5;
            let (d, alt) = eval_az_diff(h, target_rad)?;
            if prev_d.signum() != d.signum()
                && (d - prev_d).abs() < PI
                && (prev_alt > -0.02 || alt > -0.02)
            {
                if let Some(root) = brent_root(
                    |x| eval_az_diff(x, target_rad).map(|(dd, _)| dd).unwrap_or(0.0),
                    prev_h,
                    h,
                    1e-7,
                    50,
                ) {
                    let (_, root_alt) = eval_az_diff(root, target_rad)?;
                    if root_alt > 0.0 {
                        return Ok(Some(root));
                    }
                }
            }
            prev_h = h;
            prev_d = d;
            prev_alt = alt;
        }
        Ok(None)
    };

    Ok(QiblahSunTimes {
        bearing_deg: bearing,
        sun_at_qiblah_local_hours: find_crossing(target_sun)?,
        shadow_at_qiblah_local_hours: find_crossing(target_shadow)?,
    })
}

/// Computes an equirectangular Qiblah bearing grid (row-major, `lat` from `+60°` to `-60°`, `lon` from `-180°` to `+180°`).
pub fn qiblah_world_grid(width: usize, height: usize, kaaba: KaabaCoords) -> Vec<f64> {
    let mut grid = Vec::with_capacity(width * height);
    for y in 0..height {
        let lat = 60.0 - (y as f64) * 120.0 / (height.max(1) as f64);
        for x in 0..width {
            let lon = -180.0 + (x as f64) * 360.0 / (width.max(1) as f64);
            let obs = ObserverLocation::new(lat, lon, 0.0, 0.0).unwrap();
            grid.push(qiblah_bearing(&obs, kaaba).value.0);
        }
    }
    grid
}
