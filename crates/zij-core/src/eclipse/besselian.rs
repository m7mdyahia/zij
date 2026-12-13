//! Dynamic Besselian elements computed directly from any `EphemerisProvider` (no precomputed tables).

use crate::ephemeris::EphemerisProvider;
use crate::error::Result;
use crate::events::rise_set::BodyKind;
use crate::events::solver::apparent_equatorial;
use crate::frames::gast_iau2006;
use crate::time::{DeltaTProvider, TimeInstant};
use crate::units::{constants::WGS84_A_METERS, JulianDay, Radians, Vec3};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

const EARTH_RADIUS_KM: f64 = WGS84_A_METERS / 1000.0;
/// IAU solar photospheric radius in Earth equatorial radii (`696,000 / 6378.137`).
const SUN_RADIUS_ER: f64 = 696_000.0 / EARTH_RADIUS_KM;
/// IAU 1982 lunar mean radius ratio for penumbral contacts.
const K_PENUMBRA: f64 = 0.272_507_6;
/// IAU 1982 lunar limb-valley radius ratio for umbral (C2/C3) contacts.
const K_UMBRA: f64 = 0.272_281;

/// Instantaneous Besselian elements of a solar eclipse at `jd_ut` / `jd_tt`.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct BesselianElements {
    pub jd_ut: JulianDay,
    pub jd_tt: JulianDay,
    /// Moon shadow-axis intersection with fundamental plane (Earth equatorial radii).
    pub x: f64,
    pub y: f64,
    pub z: f64,
    /// Declination `d` of shadow axis (radians).
    pub d: Radians,
    /// Greenwich hour angle `mu` of shadow axis (radians, `[0, 2*pi)`).
    pub mu: Radians,
    /// Penumbral cone radius `l1` on fundamental plane (Earth radii, always > 0).
    pub l1: f64,
    /// Umbral cone radius `l2` on fundamental plane (Earth radii; `< 0` = total, `> 0` = annular).
    pub l2: f64,
    /// `tan(f1)` for penumbral cone.
    pub tan_f1: f64,
    /// `tan(f2)` for umbral cone.
    pub tan_f2: f64,
}

/// Computes exact instantaneous Besselian elements directly from `ephemeris` at `jd_ut`.
pub fn compute_besselian_elements(
    jd_ut: JulianDay,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
) -> Result<BesselianElements> {
    let inst = TimeInstant::from_ut1(jd_ut, delta_t);
    let jde = inst.jd_tt;
    let gast = gast_iau2006(inst.jd_ut1, jde);

    let sun_eq = apparent_equatorial(ephemeris, BodyKind::Sun, jde)?;
    let moon_eq = apparent_equatorial(ephemeris, BodyKind::Moon, jde)?;

    // Geocentric equatorial vectors in Earth equatorial radii
    let r_s = sun_eq.to_cartesian().scale(1.0 / EARTH_RADIUS_KM);
    let r_m = moon_eq.to_cartesian().scale(1.0 / EARTH_RADIUS_KM);

    // Shadow axis vector g = r_s - r_m (pointing from Moon toward Sun)
    let g_vec = r_s.sub(r_m);
    let g_len = g_vec.norm();
    let k_hat = g_vec.scale(1.0 / g_len);

    let a = k_hat.y.atan2(k_hat.x).rem_euclid(2.0 * PI);
    let d = k_hat.z.clamp(-1.0, 1.0).asin();
    let mu = (gast.0 - a).rem_euclid(2.0 * PI);

    let (sa, ca) = a.sin_cos();
    let (sd, cd) = d.sin_cos();

    // Fundamental plane orthonormal basis (i, j, k)
    let i_hat = Vec3::new(-sa, ca, 0.0);
    let j_hat = Vec3::new(-sd * ca, -sd * sa, cd);

    let x = r_m.dot(i_hat);
    let y = r_m.dot(j_hat);
    let z = r_m.dot(k_hat);

    let sin_f1 = ((SUN_RADIUS_ER + K_PENUMBRA) / g_len).clamp(-1.0, 1.0);
    let sin_f2 = ((SUN_RADIUS_ER - K_UMBRA) / g_len).clamp(-1.0, 1.0);
    let f1 = sin_f1.asin();
    let f2 = sin_f2.asin();
    let tan_f1 = f1.tan();
    let tan_f2 = f2.tan();

    let l1 = z * tan_f1 + K_PENUMBRA / f1.cos();
    let l2 = z * tan_f2 - K_UMBRA / f2.cos();

    Ok(BesselianElements {
        jd_ut: inst.jd_ut1,
        jd_tt: jde,
        x,
        y,
        z,
        d: Radians(d),
        mu: Radians(mu),
        l1,
        l2,
        tan_f1,
        tan_f2,
    })
}
