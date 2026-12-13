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

/// Evaluates the **SAAO (Caldwell & Laney)** criterion given `arcv_deg` and `daz_deg`.
pub fn evaluate_saao(arcv_deg: f64, daz_deg: f64) -> CriterionVerdict {
    let daz = daz_deg.abs();
    let naked_thresh = 10.3 - 0.0157 * daz * daz;
    let optical_thresh = 5.11 - 0.0145 * daz * daz;
    let category = if arcv_deg >= naked_thresh {
        VisibilityCategory::EasilyNakedEye
    } else if arcv_deg >= optical_thresh {
        VisibilityCategory::OpticalAidOnly
    } else {
        VisibilityCategory::NotVisible
    };
    CriterionVerdict {
        criterion: VisibilityCriterion::Saao,
        category,
        metric: arcv_deg - naked_thresh,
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
