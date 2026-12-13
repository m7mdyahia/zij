//! Crescent (*Hilal*) visibility criteria: Odeh (2004), Yallop (1997), SAAO, MABIMS, and Umm al-Qura.

use serde::{Deserialize, Serialize};

/// Supported crescent visibility criteria.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum VisibilityCriterion {
    /// Odeh (2004), *New Criterion for Lunar Crescent Visibility*, Exp. Astron. 18, 39–64.
    Odeh,
    /// Yallop (1997), HMNAO Technical Note No. 69.
    Yallop,
    /// South African Astronomical Observatory (Caldwell & Laney).
    Saao,
    /// MABIMS (2021 Neo-MABIMS): Moon altitude >= 3° and elongation >= 6.4°.
    Mabims,
    /// Umm al-Qura calendar rule: Geocentric conjunction before sunset and moonset after sunset.
    UmmAlQura,
}

/// Standardized crescent visibility classification across criteria.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum VisibilityCategory {
    /// Moon sets before Sun (waxing) or rises after Sun (waning), or conjunction occurs after event.
    Impossible,
    /// Conjunction preceded event and lag > 0, but crescent is too faint even for optical aid.
    NotVisible,
    /// Visible with optical aid (telescope / binoculars) only.
    OpticalAidOnly,
    /// Visible with optical aid; may be seen by naked eye under good conditions.
    OpticalOrNakedEye,
    /// Visible by naked eye under perfect atmospheric conditions (Yallop zone B).
    NakedEyePerfect,
    /// Easily visible by naked eye.
    EasilyNakedEye,
    /// High-latitude site with no moonset/moonrise on the visibility date.
    Unknown,
}

/// Evaluation result for a single criterion.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct CriterionVerdict {
    pub criterion: VisibilityCriterion,
    pub category: VisibilityCategory,
    /// Primary continuous index (`V` for Odeh, `q` for Yallop, `arcv - threshold` for SAAO/MABIMS).
    pub metric: f64,
}

/// Evaluates the **Odeh (2004)** criterion given topocentric Best-Time `arcv_deg` and `width_arcmin`.
pub fn evaluate_odeh(arcv_deg: f64, width_arcmin: f64) -> CriterionVerdict {
    let w = width_arcmin;
    let arcv_min = -0.1018 * w.powi(3) + 0.7319 * w.powi(2) - 6.3226 * w + 7.1651;
    let v = arcv_deg - arcv_min;
    let category = if v >= 5.65 {
        VisibilityCategory::EasilyNakedEye
    } else if v >= 2.0 {
        VisibilityCategory::OpticalOrNakedEye
    } else if v >= -0.97 {
        VisibilityCategory::OpticalAidOnly
    } else {
        VisibilityCategory::NotVisible
    };
    CriterionVerdict {
        criterion: VisibilityCriterion::Odeh,
        category,
        metric: v,
    }
}

/// Evaluates the **Yallop (1997)** criterion (HMNAO Technical Note 69) given
/// **geocentric** Best-Time `arcv_deg` and **topocentric** crescent width `width_arcmin`.
pub fn evaluate_yallop(geocentric_arcv_deg: f64, topocentric_width_arcmin: f64) -> CriterionVerdict {
    let w = topocentric_width_arcmin;
    let arcv_ref = 11.8371 - 6.3226 * w + 0.7319 * w.powi(2) - 0.1018 * w.powi(3);
    let q = (geocentric_arcv_deg - arcv_ref) / 10.0;
    let category = if q > 0.216 {
        VisibilityCategory::EasilyNakedEye
    } else if q > -0.014 {
        VisibilityCategory::NakedEyePerfect
    } else if q > -0.160 {
        VisibilityCategory::OpticalOrNakedEye
    } else if q > -0.232 {
        VisibilityCategory::OpticalAidOnly
    } else {
        VisibilityCategory::NotVisible
    };
    CriterionVerdict {
        criterion: VisibilityCriterion::Yallop,
        category,
        metric: q,
    }
}

