//! High-latitude fallback methods when astronomical twilight (Fajr/Isha) does not occur.

use serde::{Deserialize, Serialize};

/// High-latitude fallback method when Fajr or Isha disappears (`AlwaysBright` / `AlwaysDark`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum HighLatitudeMethod {
    /// No fallback; keep `EventStatus::AlwaysBright` / `AlwaysDark`.
    None,
    /// 2009 Muslim World League / Accurate Times nearest-latitude method (default reference: `48°`).
    NearestLatitudeMwl2009 { reference_lat_deg: f64 },
    /// Split the night between Maghrib and next Shurooq at its midpoint.
    MiddleOfNight,
    /// Fajr = 1/7 of night before Shurooq; Isha = 1/7 of night after Maghrib.
    OneSeventhOfNight,
    /// Angle-based portion of the night (`angle / 60 * night_duration`).
    AngleBased,
}

/// Computes fallback `(fajr_local_h, isha_local_h)` from `(shurooq_h, maghrib_h)` for non-reference-lat methods.
pub fn resolve_night_fraction_fallback(
    method: HighLatitudeMethod,
    shurooq_h: f64,
    maghrib_h: f64,
    fajr_angle_deg: f64,
    isha_angle_deg: f64,
) -> Option<(f64, f64)> {
    // Night duration from Maghrib to next Shurooq
    let night_h = (shurooq_h + 24.0 - maghrib_h).rem_euclid(24.0);
    if night_h <= 0.0 || night_h >= 24.0 {
        return None;
    }
    match method {
        HighLatitudeMethod::MiddleOfNight => {
            let half = 0.5 * night_h;
            Some(((shurooq_h - half).rem_euclid(24.0), (maghrib_h + half).rem_euclid(24.0)))
        }
        HighLatitudeMethod::OneSeventhOfNight => {
            let seventh = night_h / 7.0;
            Some(((shurooq_h - seventh).rem_euclid(24.0), (maghrib_h + seventh).rem_euclid(24.0)))
        }
        HighLatitudeMethod::AngleBased => {
            let f_port = (fajr_angle_deg / 60.0) * night_h;
            let i_port = (isha_angle_deg / 60.0) * night_h;
            Some(((shurooq_h - f_port).rem_euclid(24.0), (maghrib_h + i_port).rem_euclid(24.0)))
        }
        HighLatitudeMethod::None | HighLatitudeMethod::NearestLatitudeMwl2009 { .. } => None,
    }
}
