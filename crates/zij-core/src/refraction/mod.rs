pub mod bennett;
pub mod hohenkerk;

use crate::units::{constants::WGS84_A_METERS, Degrees, Meters, ObserverLocation, Radians};

pub use bennett::{BennettSaemundssonRefraction, GeometricRefraction};
pub use hohenkerk::HohenkerkSinclairRefraction;

/// Unified atmospheric refraction interface (`apparent_alt = geometric_alt + R`).
pub trait RefractionModel: Send + Sync {
    fn name(&self) -> &str;

    /// Refraction correction `R >= 0` (in radians) given **observed/apparent** altitude.
    fn refraction_from_apparent(&self, apparent_alt: Radians, observer: &ObserverLocation) -> Radians;

    /// Refraction correction `R >= 0` (in radians) given **true/geometric (airless)** altitude.
    ///
    /// Default implementation solves `h_app - R(h_app) = h_geom` via fixed-point iteration.
    fn refraction_from_geometric(&self, geometric_alt: Radians, observer: &ObserverLocation) -> Radians {
        let mut h_app = geometric_alt.0;
        for _ in 0..8 {
            let r = self.refraction_from_apparent(Radians(h_app), observer).0;
            let next = geometric_alt.0 + r;
            if (next - h_app).abs() < 1e-11 {
                return Radians(r);
            }
            h_app = next;
        }
        self.refraction_from_apparent(Radians(h_app), observer)
    }

    #[inline]
    fn geometric_to_apparent(&self, geometric_alt: Radians, observer: &ObserverLocation) -> Radians {
        Radians(geometric_alt.0 + self.refraction_from_geometric(geometric_alt, observer).0)
    }

    #[inline]
    fn apparent_to_geometric(&self, apparent_alt: Radians, observer: &ObserverLocation) -> Radians {
        Radians(apparent_alt.0 - self.refraction_from_apparent(apparent_alt, observer).0)
    }
}

/// Horizon dip angle (positive radians) for observer elevation `H > 0` meters using
/// the exact spherical Earth formula `arccos(R_earth / (R_earth + H))`.
pub fn horizon_dip_spherical(elevation: Meters) -> Radians {
    if elevation.0 <= 0.0 {
        return Radians(0.0);
    }
    let ratio = (WGS84_A_METERS / (WGS84_A_METERS + elevation.0)).clamp(-1.0, 1.0);
    Radians(ratio.acos())
}

/// Legacy *Accurate Times* horizon dip formula (`0.02916666 * sqrt(H)` degrees = `1.75' * sqrt(H)`).
pub fn horizon_dip_legacy(elevation: Meters) -> Radians {
    if elevation.0 <= 0.0 {
        return Radians(0.0);
    }
    Degrees(0.02916666 * elevation.0.sqrt()).to_radians()
}
