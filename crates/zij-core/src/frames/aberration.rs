//! Relativistic annual aberration (`iauAb`), light-time correction, and solar gravitational
//! light deflection (`iauLdsun`).

use crate::units::{
    constants::{AU_KM, LIGHT_TIME_PER_AU_DAYS},
    Vec3,
};

/// Speed of light in km/s (exact SI definition).
pub const C_KM_PER_S: f64 = 299_792.458;

/// Schwarzschild radius of the Sun divided by c^2, in AU (`2 * G * M_sun / c^2` in AU, IAU SOFA `SRS`).
const SRS_AU: f64 = 1.97412574336e-8;

/// Light travel time in days for a body at distance `distance_km`.
#[inline]
pub fn light_time_days(distance_km: f64) -> f64 {
    (distance_km / AU_KM) * LIGHT_TIME_PER_AU_DAYS
}

/// Applies relativistic annual stellar/planetary aberration (`iauAb`).
///
/// - `p_nat`: unit direction vector from observer to target (ICRS)
/// - `v_obs_km_s`: barycentric velocity of observer in km/s (e.g., from `SpkEphemeris::earth_barycentric`)
/// - `s_au`: distance from Sun to observer in AU (typically ~1.0)
pub fn apply_annual_aberration(p_nat: Vec3, v_obs_km_s: Vec3, s_au: f64) -> Vec3 {
    let p_norm = p_nat.norm();
    if p_norm == 0.0 {
        return p_nat;
    }
    let p = p_nat.scale(1.0 / p_norm);
    let v = v_obs_km_s.scale(1.0 / C_KM_PER_S);
    let v2 = v.dot(v);
    let bm1 = (1.0 - v2).max(0.0).sqrt();
    let pdv = p.dot(v);
    let w1 = 1.0 + pdv / (1.0 + bm1);
    // Gravitational potential factor (2*G*M_sun/(c^2 * s)) in IAU SOFA iauAb
    let w2 = if s_au > 0.0 { SRS_AU / s_au } else { 0.0 };

    let out = Vec3::new(
        p.x * bm1 + w1 * v.x + w2 * (v.x - pdv * p.x),
        p.y * bm1 + w1 * v.y + w2 * (v.y - pdv * p.y),
        p.z * bm1 + w1 * v.z + w2 * (v.z - pdv * p.z),
    );
    let r = out.norm();
    if r == 0.0 {
        p_nat
    } else {
        out.scale(p_norm / r)
    }
}

/// Applies general-relativistic solar gravitational light deflection (`iauLdsun`).
///
/// - `p`: unit vector from observer toward target
/// - `e`: heliocentric position vector of observer in AU (Sun -> Earth)
/// - `em`: distance `|e|` in AU
pub fn apply_solar_light_deflection(p: Vec3, e: Vec3, em: f64) -> Vec3 {
    let p_norm = p.norm();
    if p_norm == 0.0 || em <= 0.0 {
        return p;
    }
    let q = p.scale(1.0 / p_norm);
    let e_hat = e.scale(1.0 / em);
    let qde = q.dot(e_hat);
    // Guard against division by zero when looking directly at the Sun
    let denom = (1.0 + qde).max(1e-6);
    let fac = SRS_AU / (em * denom);
    let deflected = Vec3::new(
        q.x + fac * (e_hat.x - qde * q.x),
        q.y + fac * (e_hat.y - qde * q.y),
        q.z + fac * (e_hat.z - qde * q.z),
    );
    let n = deflected.norm();
    deflected.scale(p_norm / n)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aberration_magnitude_near_20_5_arcsec() {
        // Earth orbital velocity ~29.78 km/s perpendicular to line of sight -> ~20.49" shift
        let p = Vec3::new(0.0, 0.0, 1.0);
        let v = Vec3::new(29.7847, 0.0, 0.0);
        let p_app = apply_annual_aberration(p, v, 1.0);
        let shift_arcsec = p.dot(p_app).clamp(-1.0, 1.0).acos().to_degrees() * 3600.0;
        assert!(
            (shift_arcsec - 20.4955).abs() < 0.02,
            "Expected ~20.495\", got {shift_arcsec:.4}\""
        );
    }

    #[test]
    fn solar_light_deflection_at_limb_is_1_75_arcsec() {
        // Grazing ray at solar limb (R_sun ~ 0.00465047 AU) -> ~1.75" deflection
        let e = Vec3::new(1.0, 0.0, 0.0); // Earth at +1 AU
        // Looking nearly toward Sun (-X) with limb offset in +Y
        let limb_rad = 0.00465047_f64;
        let p = Vec3::new(-limb_rad.cos(), limb_rad.sin(), 0.0);
        let p_def = apply_solar_light_deflection(p, e, 1.0);
        let defl_arcsec = p.dot(p_def).clamp(-1.0, 1.0).acos().to_degrees() * 3600.0;
        assert!(
            (defl_arcsec - 1.75).abs() < 0.02,
            "Expected ~1.75\" limb deflection, got {defl_arcsec:.4}\""
        );
    }
}
