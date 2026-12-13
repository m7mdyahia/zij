//! Full Hohenkerk & Sinclair (1985) / NAO Technical Notes 59 & 63 / SLALIB `slaRefro`
//! two-layer atmospheric refraction numerical integration.
//!
//! Matches both the *Explanatory Supplement to the Astronomical Almanac* (1992, §3.281)
//! and `Accurate Times 5.7` (`ModRefractionNew`).

use crate::refraction::RefractionModel;
use crate::units::{ObserverLocation, Radians};
use std::f64::consts::FRAC_PI_2;

/// Physical constants (Hohenkerk & Sinclair 1985 / SLALIB `slaRefro`).
const R_EARTH: f64 = 6_378_120.0; // Mean Earth radius (m)
const D_ATMOS: f64 = 0.0065; // Default tropospheric lapse rate (K/m)
const HT_TROP: f64 = 11_000.0; // Tropopause height (m)
const HT_STOP: f64 = 80_000.0; // Upper integration boundary (m)
const R_GAS: f64 = 8_314.32; // Universal gas constant (J / (kmol * K))
const W_MD: f64 = 28.9644; // Molecular weight of dry air
const W_MW: f64 = 18.0152; // Molecular weight of water vapor
const DELTA_EXPONENT: f64 = 18.36; // Water vapor distribution exponent
const EPS_TOL: f64 = 1e-8; // Integration convergence tolerance (rad)

/// Full Hohenkerk & Sinclair (1985) 2-layer atmospheric refraction solver.
#[derive(Debug, Clone, Copy, Default)]
pub struct HohenkerkSinclairRefraction;

impl HohenkerkSinclairRefraction {
    /// Computes atmospheric refraction `R` (radians) for an observed zenith distance `zobs` (radians).
    ///
    /// Parameters:
    /// - `zobs`: observed (apparent) zenith distance in radians (`0..=pi/2 + 0.05`)
    /// - `hm`: observer elevation above sea level (m)
    /// - `tdk`: ambient temperature (K)
    /// - `pmb`: barometric pressure (mbar / hPa)
    /// - `rh`: relative humidity (`0.0..=1.0`)
    /// - `wl`: effective wavelength (micrometers, e.g., `0.574`)
    /// - `phi`: observer latitude (radians)
    /// - `tlr`: tropospheric temperature lapse rate (K/m, e.g., `0.0065`)
    #[allow(clippy::too_many_arguments)]
    pub fn refro(
        zobs: f64,
        hm: f64,
        tdk: f64,
        pmb: f64,
        rh: f64,
        wl: f64,
        phi: f64,
        tlr: f64,
    ) -> f64 {
        if pmb <= 0.0 {
            return 0.0;
        }
        let zobs1 = zobs.abs().min(FRAC_PI_2 + 0.03);
        if zobs1 < 1e-9 {
            return 0.0;
        }

        let hm_ok = hm.clamp(-1_000.0, 10_000.0);
        let tdk_ok = tdk.clamp(100.0, 500.0);
        let pmb_ok = pmb.clamp(0.0, 10_000.0);
        let rh_ok = rh.clamp(0.0, 1.0);
        let wl_ok = wl.max(0.1);
        let alpha = tlr.abs().clamp(0.001, 0.01);
        let is_radio = wl_ok > 100.0;

        // Water vapor saturation pressure (mbar) & partial pressure pw0
        let tdc = tdk_ok - 273.15;
        let psat = 10.0_f64.powf(
            (0.7859 + 0.03477 * tdc) / (1.0 + 0.00412 * tdc),
        ) * (1.0 + pmb_ok * (4.5e-6 + 6.0e-10 * tdc * tdc));
        let pw0 = if pmb_ok > 0.0 {
            rh_ok * psat / (1.0 - (1.0 - rh_ok) * psat / pmb_ok)
        } else {
            0.0
        };

        // Refractivity constants (optical vs radio):
        // Optical (Owens/Edlen): n - 1 = dn_dry * (P_total / T) + dn_wet * (P_w / T), where dn_wet = -11.2684e-6
        let (dn_dry, dn_wet) = if is_radio {
            (77.6890e-6, -6.3938e-6 + 375_463.0e-6 / tdk_ok)
        } else {
            let wlsq = wl_ok * wl_ok;
            let dry = (287.6155 + 1.62887 / wlsq + 0.01360 / (wlsq * wlsq))
                * (273.15 / 1013.25)
                * 1e-6;
            let wet = -11.2684e-6;
            (dry, wet)
        };

        // Surface gravity adjusted for latitude and height
        let g0 = 9.784 * (1.0 - 0.0026 * (2.0 * phi).cos() - 2.8e-7 * hm_ok);
        let gamma = (g0 * W_MD) / (R_GAS * alpha);
        let r0 = R_EARTH + hm_ok;

        // Refractive index & r*n at observer
        let (dn0, rdn_dr0) = Self::atmt(r0, tdk_ok, alpha, g0, DELTA_EXPONENT, gamma, pmb_ok, pw0, dn_dry, dn_wet, r0);
        let n0 = 1.0 + dn0;
        let sk0 = n0 * r0 * zobs1.sin();
        let f0 = Self::integrand(r0, n0, rdn_dr0, sk0);

        // Tropopause boundary
        let rt = R_EARTH + HT_TROP;
        let tt = tdk_ok - alpha * (rt - r0);
        let (dnt_trop, rdn_dr_trop) = Self::atmt(r0, tdk_ok, alpha, g0, DELTA_EXPONENT, gamma, pmb_ok, pw0, dn_dry, dn_wet, rt);
        let nt = 1.0 + dnt_trop;
        let ft_trop = Self::integrand(rt, nt, rdn_dr_trop, sk0);

        // Stratosphere boundary
        let rs = R_EARTH + HT_STOP;
        let pt = pmb_ok * (tt / tdk_ok).powf(gamma);
        let (dns_trop, rdn_dr_strop) = Self::atms(rt, tt, g0, pt, dn_dry, rt);
        let ft_strat = Self::integrand(rt, 1.0 + dns_trop, rdn_dr_strop, sk0);

        let (dns_top, rdn_dr_stop) = Self::atms(rt, tt, g0, pt, dn_dry, rs);
        let fs_top = Self::integrand(rs, 1.0 + dns_top, rdn_dr_stop, sk0);

        // Zenith distance at observer, tropopause, and top of atmosphere (Snell's law in spherical shells)
        let zt = (sk0 / (rt * nt)).clamp(-1.0, 1.0).asin();
        let zs = (sk0 / (rs * (1.0 + dns_top))).clamp(-1.0, 1.0).asin();

        // Integrate troposphere (z0 -> zt) and stratosphere (zt -> zs) with adaptive Simpson's rule
        let ref_trop = Self::simpson_layer(
            zobs1,
            zt,
            f0,
            ft_trop,
            8,
            EPS_TOL * 0.5,
            |z| {
                let r = Self::solve_r_for_z(z, sk0, r0, rt, |r_val| {
                    let (dn, _) = Self::atmt(r0, tdk_ok, alpha, g0, DELTA_EXPONENT, gamma, pmb_ok, pw0, dn_dry, dn_wet, r_val);
                    1.0 + dn
                });
                let (dn, rdn_dr) = Self::atmt(r0, tdk_ok, alpha, g0, DELTA_EXPONENT, gamma, pmb_ok, pw0, dn_dry, dn_wet, r);
                Self::integrand(r, 1.0 + dn, rdn_dr, sk0)
            },
        );

        let ref_strat = Self::simpson_layer(
            zt,
            zs,
            ft_strat,
            fs_top,
            8,
            EPS_TOL * 0.5,
            |z| {
                let r = Self::solve_r_for_z(z, sk0, rt, rs, |r_val| {
                    let (dn, _) = Self::atms(rt, tt, g0, pt, dn_dry, r_val);
                    1.0 + dn
                });
                let (dn, rdn_dr) = Self::atms(rt, tt, g0, pt, dn_dry, r);
                Self::integrand(r, 1.0 + dn, rdn_dr, sk0)
            },
        );

        let total = (ref_trop + ref_strat).max(0.0);
        if zobs < 0.0 { -total } else { total }
    }