/// Caldwell & Laney (2001, SAAO) Table 1 naked-eye lower-limb apparent Moon altitude
/// threshold `DALT` (degrees) at sunset/sunrise for `DAZ = 0.0°..=21.0°` in `0.5°` steps.
///
/// Source: Caldwell & Laney (2001), *First Visibility of the Lunar Crescent*,
/// pages 3 and 7–8 (Table 1). Optical-aid threshold is `DALT_naked - 1.90°`.
#[rustfmt::skip]
pub const SAAO_NAKED_DALT_TABLE: [f64; 43] = [
    8.19, 8.18, 8.16, 8.14, 8.10, 8.06, 8.02, 7.96, 7.91, 7.84, 7.77, // 0.0 .. 5.0
    7.70, 7.62, 7.53, 7.44, 7.35, 7.26, 7.16, 7.05, 6.95, 6.84,       // 5.5 .. 10.0
    6.73, 6.61, 6.50, 6.38, 6.26, 6.15, 6.03, 5.91, 5.79, 5.67,       // 10.5 .. 15.0
    5.55, 5.43, 5.31, 5.19, 5.08, 4.96, 4.85, 4.74, 4.64, 4.53,       // 15.5 .. 20.0
    4.43, 4.33,                                                       // 20.5 .. 21.0
];

/// Returns `(naked_dalt_deg, optical_dalt_deg)` thresholds for the **SAAO (Caldwell & Laney 2001)**
/// criterion given relative azimuth `|Az_moon - Az_sun|` at sunset/sunrise (`daz_deg`).
pub fn saao_dalt_thresholds(daz_deg: f64) -> (f64, f64) {
    let daz = daz_deg.abs();
    let naked = if daz <= 21.0 {
        let scaled = daz * 2.0; // 0.5° increments
        let idx = (scaled.floor() as usize).min(SAAO_NAKED_DALT_TABLE.len() - 2);
        let frac = scaled - (idx as f64);
        SAAO_NAKED_DALT_TABLE[idx] * (1.0 - frac) + SAAO_NAKED_DALT_TABLE[idx + 1] * frac
    } else {
        // Gentle tail continuation beyond Table 1's 21° bound (~-0.20° per degree of DAZ)
        (4.33 - 0.20 * (daz - 21.0)).max(2.0)
    };
    let optical = naked - 1.90;
    (naked, optical)
}

/// Evaluates the **SAAO (Caldwell & Laney 2001)** criterion given `sunset_dalt_deg` (apparent
/// refracted lower-limb Moon altitude at sunset/sunrise) and `sunset_daz_deg` (`|Az_m - Az_s|` at sunset/sunrise).
pub fn evaluate_saao(sunset_dalt_deg: f64, sunset_daz_deg: f64) -> CriterionVerdict {
    let (naked_thresh, optical_thresh) = saao_dalt_thresholds(sunset_daz_deg);
    let category = if sunset_dalt_deg >= naked_thresh {
        VisibilityCategory::EasilyNakedEye
    } else if sunset_dalt_deg >= optical_thresh {
        VisibilityCategory::OpticalAidOnly
    } else {
        VisibilityCategory::NotVisible
    };
    CriterionVerdict {
        criterion: VisibilityCriterion::Saao,
        category,
        metric: sunset_dalt_deg - naked_thresh,
    }
}

/// Evaluates the **Neo-MABIMS (2021)** criterion (`alt_moon >= 3° && elongation >= 6.4°` at sunset).
pub fn evaluate_mabims(moon_alt_sunset_deg: f64, elongation_deg: f64) -> CriterionVerdict {
    let pass = moon_alt_sunset_deg >= 3.0 && elongation_deg >= 6.4;
    CriterionVerdict {
        criterion: VisibilityCriterion::Mabims,
        category: if pass {
            VisibilityCategory::EasilyNakedEye
        } else {
            VisibilityCategory::NotVisible
        },
        metric: (moon_alt_sunset_deg - 3.0).min(elongation_deg - 6.4),
    }
}

/// Evaluates the **Umm al-Qura** calendar rule (geocentric conjunction before sunset & lag > 0).
pub fn evaluate_umm_al_qura(moon_age_hours: f64, lag_minutes: f64) -> CriterionVerdict {
    let pass = moon_age_hours > 0.0 && lag_minutes > 0.0;
    CriterionVerdict {
        criterion: VisibilityCriterion::UmmAlQura,
        category: if pass {
            VisibilityCategory::EasilyNakedEye
        } else {
            VisibilityCategory::Impossible
        },
        metric: lag_minutes,
    }
}
