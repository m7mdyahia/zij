pub mod aberration;
pub mod nutation;
pub mod precession;

use crate::ephemeris::{BodyState, EphemerisFrame};
use crate::units::{Degrees, JulianDay, Radians, Vec3};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

pub use aberration::{apply_annual_aberration, apply_solar_light_deflection, light_time_days};
pub use nutation::{nutation_iau2000b, NutationResult};
pub use precession::{
    era_iau2000, gast_iau2006, gmst_iau2006, j2000_to_jnow_equatorial,
    j2000_to_true_of_date_iau2006, jnow_to_j2000_equatorial, mean_obliquity_iau2006,
    mean_obliquity_laskar, pnm_iau2006_2000b, true_of_date_to_j2000_iau2006,
};

/// 3x3 row-major rotation matrix for fundamental astronomy frame transformations.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Mat3(pub [[f64; 3]; 3]);

impl Mat3 {
    pub const IDENTITY: Self = Self([[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]);

    /// Right-handed rotation about the X-axis by `angle` radians (IAU SOFA `iauRx` convention).
    pub fn rot_x(angle: f64) -> Self {
        let (s, c) = angle.sin_cos();
        Self([[1.0, 0.0, 0.0], [0.0, c, s], [0.0, -s, c]])
    }

    /// Right-handed rotation about the Y-axis by `angle` radians (IAU SOFA `iauRy` convention).
    pub fn rot_y(angle: f64) -> Self {
        let (s, c) = angle.sin_cos();
        Self([[c, 0.0, -s], [0.0, 1.0, 0.0], [s, 0.0, c]])
    }

    /// Right-handed rotation about the Z-axis by `angle` radians (IAU SOFA `iauRz` convention).
    pub fn rot_z(angle: f64) -> Self {
        let (s, c) = angle.sin_cos();
        Self([[c, s, 0.0], [-s, c, 0.0], [0.0, 0.0, 1.0]])
    }

    pub fn mul_vec(&self, v: Vec3) -> Vec3 {
        let m = &self.0;
        Vec3::new(
            m[0][0] * v.x + m[0][1] * v.y + m[0][2] * v.z,
            m[1][0] * v.x + m[1][1] * v.y + m[1][2] * v.z,
            m[2][0] * v.x + m[2][1] * v.y + m[2][2] * v.z,
        )
    }

    pub fn mul_mat(&self, rhs: &Self) -> Self {
        let mut out = [[0.0; 3]; 3];
        for (i, row) in out.iter_mut().enumerate() {
            for (j, cell) in row.iter_mut().enumerate() {
                *cell = self.0[i][0] * rhs.0[0][j]
                    + self.0[i][1] * rhs.0[1][j]
                    + self.0[i][2] * rhs.0[2][j];
            }
        }
        Self(out)
    }

    pub fn transpose(&self) -> Self {
        let m = &self.0;
        Self([
            [m[0][0], m[1][0], m[2][0]],
            [m[0][1], m[1][1], m[2][1]],
            [m[0][2], m[1][2], m[2][2]],
        ])
    }
}

/// Equatorial spherical coordinates `(RA, Dec, Distance)`.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct EquatorialCoords {
    /// Right Ascension in radians `[0, 2*pi)`.
    pub ra: Radians,
    /// Declination in radians `[-pi/2, +pi/2]`.
    pub dec: Radians,
    /// Distance in kilometers.
    pub distance_km: f64,
}

impl EquatorialCoords {
    pub fn from_cartesian(v: Vec3) -> Self {
        let (ra, dec, r) = v.to_spherical();
        Self {
            ra,
            dec,
            distance_km: r,
        }
    }

    pub fn to_cartesian(self) -> Vec3 {
        Vec3::from_spherical(self.ra, self.dec, self.distance_km)
    }

    pub fn ra_hours(self) -> f64 {
        self.ra.to_degrees().normalize_360().0 / 15.0
    }

    pub fn dec_deg(self) -> Degrees {
        self.dec.to_degrees()
    }
}

/// Ecliptic spherical coordinates `(Longitude, Latitude, Distance)`.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct EclipticCoords {
    /// Ecliptic longitude in radians `[0, 2*pi)`.
    pub lon: Radians,
    /// Ecliptic latitude in radians `[-pi/2, +pi/2]`.
    pub lat: Radians,
    /// Distance in kilometers.
    pub distance_km: f64,
}

impl EclipticCoords {
    pub fn from_cartesian(v: Vec3) -> Self {
        let (lon, lat, r) = v.to_spherical();
        Self {
            lon,
            lat,
            distance_km: r,
        }
    }

    pub fn to_cartesian(self) -> Vec3 {
        Vec3::from_spherical(self.lon, self.lat, self.distance_km)
    }
}

/// Converts ecliptic coordinates `(lon, lat)` to equatorial `(ra, dec)` given obliquity `eps`.
pub fn ecliptic_to_equatorial(ecl: EclipticCoords, eps: Radians) -> EquatorialCoords {
    let (sl, cl) = ecl.lon.sin_cos();
    let (sb, cb) = ecl.lat.sin_cos();
    let (se, ce) = eps.sin_cos();

    let ra = (sl * ce - (sb / cb) * se).atan2(cl).rem_euclid(2.0 * PI);
    let dec = (sb * ce + cb * se * sl).clamp(-1.0, 1.0).asin();
    EquatorialCoords {
        ra: Radians(ra),
        dec: Radians(dec),
        distance_km: ecl.distance_km,
    }
}

/// Converts equatorial coordinates `(ra, dec)` to ecliptic `(lon, lat)` given obliquity `eps`.
pub fn equatorial_to_ecliptic(eq: EquatorialCoords, eps: Radians) -> EclipticCoords {
    let (sa, ca) = eq.ra.sin_cos();
    let (sd, cd) = eq.dec.sin_cos();
    let (se, ce) = eps.sin_cos();

    let lon = (sa * ce + (sd / cd) * se).atan2(ca).rem_euclid(2.0 * PI);
    let lat = (sd * ce - cd * se * sa).clamp(-1.0, 1.0).asin();
    EclipticCoords {
        lon: Radians(lon),
        lat: Radians(lat),
        distance_km: eq.distance_km,
    }
}

/// Converts any `BodyState` (whether ICRS Equatorial from SPK or Apparent Ecliptic of Date from
/// Analytic/Legacy providers) into Apparent Equatorial of Date (`True Equator and Equinox of Date`).
///
/// For `EphemerisFrame::IcrsEquatorial`: applies IAU 2006/2000B frame-bias + precession + nutation
/// matrix (`pnm_iau2006_2000b`). Annual aberration should be applied beforehand via
/// `apply_annual_aberration` when transforming astrometric ICRS vectors.
pub fn body_state_to_apparent_equatorial(
    state: BodyState,
    jde: JulianDay,
    true_obliquity: Radians,
) -> EquatorialCoords {
    match state.frame {
        EphemerisFrame::IcrsEquatorial => {
            let pnm = pnm_iau2006_2000b(jde);
            let true_vec = pnm.mul_vec(state.position_km);
            EquatorialCoords::from_cartesian(true_vec)
        }
        EphemerisFrame::ApparentEclipticOfDate | EphemerisFrame::MeanEclipticOfDate => {
            let ecl = EclipticCoords::from_cartesian(state.position_km);
            ecliptic_to_equatorial(ecl, true_obliquity)
        }
    }
}