    /// Troposphere refractive index `(n - 1)` and radial derivative `r * dn/dr` at radius `r`.
    #[allow(clippy::too_many_arguments)]
    fn atmt(
        r0: f64,
        t0: f64,
        alpha: f64,
        _g0: f64,
        delta: f64,
        gamma: f64,
        p0: f64,
        pw0: f64,
        dn_dry: f64,
        dn_wet: f64,
        r: f64,
    ) -> (f64, f64) {
        let t = (t0 - alpha * (r - r0)).max(150.0);
        let tt0 = t / t0;
        let tt0gm1 = tt0.powf(gamma - 1.0);
        let tt0dm1 = tt0.powf(delta - 1.0);
        // Exact Hohenkerk & Sinclair (1985) hydrostatic water-vapor density coupling (W_MW / W_MD)
        let c_w = (1.0 - W_MW / W_MD) * gamma / (delta - gamma);
        let p_eff_dry = p0 + c_w * pw0;
        let p_eff_wet = pw0 * (1.0 + c_w);

        let dn = (dn_dry * p_eff_dry * tt0gm1 + dn_wet * p_eff_wet * tt0dm1) / t0;
        let d_dn_dr = -(alpha / (t0 * t0))
            * ((gamma - 1.0) * dn_dry * p_eff_dry * tt0.powf(gamma - 2.0)
                + (delta - 1.0) * dn_wet * p_eff_wet * tt0.powf(delta - 2.0));
        (dn, r * d_dn_dr)
    }

