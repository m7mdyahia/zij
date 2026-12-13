//! Regional Islamic prayer time calculation conventions, Asr madhab, and manual offsets.

use crate::salat::high_lat::HighLatitudeMethod;
use serde::{Deserialize, Serialize};

/// Standard regional twilight conventions for Fajr and Isha.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum SalatConvention {
    /// Muslim World League (Fajr 18°, Isha 17°).
    Mwl,
    /// Islamic Society of North America (Fajr 15°, Isha 15°).
    Isna,
    /// Umm al-Qura University, Makkah (Fajr 18.5°, Isha 90 min after Maghrib).
    UmmAlQura,
    /// Egyptian General Authority of Survey (Fajr 19.5°, Isha 17.5°).
    Egyptian,
    /// University of Islamic Sciences, Karachi (Fajr 18°, Isha 18°).
    Karachi,
    /// Diyanet İşleri Başkanlığı, Turkey (Fajr 18°, Isha 17°).
    Diyanet,
    /// Institute of Geophysics, University of Tehran (Fajr 17.7°, Isha 14°).
    Tehran,
    /// Moonsighting Committee Worldwide (Fajr 18°, Isha 18°).
    Moonsighting,
    /// Accurate Times 5.7 default (Fajr 18°, Isha 18°).
    AccurateTimesDefault,
    /// Custom angles (with optional fixed-minutes Isha after Maghrib).
    Custom {
        fajr_angle_deg: f64,
        isha_angle_deg: f64,
        isha_minutes_after_maghrib: Option<f64>,
    },
}

impl SalatConvention {
    /// Returns `(fajr_angle_deg, isha_angle_deg, isha_fixed_minutes_after_maghrib)`.
    pub fn parameters(self) -> (f64, f64, Option<f64>) {
        match self {
            SalatConvention::Mwl => (18.0, 17.0, None),
            SalatConvention::Isna => (15.0, 15.0, None),
            SalatConvention::UmmAlQura => (18.5, 0.0, Some(90.0)),
            SalatConvention::Egyptian => (19.5, 17.5, None),
            SalatConvention::Karachi => (18.0, 18.0, None),
            SalatConvention::Diyanet => (18.0, 17.0, None),
            SalatConvention::Tehran => (17.7, 14.0, None),
            SalatConvention::Moonsighting => (18.0, 18.0, None),
            SalatConvention::AccurateTimesDefault => (18.0, 18.0, None),
            SalatConvention::Custom {
                fajr_angle_deg,
                isha_angle_deg,
                isha_minutes_after_maghrib,
            } => (fajr_angle_deg, isha_angle_deg, isha_minutes_after_maghrib),
        }
    }

    /// Returns an explicit solar depression angle (degrees below horizon) for Maghrib if the
    /// convention uses one (e.g. `4.5°` for Institute of Geophysics, Tehran), or `None` for sunset.
    pub fn maghrib_angle_deg(self) -> Option<f64> {
        match self {
            SalatConvention::Tehran => Some(4.5),
            _ => None,
        }
    }
}

/// Juristic shadow-factor convention for Asr prayer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum AsrMadhab {
    /// Standard (Shafi'i, Maliki, Hanbali): shadow length = 1x object height + noon shadow.
    #[default]
    Standard,
    /// Hanafi: shadow length = 2x object height + noon shadow.
    Hanafi,
}

impl AsrMadhab {
    pub fn shadow_factor(self) -> f64 {
        match self {
            AsrMadhab::Standard => 1.0,
            AsrMadhab::Hanafi => 2.0,
        }
    }
}

/// Optional manual precaution offsets (in minutes) applied after astronomical calculation.
#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
pub struct PrayerOffsets {
    pub fajr_min: f64,
    pub shurooq_min: f64,
    pub dhuhr_min: f64,
    pub asr_min: f64,
    pub maghrib_min: f64,
    pub isha_min: f64,
}

/// Complete configuration for prayer time calculation.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct SalatConfig {
    pub convention: SalatConvention,
    pub asr_madhab: AsrMadhab,
    pub high_latitude: HighLatitudeMethod,
    pub offsets: PrayerOffsets,
    /// Whether observer elevation affects sunrise/sunset (Shurooq/Maghrib).
    pub elevation_affects_rise_set: bool,
    /// Whether observer elevation affects twilight (Fajr/Isha).
    pub elevation_affects_twilight: bool,
    /// Use legacy Accurate Times dip (`0.02916666 * sqrt(H)`) for Tier 1 parity.
    pub legacy_dip_formula: bool,
}

impl Default for SalatConfig {
    fn default() -> Self {
        Self {
            convention: SalatConvention::AccurateTimesDefault,
            asr_madhab: AsrMadhab::Standard,
            high_latitude: HighLatitudeMethod::NearestLatitudeMwl2009 {
                reference_lat_deg: 48.0,
            },
            offsets: PrayerOffsets::default(),
            elevation_affects_rise_set: false,
            elevation_affects_twilight: false,
            legacy_dip_formula: false,
        }
    }
}
