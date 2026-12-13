//! IAU 2006 (P03) Precession, Earth Rotation Angle (ERA 2000), GMST/GAST, and J2000 <-> JNow transforms.

use crate::frames::{nutation::nutation_iau2000b, EquatorialCoords, Mat3};
use crate::units::{constants::ARCSEC_PER_RAD, JulianDay, Radians};
use std::f64::consts::PI;

const AS2R: f64 = 1.0 / ARCSEC_PER_RAD;

/// Mean obliquity of the ecliptic, IAU 2006 precession model (`iauObl06`).
///
/// Reference: Hilton et al. (2006), Celest. Mech. Dyn. Astron. 94, 351–367.
pub fn mean_obliquity_iau2006(jde: JulianDay) -> Radians {
    let t = jde.centuries_since_j2000();
    let eps_arcsec = 84381.406
        + (-46.836769
            + (-0.0001831
                + (0.00200340 + (-0.000000576 + (-0.0000000434) * t) * t) * t)
                * t)
            * t;
    Radians(eps_arcsec * AS2R)
}

/// Mean obliquity of the ecliptic, Laskar's 10th-order polynomial (Meeus eq. 22.3, used in `Accurate Times`).
pub fn mean_obliquity_laskar(jde: JulianDay) -> Radians {
    let u = jde.centuries_since_j2000() / 100.0;
    let eps_arcsec = 84381.448
        + u * (-4680.93
            + u * (-1.55
                + u * (1999.25
                    + u * (-51.38
                        + u * (-249.67
                            + u * (-39.05
                                + u * (7.12 + u * (27.87 + u * (5.79 + u * 2.45)))))))));
    Radians(eps_arcsec * AS2R)
}

/// Fukushima-Williams precession angles `(gamb, phib, psib, epsa)` in radians for IAU 2006 (`iauPfw06`).
pub fn fukushima_williams_iau2006(jde: JulianDay) -> (f64, f64, f64, f64) {
    let t = jde.centuries_since_j2000();

    let gamb = (-0.052928
        + (10.556378
            + (0.4932044
                + (-0.00031238 + (-0.000002788 + 0.0000000260 * t) * t) * t)
                * t)
            * t)
        * AS2R;

    let phib = (84381.412819
        + (-46.811016
            + (0.0511268
                + (0.00053289 + (-0.000000440 - 0.0000000176 * t) * t) * t)
                * t)
            * t)
        * AS2R;

    let psib = (-0.041775
        + (5038.481484
            + (1.5584175
                + (-0.00018522 + (-0.000026452 - 0.0000000148 * t) * t) * t)
                * t)
            * t)
        * AS2R;

    let epsa = mean_obliquity_iau2006(jde).0;
    (gamb, phib, psib, epsa)
}

/// Builds a rotation matrix from Fukushima-Williams angles (`iauFw2m`):
/// `R = R_x(-eps) * R_z(-psi) * R_x(phi) * R_z(gam)`.
pub fn fw2m(gamb: f64, phib: f64, psi: f64, eps: f64) -> Mat3 {
    Mat3::rot_x(-eps)
        .mul_mat(&Mat3::rot_z(-psi))
        .mul_mat(&Mat3::rot_x(phib))
        .mul_mat(&Mat3::rot_z(gamb))
}

/// Combined Frame Bias + IAU 2006 Precession + IAU 2000B Nutation matrix (`GCRS -> True of Date`).
///
/// Equivalent to IAU SOFA `iauPnm06a` using the compact IAU 2000B nutation series (~1 mas accuracy).
pub fn pnm_iau2006_2000b(jde: JulianDay) -> Mat3 {
    let (gamb, phib, psib, epsa) = fukushima_williams_iau2006(jde);
    let nut = nutation_iau2000b(jde);
    fw2m(gamb, phib, psib + nut.dpsi.0, epsa + nut.deps.0)
}

/// Earth Rotation Angle (IAU 2000 model, `iauEra00`) in radians `[0, 2*pi)`.
pub fn era_iau2000(jd_ut1: JulianDay) -> Radians {
    let d = jd_ut1.0 - 2_451_545.0;
    let f = jd_ut1.0.rem_euclid(1.0);
    // Split computation preserves precision for large JD values (identical to SOFA iauEra00)
    let turns = (f + 0.7790572732640 + 0.00273781191135448 * d).rem_euclid(1.0);
    Radians(turns * 2.0 * PI)
}

/// Greenwich Mean Sidereal Time (IAU 2006 model, `iauGmst06`) in radians `[0, 2*pi)`.
pub fn gmst_iau2006(jd_ut1: JulianDay, jde_tt: JulianDay) -> Radians {
    let t = jde_tt.centuries_since_j2000();
    let era = era_iau2000(jd_ut1).0;
    let poly_arcsec = 0.014506
        + (4612.156534
            + (1.3915817 + (-0.00000044 + (-0.000029956 + (-0.0000000368) * t) * t) * t) * t)
            * t;
    Radians((era + poly_arcsec * AS2R).rem_euclid(2.0 * PI))
}