    /// Stratosphere (isothermal) refractive index `(n - 1)` and `r * dn/dr` at radius `r`.
    fn atms(rt: f64, tt: f64, g0: f64, pt: f64, dn_dry: f64, r: f64) -> (f64, f64) {
        let scale_inv = (g0 * W_MD) / (R_GAS * tt);
        let exp_fac = (-scale_inv * (r - rt)).exp();
        let dn = dn_dry * (pt / tt) * exp_fac;
        let rdn_dr = -r * scale_inv * dn;
        (dn, rdn_dr)
    }

    /// Refraction integrand: `-(r * dn/dr) / (n + r * dn/dr)`.
    #[inline]
    fn integrand(_r: f64, n: f64, rdn_dr: f64, _sk0: f64) -> f64 {
        -rdn_dr / (n + rdn_dr)
    }

    /// Solves `r * n(r) * sin(z) = sk0` for radius `r` in `[r_lo, r_hi]` via Newton/secant iteration.
    fn solve_r_for_z<F: Fn(f64) -> f64>(z: f64, sk0: f64, r_lo: f64, r_hi: f64, n_fn: F) -> f64 {
        let sz = z.sin().max(1e-12);
        let mut r = (sk0 / sz).clamp(r_lo, r_hi);
        for _ in 0..6 {
            let n = n_fn(r);
            let next = (sk0 / (n * sz)).clamp(r_lo, r_hi);
            if (next - r).abs() < 1e-3 {
                return next;
            }
            r = next;
        }
        r
    }

    /// Adaptive Simpson integration over zenith-distance interval `[z_start, z_end]` (where `z_start > z_end`).
    fn simpson_layer<F: Fn(f64) -> f64>(
        z_start: f64,
        z_end: f64,
        f_start: f64,
        f_end: f64,
        initial_strips: usize,
        tol: f64,
        f: F,
    ) -> f64 {
        let mut n = initial_strips;
        let mut prev = 0.0;
        let span = z_start - z_end; // positive
        if span.abs() < 1e-15 {
            return 0.0;
        }
        for iter in 0..8 {
            let h = span / (n as f64);
            let mut sum_odd = 0.0;
            let mut sum_even = 0.0;
            for k in 1..n {
                let z = z_start - (k as f64) * h;
                let val = f(z);
                if k % 2 == 1 {
                    sum_odd += val;
                } else {
                    sum_even += val;
                }
            }
            let integral = (h / 3.0) * (f_start + f_end + 4.0 * sum_odd + 2.0 * sum_even);
            if iter > 0 && (integral - prev).abs() <= tol {
                return integral;
            }
            prev = integral;
            n *= 2;
        }
        prev
    }
}

impl RefractionModel for HohenkerkSinclairRefraction {
    fn name(&self) -> &str {
        "Hohenkerk-Sinclair-1985"
    }

    fn refraction_from_apparent(&self, apparent_alt: Radians, observer: &ObserverLocation) -> Radians {
        let zobs = FRAC_PI_2 - apparent_alt.0;
        let atm = &observer.atmosphere;
        let r = Self::refro(
            zobs,
            observer.elevation.0,
            atm.temperature_c + 273.15,
            atm.pressure_mbar,
            atm.humidity_pct / 100.0,
            atm.wavelength_um,
            observer.latitude.to_radians().0,
            if atm.lapse_rate_k_per_m > 0.0 {
                atm.lapse_rate_k_per_m
            } else {
                D_ATMOS
            },
        );
        Radians(r)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::units::Degrees;

    #[test]
    fn hohenkerk_sinclair_matches_standard_almanac_and_sofa_values() {
        let model = HohenkerkSinclairRefraction;
        let obs = ObserverLocation::new(32.0, 35.8, 0.0, 2.0).unwrap();

        // 1. At z = 45° (alt = 45°), standard optical refraction ~ 58.2" (0.000282 rad)
        let r45_arcsec = model
            .refraction_from_apparent(Degrees(45.0).to_radians(), &obs)
            .to_arcseconds()
            .0;
        assert!(
            (r45_arcsec - 58.3).abs() < 1.0,
            "At 45 deg expected ~58.3\", got {r45_arcsec:.3}\""
        );

        // 2. At horizon (alt = 0°, z = 90°, 1010 mbar, 10 C, 60% RH, alpha = 0.0065 K/m):
        // Hohenkerk & Sinclair (1985) optical horizon refraction is ~33.3' - 34.3'
        let r0_arcmin = model
            .refraction_from_apparent(Degrees(0.0).to_radians(), &obs)
            .to_degrees()
            .0
            * 60.0;
        assert!(
            (r0_arcmin - 33.8).abs() < 0.8,
            "At horizon expected ~33.8', got {r0_arcmin:.3}'"
        );

        // 3. Round-trip geometric -> apparent -> geometric
        let g_alt = Degrees(10.0).to_radians();
        let a_alt = model.geometric_to_apparent(g_alt, &obs);
        let g_back = model.apparent_to_geometric(a_alt, &obs);
        assert!((g_back.0 - g_alt.0).abs() < 1e-10);
    }
}
