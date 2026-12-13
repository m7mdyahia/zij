use crate::error::{Result, ZijError};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// Physical & astronomical constants (IAU 2012 / WGS84).
pub mod constants {
    /// Astronomical Unit in kilometers (IAU 2012 exact definition).
    pub const AU_KM: f64 = 149_597_870.7;
    /// Seconds per Julian day.
    pub const SECONDS_PER_DAY: f64 = 86_400.0;
    /// Julian Day of J2000.0 (2000-01-01 12:00:00 TT).
    pub const J2000_JD: f64 = 2_451_545.0;
    /// Days per Julian century.
    pub const DAYS_PER_CENTURY: f64 = 36_525.0;
    /// Days per Julian millennium.
    pub const DAYS_PER_MILLENNIUM: f64 = 365_250.0;
    /// WGS84 Earth equatorial radius in meters.
    pub const WGS84_A_METERS: f64 = 6_378_137.0;
    /// WGS84 Earth flattening inverse (1/f).
    pub const WGS84_INV_F: f64 = 298.257_223_563;
    /// Speed of light in AU per day.
    pub const C_AU_PER_DAY: f64 = 173.144_632_674_240_34;
    /// Light-time for 1 AU in days (1 / C_AU_PER_DAY).
    pub const LIGHT_TIME_PER_AU_DAYS: f64 = 0.005_775_518_331_436_995;
    /// Arcseconds per radian.
    pub const ARCSEC_PER_RAD: f64 = 206_264.806_247_096_36;
}

/// Angle in radians.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Default, Serialize, Deserialize)]
pub struct Radians(pub f64);

impl Radians {
    #[inline]
    pub const fn new(val: f64) -> Self {
        Self(val)
    }

    #[inline]
    pub fn to_degrees(self) -> Degrees {
        Degrees(self.0.to_degrees())
    }

    #[inline]
    pub fn to_arcseconds(self) -> Arcseconds {
        Arcseconds(self.0 * constants::ARCSEC_PER_RAD)
    }

    #[inline]
    pub fn normalize_2pi(self) -> Self {
        let two_pi = 2.0 * PI;
        Self(self.0.rem_euclid(two_pi))
    }

    #[inline]
    pub fn sin_cos(self) -> (f64, f64) {
        self.0.sin_cos()
    }
}

/// Angle in degrees.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Default, Serialize, Deserialize)]
pub struct Degrees(pub f64);

impl Degrees {
    #[inline]
    pub const fn new(val: f64) -> Self {
        Self(val)
    }

    #[inline]
    pub fn from_dms(deg: i32, min: u8, sec: f64, negative: bool) -> Self {
        let abs_val = (deg.unsigned_abs() as f64) + (min as f64) / 60.0 + sec / 3600.0;
        Self(if negative || deg < 0 { -abs_val } else { abs_val })
    }

    #[inline]
    pub fn to_radians(self) -> Radians {
        Radians(self.0.to_radians())
    }

    #[inline]
    pub fn to_arcseconds(self) -> Arcseconds {
        Arcseconds(self.0 * 3600.0)
    }

    #[inline]
    pub fn normalize_360(self) -> Self {
        Self(self.0.rem_euclid(360.0))
    }

    #[inline]
    pub fn normalize_pm180(self) -> Self {
        let mut x = self.0.rem_euclid(360.0);
        if x >= 180.0 {
            x -= 360.0;
        }
        Self(x)
    }
}

/// Angle in arcseconds.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Default, Serialize, Deserialize)]
pub struct Arcseconds(pub f64);

impl Arcseconds {
    #[inline]
    pub const fn new(val: f64) -> Self {
        Self(val)
    }

    #[inline]
    pub fn to_degrees(self) -> Degrees {
        Degrees(self.0 / 3600.0)
    }

    #[inline]
    pub fn to_radians(self) -> Radians {
        Radians(self.0 / constants::ARCSEC_PER_RAD)
    }
}

/// Distance in Astronomical Units.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Default, Serialize, Deserialize)]
pub struct Au(pub f64);

impl Au {
    #[inline]
    pub fn to_km(self) -> Kilometers {
        Kilometers(self.0 * constants::AU_KM)
    }
}

/// Distance in kilometers.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Default, Serialize, Deserialize)]
pub struct Kilometers(pub f64);

