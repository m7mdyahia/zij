//! **Project Zij (`زيج`) — Pure-Rust Fundamental Astronomy & Islamic Astronomical Engine**
//!
//! Zero-UI, deterministic, WASM-compatible calculation library with full
//! explainable calculation traces.

pub mod eclipse;
pub mod ephemeris;
pub mod error;
pub mod events;
pub mod frames;
pub mod hijri;
pub mod hilal;
pub mod qiblah;
pub mod refraction;
pub mod salat;
pub mod time;
pub mod topocentric;
pub mod trace;
pub mod units;

pub use error::{Result, ZijError};
pub use trace::{ExplainableResult, ModelProvenance, TraceStep};
pub use units::{
    Arcseconds, AtmosphereParams, Au, CityShiftMode, Degrees, DeltaTSeconds, JulianDay, Kilometers,
    Meters, ObserverLocation, Radians, Vec3,
};
