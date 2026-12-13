//! Rigorous diurnal parallax, apparent semi-diameter, and Equatorial <-> Horizontal transforms.

use crate::frames::{EclipticCoords, EquatorialCoords};
use crate::topocentric::ellipsoid::wgs84_geocentric;
use crate::units::{
    constants::{AU_KM, WGS84_A_METERS},
    Degrees, ObserverLocation, Radians,
};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

const EARTH_RADIUS_KM: f64 = WGS84_A_METERS / 1000.0;
/// IAU 1976 lunar radius ratio `k = R_moon / R_earth_eq`.
pub const MOON_K: f64 = 0.2725076;
/// Solar semi-diameter at 1 AU in degrees (`959.63"`).
pub const SUN_SD_1AU_DEG: f64 = 0.26656389;

/// Local horizontal coordinates (`Altitude` above horizon, `Azimuth` clockwise from True North).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct HorizontalCoords {
    /// Altitude in radians `[-pi/2, +pi/2]`.
    pub altitude: Radians,
    /// Azimuth in radians `[0, 2*pi)`, measured clockwise from North (`0=N, pi/2=E, pi=S, 3pi/2=W`).
    pub azimuth: Radians,
}

/// Complete geocentric + topocentric observation bundle for a celestial body.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct TopocentricObservation {
    pub geocentric_eq: EquatorialCoords,
    pub topocentric_eq: EquatorialCoords,
    pub topocentric_ecl: EclipticCoords,
    pub geometric_horizontal: HorizontalCoords,
    pub apparent_altitude: Radians,
    pub refraction: Radians,
    pub horizontal_parallax: Radians,
    pub semi_diameter: Radians,
}

/// Equatorial horizontal parallax `pi = arcsin(R_earth / distance_km)`.
#[inline]
pub fn horizontal_parallax(distance_km: f64) -> Radians {
    if distance_km <= EARTH_RADIUS_KM {
        return Radians(0.0);
    }
    Radians((EARTH_RADIUS_KM / distance_km).clamp(-1.0, 1.0).asin())
}

/// Apparent solar semi-diameter at distance `distance_km`.
#[inline]
pub fn sun_semi_diameter(distance_km: f64) -> Radians {
    let r_au = distance_km / AU_KM;
    if r_au <= 0.0 {
        return Radians(0.0);
    }
    Degrees(SUN_SD_1AU_DEG / r_au).to_radians()
}

/// Apparent lunar semi-diameter at distance `distance_km` (`arcsin(k * sin(pi))`).
#[inline]
pub fn moon_semi_diameter(distance_km: f64) -> Radians {
    let pi_rad = horizontal_parallax(distance_km).0;
    Radians((MOON_K * pi_rad.sin()).clamp(-1.0, 1.0).asin())
}

/// Rigorous diurnal parallax conversion from geocentric to topocentric equatorial coordinates (Meeus Ch. 40).
pub fn geocentric_to_topocentric_equatorial(
    geo: EquatorialCoords,
    gast: Radians,
    observer: &ObserverLocation,
) -> EquatorialCoords {
    let sin_pi = (EARTH_RADIUS_KM / geo.distance_km).clamp(-1.0, 1.0);
    let site = wgs84_geocentric(observer);
    let lon_e = observer.longitude.to_radians().0;
    // Local Hour Angle H = GAST + lon_E - RA
    let h = gast.0 + lon_e - geo.ra.0;
    let (sh, ch) = h.sin_cos();
    let (sd, cd) = geo.dec.sin_cos();

    let delta_ra = (-site.rho_cos_phi_prime * sin_pi * sh)
        .atan2(cd - site.rho_cos_phi_prime * sin_pi * ch);
    let ra_topo = (geo.ra.0 + delta_ra).rem_euclid(2.0 * PI);
    let dec_topo = ((sd - site.rho_sin_phi_prime * sin_pi) * delta_ra.cos())
        .atan2(cd - site.rho_cos_phi_prime * sin_pi * ch);

    // Topocentric distance (exact geometric vector length)
    let x = cd * ch - site.rho_cos_phi_prime * sin_pi;
    let y = cd * sh;
    let z = sd - site.rho_sin_phi_prime * sin_pi;
    let dist_topo = geo.distance_km * (x * x + y * y + z * z).sqrt();

    EquatorialCoords {
        ra: Radians(ra_topo),
        dec: Radians(dec_topo),
        distance_km: dist_topo,
    }
}

/// Converts equatorial `(RA, Dec)` to local horizontal `(Altitude, Azimuth clockwise from North)`.
pub fn equatorial_to_horizontal(
    eq: EquatorialCoords,
    gast: Radians,
    observer: &ObserverLocation,
) -> HorizontalCoords {
    let phi = observer.latitude.to_radians().0;
    let lon_e = observer.longitude.to_radians().0;
    let h = gast.0 + lon_e - eq.ra.0;

    let (sh, ch) = h.sin_cos();
    let (sd, cd) = eq.dec.sin_cos();
    let (sp, cp) = phi.sin_cos();

    let sin_alt = (sp * sd + cp * cd * ch).clamp(-1.0, 1.0);
    let alt = sin_alt.asin();

    // Azimuth measured clockwise from North:
    // y = -sin(H) * cos(dec), x = sin(dec)*cos(phi) - cos(dec)*sin(phi)*cos(H)
    let az = (-sh * cd)
        .atan2(sd * cp - cd * sp * ch)
        .rem_euclid(2.0 * PI);

    HorizontalCoords {
        altitude: Radians(alt),
        azimuth: Radians(az),
    }
}

/// Converts local horizontal `(Altitude, Azimuth clockwise from North)` back to equatorial `(RA, Dec)`.
pub fn horizontal_to_equatorial(
    horiz: HorizontalCoords,
    gast: Radians,
    observer: &ObserverLocation,
    distance_km: f64,
) -> EquatorialCoords {
    let phi = observer.latitude.to_radians().0;
    let lon_e = observer.longitude.to_radians().0;
    let (sa, ca) = horiz.altitude.sin_cos();
    let (saz, caz) = horiz.azimuth.sin_cos();
    let (sp, cp) = phi.sin_cos();

    let sin_dec = (sp * sa + cp * ca * caz).clamp(-1.0, 1.0);
    let dec = sin_dec.asin();

    // Local Hour Angle H
    let h = (-saz * ca).atan2(sa * cp - ca * sp * caz);
    let ra = (gast.0 + lon_e - h).rem_euclid(2.0 * PI);

    EquatorialCoords {
        ra: Radians(ra),
        dec: Radians(dec),
        distance_km,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn equatorial_horizontal_roundtrip() {
        let obs = ObserverLocation::new(30.0569, 31.2228, 50.0, 2.0).unwrap();
        let gast = Degrees(123.456).to_radians();
        let eq = EquatorialCoords {
            ra: Degrees(210.25).to_radians(),
            dec: Degrees(-15.5).to_radians(),
            distance_km: 384_400.0,
        };
        let horiz = equatorial_to_horizontal(eq, gast, &obs);
        let back = horizontal_to_equatorial(horiz, gast, &obs, eq.distance_km);
        assert!((back.ra.0 - eq.ra.0).abs() < 1e-12);
        assert!((back.dec.0 - eq.dec.0).abs() < 1e-12);
    }
}
