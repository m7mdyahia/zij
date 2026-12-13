//! Fast analytic refraction models: P/T-scaled Bennett (1982) / Sæmundsson (1986) and Geometric (R = 0).

use crate::refraction::RefractionModel;
use crate::units::{Degrees, ObserverLocation, Radians};

/// Fast P/T-scaled Bennett (1982) & Sæmundsson (1986) atmospheric refraction (Meeus Ch. 16).
#[derive(Debug, Clone, Copy, Default)]
pub struct BennettSaemundssonRefraction;

impl RefractionModel for BennettSaemundssonRefraction {
    fn name(&self) -> &str {
        "Bennett-Saemundsson-PT"
    }

    fn refraction_from_apparent(&self, apparent_alt: Radians, observer: &ObserverLocation) -> Radians {
        let h_deg = apparent_alt.to_degrees().0;
        if h_deg < -2.0 {
            return Radians(0.0);
        }
        let h = h_deg.max(-1.0);
        // Bennett (1982) in arcminutes
        let r_arcmin = 1.0 / (h + 7.31 / (h + 4.4)).to_radians().tan();
        let atm = &observer.atmosphere;
        let pt_scale = (atm.pressure_mbar / 1010.0) * (283.0 / (273.0 + atm.temperature_c));
        Degrees((r_arcmin * pt_scale).max(0.0) / 60.0).to_radians()
    }

    fn refraction_from_geometric(&self, geometric_alt: Radians, observer: &ObserverLocation) -> Radians {
        let h_deg = geometric_alt.to_degrees().0;
        if h_deg < -2.5 {
            return Radians(0.0);
        }
        let h = h_deg.max(-1.5);
        // Sæmundsson (1986) in arcminutes
        let r_arcmin = 1.02 / (h + 10.3 / (h + 5.11)).to_radians().tan();
        let atm = &observer.atmosphere;
        let pt_scale = (atm.pressure_mbar / 1010.0) * (283.0 / (273.0 + atm.temperature_c));
        Degrees((r_arcmin * pt_scale).max(0.0) / 60.0).to_radians()
    }
}

/// Airless / geometric refraction model (`R = 0` everywhere).
#[derive(Debug, Clone, Copy, Default)]
pub struct GeometricRefraction;

impl RefractionModel for GeometricRefraction {
    fn name(&self) -> &str {
        "Geometric-Airless"
    }

    fn refraction_from_apparent(&self, _apparent_alt: Radians, _observer: &ObserverLocation) -> Radians {
        Radians(0.0)
    }

    fn refraction_from_geometric(&self, _geometric_alt: Radians, _observer: &ObserverLocation) -> Radians {
        Radians(0.0)
    }
}
