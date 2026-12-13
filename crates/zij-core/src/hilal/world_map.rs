//! Global Crescent Visibility World Map generator (equirectangular grid, `rayon`-accelerated
//! when the `parallel` feature is enabled, sequential fallback for WASM).

use crate::ephemeris::EphemerisProvider;
use crate::hilal::criteria::{VisibilityCategory, VisibilityCriterion};
use crate::hilal::{compute_crescent_visibility, CrescentKind};
use crate::refraction::RefractionModel;
use crate::time::{CalendarDate, DeltaTProvider};
use crate::units::ObserverLocation;
use serde::{Deserialize, Serialize};

#[cfg(feature = "parallel")]
use rayon::prelude::*;

/// Single grid cell of a global crescent visibility world map.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct MapCell {
    pub latitude_deg: f64,
    pub longitude_deg: f64,
    pub category: VisibilityCategory,
    /// Continuous criterion metric (`V` for Odeh, `q` for Yallop, etc.) for smooth heatmap rendering.
    pub metric: f64,
}

/// Equirectangular global visibility grid (`lat` from `+60°` down to `-60°`, `lon` from `-180°` to `+180°`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CrescentWorldMap {
    pub width: usize,
    pub height: usize,
    pub criterion: VisibilityCriterion,
    pub kind: CrescentKind,
    pub cells: Vec<MapCell>,
}

/// Computes an equirectangular crescent visibility world map over `lat ∈ [-60°, +60°]`, `lon ∈ [-180°, +180°]`.
#[allow(clippy::too_many_arguments)]
pub fn compute_crescent_world_map(
    date: CalendarDate,
    kind: CrescentKind,
    criterion: VisibilityCriterion,
    width: usize,
    height: usize,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> CrescentWorldMap {
    let eval_row = |y: usize| -> Vec<MapCell> {
        let lat = 60.0 - (y as f64) * 120.0 / (height.max(1) as f64);
        let mut row = Vec::with_capacity(width);
        for x in 0..width {
            let lon = -180.0 + (x as f64) * 360.0 / (width.max(1) as f64);
            let tz = (lon / 15.0).round();
            let obs = ObserverLocation::new(lat, lon, 0.0, tz).unwrap();
            let cell = match compute_crescent_visibility(date, kind, &obs, ephemeris, delta_t, refraction) {
                Ok(res) => {
                    let v = match criterion {
                        VisibilityCriterion::Odeh => res.value.odeh,
                        VisibilityCriterion::Yallop => res.value.yallop,
                        VisibilityCriterion::Saao => res.value.saao,
                        VisibilityCriterion::Mabims => res.value.mabims,
                        VisibilityCriterion::UmmAlQura => res.value.umm_al_qura,
                    };
                    MapCell {
                        latitude_deg: lat,
                        longitude_deg: lon,
                        category: v.category,
                        metric: v.metric,
                    }
                }
                Err(_) => MapCell {
                    latitude_deg: lat,
                    longitude_deg: lon,
                    category: VisibilityCategory::Unknown,
                    metric: f64::NAN,
                },
            };
            row.push(cell);
        }
        row
    };

    #[cfg(feature = "parallel")]
    let cells: Vec<MapCell> = (0..height).into_par_iter().flat_map(eval_row).collect();

    #[cfg(not(feature = "parallel"))]
    let cells: Vec<MapCell> = (0..height).flat_map(eval_row).collect();

    CrescentWorldMap {
        width,
        height,
        criterion,
        kind,
        cells,
    }
}
