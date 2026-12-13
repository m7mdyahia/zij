pub mod analytic;
pub mod spk;

use crate::error::Result;
use crate::units::{Au, Degrees, JulianDay, Kilometers, Vec3};
use serde::{Deserialize, Serialize};

pub use analytic::AnalyticEphemeris;
pub use spk::SpkEphemeris;

/// Reference frame in which an `EphemerisProvider` returns Cartesian/spherical vectors.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum EphemerisFrame {
    /// International Celestial Reference Frame / J2000 Equatorial (as returned by JPL DE440/DE421 SPK).
    IcrsEquatorial,
    /// True (apparent) Ecliptic and Equinox of Date (includes nutation & aberration where applicable).
    ApparentEclipticOfDate,
    /// Mean Ecliptic and Equinox of Date (geometric, pre-nutation).
    MeanEclipticOfDate,
}

/// Position (and optional velocity) of a celestial body at a given JDE (TT/TDB).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct BodyState {
    /// Position vector in kilometers.
    pub position_km: Vec3,
    /// Optional velocity vector in km/s (populated by SPK Chebyshev providers).
    pub velocity_km_s: Option<Vec3>,
    /// Coordinate reference frame of `position_km`.
    pub frame: EphemerisFrame,
}

impl BodyState {
    #[inline]
    pub fn distance_km(&self) -> Kilometers {
        Kilometers(self.position_km.norm())
    }

    #[inline]
    pub fn distance_au(&self) -> Au {
        self.distance_km().to_au()
    }

    /// Spherical coordinates `(longitude_deg in [0, 360), latitude_deg in [-90, 90], distance_km)`.
    pub fn to_spherical_deg(&self) -> (Degrees, Degrees, Kilometers) {
        let (lon, lat, r) = self.position_km.to_spherical();
        (lon.to_degrees(), lat.to_degrees(), Kilometers(r))
    }
}

/// Unified abstraction over fundamental ephemeris backends (JPL SPK, pure-Rust analytic, or test-only legacy `.ode`).
pub trait EphemerisProvider: Send + Sync {
    /// Human-readable model identifier recorded in `ModelProvenance`.
    fn name(&self) -> &str;

    /// Supported `[min_jd, max_jd]` epoch range (TT/TDB), or `None` if unbounded analytic.
    fn coverage_jd(&self) -> Option<(JulianDay, JulianDay)>;

    /// Geocentric position of the Sun at `jde` (TT/TDB).
    fn solar_geocentric(&self, jde: JulianDay) -> Result<BodyState>;

    /// Geocentric position of the Moon at `jde` (TT/TDB).
    fn lunar_geocentric(&self, jde: JulianDay) -> Result<BodyState>;

    /// Heliocentric / barycentric position of the Earth (optional; defaults to `-solar_geocentric`).
    fn earth_barycentric(&self, jde: JulianDay) -> Result<BodyState> {
        let sun = self.solar_geocentric(jde)?;
        Ok(BodyState {
            position_km: sun.position_km.scale(-1.0),
            velocity_km_s: sun.velocity_km_s.map(|v| v.scale(-1.0)),
            frame: sun.frame,
        })
    }
}