impl Kilometers {
    #[inline]
    pub fn to_au(self) -> Au {
        Au(self.0 / constants::AU_KM)
    }
}

/// Height or elevation in meters.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Default, Serialize, Deserialize)]
pub struct Meters(pub f64);

/// Julian Day number (continuous day count since -4712-01-01 12:00).
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Default, Serialize, Deserialize)]
pub struct JulianDay(pub f64);

impl JulianDay {
    #[inline]
    pub const fn new(val: f64) -> Self {
        Self(val)
    }

    /// Julian centuries from J2000.0: `(JD - 2451545.0) / 36525.0`.
    #[inline]
    pub fn centuries_since_j2000(self) -> f64 {
        (self.0 - constants::J2000_JD) / constants::DAYS_PER_CENTURY
    }

    /// Julian millennia from J2000.0: `(JD - 2451545.0) / 365250.0`.
    #[inline]
    pub fn millennia_since_j2000(self) -> f64 {
        (self.0 - constants::J2000_JD) / constants::DAYS_PER_MILLENNIUM
    }

    /// Ephemeris Time (ET / TDB) seconds past J2000.0, as used by NAIF SPK kernels.
    #[inline]
    pub fn seconds_since_j2000(self) -> f64 {
        (self.0 - constants::J2000_JD) * constants::SECONDS_PER_DAY
    }

    #[inline]
    pub fn from_seconds_since_j2000(et_seconds: f64) -> Self {
        Self(constants::J2000_JD + et_seconds / constants::SECONDS_PER_DAY)
    }
}

/// Delta T = TT - UT1 in seconds.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Default, Serialize, Deserialize)]
pub struct DeltaTSeconds(pub f64);

impl DeltaTSeconds {
    #[inline]
    pub fn to_days(self) -> f64 {
        self.0 / constants::SECONDS_PER_DAY
    }
}

/// 3D Cartesian vector (in km or AU depending on context).
#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
pub struct Vec3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

impl Vec3 {
    #[inline]
    pub const fn new(x: f64, y: f64, z: f64) -> Self {
        Self { x, y, z }
    }

    #[inline]
    pub fn norm(self) -> f64 {
        (self.x * self.x + self.y * self.y + self.z * self.z).sqrt()
    }

    #[inline]
    #[allow(clippy::should_implement_trait)]
    pub fn add(self, other: Self) -> Self {
        Self::new(self.x + other.x, self.y + other.y, self.z + other.z)
    }

    #[inline]
    #[allow(clippy::should_implement_trait)]
    pub fn sub(self, other: Self) -> Self {
        Self::new(self.x - other.x, self.y - other.y, self.z - other.z)
    }

    #[inline]
    pub fn scale(self, s: f64) -> Self {
        Self::new(self.x * s, self.y * s, self.z * s)
    }

    #[inline]
    pub fn dot(self, other: Self) -> f64 {
        self.x * other.x + self.y * other.y + self.z * other.z
    }

    /// Convert Cartesian `(x, y, z)` to spherical `(lon_rad, lat_rad, r)`.
    pub fn to_spherical(self) -> (Radians, Radians, f64) {
        let r = self.norm();
        if r == 0.0 {
            return (Radians(0.0), Radians(0.0), 0.0);
        }
        let lon = self.y.atan2(self.x).rem_euclid(2.0 * PI);
        let lat = (self.z / r).clamp(-1.0, 1.0).asin();
        (Radians(lon), Radians(lat), r)
    }

    /// Construct Cartesian `(x, y, z)` from spherical `(lon, lat, r)`.
    pub fn from_spherical(lon: Radians, lat: Radians, r: f64) -> Self {
        let (slon, clon) = lon.sin_cos();
        let (slat, clat) = lat.sin_cos();
        Self::new(r * clat * clon, r * clat * slon, r * slat)
    }
}

/// How an east–west city diameter shifts longitudinal coordinates for prayer times.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum CityShiftMode {
    /// Modern intuitive default: observer coordinate is city center; morning events
    /// (Fajr/Shurooq) shift east by `+D/2` and afternoon/evening events shift west by `-D/2`.
    #[default]
    CenterSymmetric,
    /// Legacy *Accurate Times* convention: observer coordinate is the western edge of the city;
    /// Fajr/Shurooq shift east by `+D`, while Dhuhr/Asr/Maghrib/Isha stay at the western edge.
    WestEdgeLegacy,
}

