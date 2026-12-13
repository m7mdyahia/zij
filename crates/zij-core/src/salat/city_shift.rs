//! East–west city diameter longitudinal shift (`CenterSymmetric` default + `WestEdgeLegacy` parity).

use crate::units::{constants::WGS84_A_METERS, CityShiftMode, Degrees, ObserverLocation};

/// Returns the shifted `ObserverLocation` for morning (`Fajr`, `Shurooq`) vs. afternoon/evening
/// (`Dhuhr`, `Asr`, `Maghrib`, `Isha`) prayer calculations.
pub fn shifted_observer(observer: &ObserverLocation, is_morning_event: bool) -> (ObserverLocation, f64) {
    if observer.city_diameter_km <= 0.0 {
        return (observer.clone(), 0.0);
    }
    let cos_lat = observer.latitude.to_radians().0.cos().max(1e-4);
    let km_per_deg_lon = (std::f64::consts::PI / 180.0) * (WGS84_A_METERS / 1000.0) * cos_lat;
    let full_delta_deg = observer.city_diameter_km / km_per_deg_lon;

    let delta_lon_deg = match observer.city_shift_mode {
        CityShiftMode::CenterSymmetric => {
            if is_morning_event {
                0.5 * full_delta_deg
            } else {
                -0.5 * full_delta_deg
            }
        }
        CityShiftMode::WestEdgeLegacy => {
            if is_morning_event {
                full_delta_deg
            } else {
                0.0
            }
        }
    };

    let mut shifted = observer.clone();
    shifted.longitude = Degrees((observer.longitude.0 + delta_lon_deg).clamp(-180.0, 180.0));
    (shifted, delta_lon_deg)
}
