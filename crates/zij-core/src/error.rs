use thiserror::Error;

/// Domain errors for Project Zij calculations and data loading.
///
/// Astronomical edge states (such as polar day/night, continuous twilight, or
/// a skipped moonrise on a given day) are modeled as explicit result enums
/// rather than errors.
#[derive(Debug, Error)]
pub enum ZijError {
    #[error("invalid calendar date: {year}-{month:02}-{day:02}")]
    InvalidDate { year: i32, month: u8, day: u8 },

    #[error("invalid geographic coordinate: {0}")]
    InvalidCoordinate(String),

    #[error("invalid atmospheric parameter: {0}")]
    InvalidAtmosphere(String),

    #[error("ephemeris epoch out of coverage: JD {jd:.5} (supported: [{min_jd:.5}, {max_jd:.5}])")]
    EpochOutOfRange { jd: f64, min_jd: f64, max_jd: f64 },

    #[error("missing ephemeris segment for target={target} relative to center={center} at ET={et:.3}s")]
    MissingEphemerisSegment { target: i32, center: i32, et: f64 },

    #[error("invalid DAF/SPK binary format: {0}")]
    InvalidSpkFormat(String),

    #[error("invalid IERS Bulletin A data: {0}")]
    InvalidIersData(String),

    #[error("solver failed to converge: {0}")]
    NonConvergence(String),

    #[cfg(feature = "std-fs")]
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
}

pub type Result<T> = std::result::Result<T, ZijError>;