/// Atmospheric conditions for Hohenkerk & Sinclair / Bennett refraction.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct AtmosphereParams {
    /// Barometric pressure in millibars / hPa (default: 1010.0).
    pub pressure_mbar: f64,
    /// Ambient temperature in degrees Celsius (default: 10.0).
    pub temperature_c: f64,
    /// Relative humidity in percent `[0.0, 100.0]` (default: 60.0).
    pub humidity_pct: f64,
    /// Tropospheric temperature lapse rate in K/m (default: 0.0065).
    pub lapse_rate_k_per_m: f64,
    /// Effective observing wavelength in micrometers (default: 0.574 um optical).
    pub wavelength_um: f64,
}

impl Default for AtmosphereParams {
    fn default() -> Self {
        Self {
            pressure_mbar: 1010.0,
            temperature_c: 10.0,
            humidity_pct: 60.0,
            lapse_rate_k_per_m: 0.0065,
            wavelength_um: 0.574,
        }
    }
}

impl AtmosphereParams {
    pub fn validate(&self) -> Result<()> {
        if !(0.0..=2000.0).contains(&self.pressure_mbar) {
            return Err(ZijError::InvalidAtmosphere(format!(
                "pressure {} mbar out of range [0, 2000]",
                self.pressure_mbar
            )));
        }
        if !(-100.0..=100.0).contains(&self.temperature_c) {
            return Err(ZijError::InvalidAtmosphere(format!(
                "temperature {} C out of range [-100, 100]",
                self.temperature_c
            )));
        }
        if !(0.0..=100.0).contains(&self.humidity_pct) {
            return Err(ZijError::InvalidAtmosphere(format!(
                "humidity {}% out of range [0, 100]",
                self.humidity_pct
            )));
        }
        if self.wavelength_um <= 0.0 {
            return Err(ZijError::InvalidAtmosphere(format!(
                "wavelength {} um must be positive",
                self.wavelength_um
            )));
        }
        Ok(())
    }
}

/// Geographic location of an observer on Earth (WGS84).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ObserverLocation {
    /// Geodetic latitude in degrees (`[-90, +90]`, North positive).
    pub latitude: Degrees,
    /// Geodetic longitude in degrees (`[-180, +180]`, East positive).
    pub longitude: Degrees,
    /// Elevation above mean sea level in meters.
    pub elevation: Meters,
    /// Standard timezone offset from UTC in hours (e.g., `+2.0`, `+4.5`).
    pub utc_offset_hours: f64,
    /// Optional east–west city diameter in kilometers (default: `0.0`).
    pub city_diameter_km: f64,
    /// City diameter shift convention.
    pub city_shift_mode: CityShiftMode,
    /// Local atmospheric conditions for refraction.
    pub atmosphere: AtmosphereParams,
}

impl ObserverLocation {
    pub fn new(latitude_deg: f64, longitude_deg: f64, elevation_m: f64, utc_offset_hours: f64) -> Result<Self> {
        let loc = Self {
            latitude: Degrees(latitude_deg),
            longitude: Degrees(longitude_deg),
            elevation: Meters(elevation_m),
            utc_offset_hours,
            city_diameter_km: 0.0,
            city_shift_mode: CityShiftMode::default(),
            atmosphere: AtmosphereParams::default(),
        };
        loc.validate()?;
        Ok(loc)
    }

    pub fn validate(&self) -> Result<()> {
        if !(-90.0..=90.0).contains(&self.latitude.0) {
            return Err(ZijError::InvalidCoordinate(format!(
                "latitude {} out of [-90, 90]",
                self.latitude.0
            )));
        }
        if !(-180.0..=180.0).contains(&self.longitude.0) {
            return Err(ZijError::InvalidCoordinate(format!(
                "longitude {} out of [-180, 180]",
                self.longitude.0
            )));
        }
        if self.city_diameter_km < 0.0 {
            return Err(ZijError::InvalidCoordinate(format!(
                "city diameter {} km must be >= 0",
                self.city_diameter_km
            )));
        }
        self.atmosphere.validate()
    }
}