/// Greenwich Apparent Sidereal Time (IAU 2006/2000B) in radians `[0, 2*pi)`.
///
/// `GAST = GMST + dpsi * cos(eps_true)` (equation of the equinoxes).
pub fn gast_iau2006(jd_ut1: JulianDay, jde_tt: JulianDay) -> Radians {
    let gmst = gmst_iau2006(jd_ut1, jde_tt).0;
    let epsa = mean_obliquity_iau2006(jde_tt).0;
    let nut = nutation_iau2000b(jde_tt);
    let eq_equinoxes = nut.dpsi.0 * (epsa + nut.deps.0).cos();
    Radians((gmst + eq_equinoxes).rem_euclid(2.0 * PI))
}

/// Transforms True-of-Date (`JNow`) equatorial coordinates back to `GCRS/J2000.0` using
/// the exact transpose of the IAU 2006/2000B precession-nutation-bias matrix (`iauPnm06a`).
pub fn true_of_date_to_j2000_iau2006(
    eq_jnow: EquatorialCoords,
    jde: JulianDay,
) -> EquatorialCoords {
    let pnm_t = pnm_iau2006_2000b(jde).transpose();
    let v_jnow = eq_jnow.to_cartesian();
    EquatorialCoords::from_cartesian(pnm_t.mul_vec(v_jnow))
}

/// Transforms `GCRS/J2000.0` equatorial coordinates to True-of-Date (`JNow`) using
/// the IAU 2006/2000B precession-nutation-bias matrix (`iauPnm06a`).
pub fn j2000_to_true_of_date_iau2006(
    eq_j2000: EquatorialCoords,
    jde: JulianDay,
) -> EquatorialCoords {
    let pnm = pnm_iau2006_2000b(jde);
    EquatorialCoords::from_cartesian(pnm.mul_vec(eq_j2000.to_cartesian()))
}

/// Rigorous IAU 1976 equatorial precession from J2000.0 to epoch `jde` (Meeus Ch. 21).
pub fn j2000_to_jnow_equatorial(eq_j2000: EquatorialCoords, jde: JulianDay) -> EquatorialCoords {
    let t = jde.centuries_since_j2000();
    precess_equatorial_iau76(eq_j2000, t)
}

/// Rigorous IAU 1976 equatorial precession from epoch `jde` (`JNow`) back to `J2000.0` (matches `modequinox2000`).
pub fn jnow_to_j2000_equatorial(eq_jnow: EquatorialCoords, jde: JulianDay) -> EquatorialCoords {
    let t = jde.centuries_since_j2000();
    // Inverse precession: apply (-z, -theta, -zeta)
    let zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t.powi(3)) * AS2R;
    let z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t.powi(3)) * AS2R;
    let theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t.powi(3)) * AS2R;

    let a_ang = eq_jnow.ra.0 - z;
    let (sa, ca) = a_ang.sin_cos();
    let (sd, cd) = eq_jnow.dec.sin_cos();
    let (st, ct) = theta.sin_cos();

    let a = cd * sa;
    let b = ct * cd * ca + st * sd;
    let c = -st * cd * ca + ct * sd;
    EquatorialCoords {
        ra: Radians((a.atan2(b) - zeta).rem_euclid(2.0 * PI)),
        dec: Radians(c.clamp(-1.0, 1.0).asin()),
        distance_km: eq_jnow.distance_km,
    }
}

fn precess_equatorial_iau76(eq: EquatorialCoords, t: f64) -> EquatorialCoords {
    let zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t.powi(3)) * AS2R;
    let z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t.powi(3)) * AS2R;
    let theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t.powi(3)) * AS2R;

    let a_ang = eq.ra.0 + zeta;
    let (sa, ca) = a_ang.sin_cos();
    let (sd, cd) = eq.dec.sin_cos();
    let (st, ct) = theta.sin_cos();

    let a = cd * sa;
    let b = ct * cd * ca - st * sd;
    let c = st * cd * ca + ct * sd;
    EquatorialCoords {
        ra: Radians((a.atan2(b) + z).rem_euclid(2.0 * PI)),
        dec: Radians(c.clamp(-1.0, 1.0).asin()),
        distance_km: eq.distance_km,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sofa_iau_obl06_and_era00_reference_vectors() {
        // Official IAU SOFA t_sofa_c reference vector for iauObl06:
        // JD = 2400000.5 + 54388.0 (= 2454388.5) -> 0.4090749229387259 rad
        let jd_obl = JulianDay(2_454_388.5);
        let obl = mean_obliquity_iau2006(jd_obl).0;
        assert!(
            (obl - 0.4090749229387259).abs() < 1e-12,
            "iauObl06 mismatch: got {obl:.16}"
        );

        // Official IAU SOFA t_sofa_c reference vector for iauEra00:
        // JD = 2400000.5 + 54388.0 -> 0.4022837240028158 rad
        let era = era_iau2000(jd_obl).0;
        assert!(
            (era - 0.4022837240028158).abs() < 1e-10,
            "iauEra00 mismatch: got {era:.16}"
        );
    }

    #[test]
    fn j2000_jnow_roundtrip() {
        let eq = EquatorialCoords {
            ra: Radians(1.234567),
            dec: Radians(-0.345678),
            distance_km: 384_400.0,
        };
        let jde = JulianDay(2_461_473.166_5);
        let jnow = j2000_to_jnow_equatorial(eq, jde);
        let back = jnow_to_j2000_equatorial(jnow, jde);
        assert!((back.ra.0 - eq.ra.0).abs() < 1e-11);
        assert!((back.dec.0 - eq.dec.0).abs() < 1e-11);
    }
}
