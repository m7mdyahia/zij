//! WGS84 Earth ellipsoid geodetic-to-geocentric conversion (Meeus Ch. 11 / IAU).

use crate::units::{
    constants::{WGS84_A_METERS, WGS84_INV_F},
    ObserverLocation,
};
use serde::{Deserialize, Serialize};

/// Geocentric observer cylindrical coordinates in units of Earth equatorial radii.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct GeocentricSite {
    pub rho_sin_phi_prime: f64,
    pub rho_cos_phi_prime: f64,
}

/// Computes `rho * sin(phi')` and `rho * cos(phi')` on the WGS84 reference ellipsoid.
pub fn wgs84_geocentric(observer: &ObserverLocation) -> GeocentricSite {
    let phi = observer.latitude.to_radians().0;
    let h = observer.elevation.0;
    let b_over_a = 1.0 - 1.0 / WGS84_INV_F; // 0.9966471893352525
    let u = (b_over_a * phi.tan()).atan();
    let (su, cu) = u.sin_cos();
    let (sp, cp) = phi.sin_cos();
    let h_ratio = h / WGS84_A_METERS;
    GeocentricSite {
        rho_sin_phi_prime: b_over_a * su + h_ratio * sp,
        rho_cos_phi_prime: cu + h_ratio * cp,
    }
}
