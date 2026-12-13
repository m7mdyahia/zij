//! Generic numerical root-finding (Brent's method), extremum search, and unified apparent
//! equatorial evaluation across SPK, Analytic, and Legacy ephemeris providers.

use crate::ephemeris::{BodyState, EphemerisFrame, EphemerisProvider};
use crate::error::Result;
use crate::events::rise_set::BodyKind;
use crate::frames::{
    apply_annual_aberration, body_state_to_apparent_equatorial, light_time_days,
    mean_obliquity_iau2006, nutation_iau2000b, EquatorialCoords,
};
use crate::units::{JulianDay, Radians};

/// Evaluates the apparent geocentric equatorial coordinates of the Sun or Moon at `jde` (TT/TDB),
/// automatically handling both ICRS SPK providers (light-time + annual aberration + IAU 2006/2000B)
/// and Ecliptic-of-Date providers (Analytic / Legacy).
pub fn apparent_equatorial(
    ephemeris: &dyn EphemerisProvider,
    body: BodyKind,
    jde: JulianDay,
) -> Result<EquatorialCoords> {
    let nut = nutation_iau2000b(jde);
    let true_eps = Radians(mean_obliquity_iau2006(jde).0 + nut.deps.0);

    let raw = match body {
        BodyKind::Sun => ephemeris.solar_geocentric(jde)?,
        BodyKind::Moon => ephemeris.lunar_geocentric(jde)?,
    };

    match raw.frame {
        EphemerisFrame::IcrsEquatorial => {
            let lt = light_time_days(raw.distance_km().0);
            let t_emit = JulianDay(jde.0 - lt);
            match body {
                BodyKind::Sun => {
                    // Astrometric Sun(t_emit) - Earth(jde) + relativistic annual aberration
                    let earth_now = ephemeris.earth_barycentric(jde)?;
                    let sun_at_emit = ephemeris.solar_geocentric(t_emit)?;
                    let earth_at_emit = ephemeris.earth_barycentric(t_emit)?;
                    let sun_ssb_emit = sun_at_emit.position_km.add(earth_at_emit.position_km);
                    let astro_vec = sun_ssb_emit.sub(earth_now.position_km);
                    let app_vec = if let Some(v_e) = earth_now.velocity_km_s {
                        apply_annual_aberration(astro_vec, v_e, raw.distance_au().0)
                    } else {
                        astro_vec
                    };
                    Ok(body_state_to_apparent_equatorial(
                        BodyState {
                            position_km: app_vec,
                            velocity_km_s: raw.velocity_km_s,
                            frame: EphemerisFrame::IcrsEquatorial,
                        },
                        jde,
                        true_eps,
                    ))
                }
                BodyKind::Moon => {
                    let moon_lt = ephemeris.lunar_geocentric(t_emit)?;
                    Ok(body_state_to_apparent_equatorial(moon_lt, jde, true_eps))
                }
            }
        }
        EphemerisFrame::ApparentEclipticOfDate | EphemerisFrame::MeanEclipticOfDate => {
            Ok(body_state_to_apparent_equatorial(raw, jde, true_eps))
        }
    }
}

/// Brent's root-finding algorithm on a bracket `[a, b]` where `f(a)` and `f(b)` have opposite signs.
pub fn brent_root<F>(mut f: F, mut a: f64, mut b: f64, tol: f64, max_iter: usize) -> Option<f64>
where
    F: FnMut(f64) -> f64,
{
    let mut fa = f(a);
    let mut fb = f(b);
    if fa == 0.0 {
        return Some(a);
    }
    if fb == 0.0 {
        return Some(b);
    }
    if fa.signum() == fb.signum() {
        return None;
    }

    let mut c = a;
    let mut fc = fa;
    let mut d = b - a;
    let mut e = d;

    for _ in 0..max_iter {
        if (fb > 0.0 && fc > 0.0) || (fb < 0.0 && fc < 0.0) {
            c = a;
            fc = fa;
            d = b - a;
            e = d;
        }
        if fc.abs() < fb.abs() {
            a = b;
            b = c;
            c = a;
            fa = fb;
            fb = fc;
            fc = fa;
        }

        let tol1 = 2.0 * f64::EPSILON * b.abs() + 0.5 * tol;
        let xm = 0.5 * (c - b);
        if xm.abs() <= tol1 || fb == 0.0 {
            return Some(b);
        }

        if e.abs() >= tol1 && fa.abs() > fb.abs() {
            let s = fb / fa;
            let (p, q) = if (a - c).abs() < f64::EPSILON {
                (2.0 * xm * s, 1.0 - s)
            } else {
                let q0 = fa / fc;
                let r = fb / fc;
                (
                    s * (2.0 * xm * q0 * (q0 - r) - (b - a) * (r - 1.0)),
                    (q0 - 1.0) * (r - 1.0) * (s - 1.0),
                )
            };
            let (p, q) = if p > 0.0 { (p, -q) } else { (-p, q) };
            let min1 = 3.0 * xm * q - (tol1 * q).abs();
            let min2 = (e * q).abs();
            if 2.0 * p < min1.min(min2) {
                e = d;
                d = p / q;
            } else {
                d = xm;
                e = d;
            }
        } else {
            d = xm;
            e = d;
        }

        a = b;
        fa = fb;
        if d.abs() > tol1 {
            b += d;
        } else {
            b += if xm >= 0.0 { tol1 } else { -tol1 };
        }
        fb = f(b);
    }
    Some(b)
}

/// Golden-section search for a local minimum (`maximize = false`) or maximum (`maximize = true`)
/// on `[a, b]`, returning `(x_opt, f(x_opt))`.
pub fn golden_extremum<F>(mut f: F, mut a: f64, mut b: f64, tol: f64, maximize: bool) -> (f64, f64)
where
    F: FnMut(f64) -> f64,
{
    const INV_PHI: f64 = 0.618_033_988_749_894_9;
    let sign = if maximize { -1.0 } else { 1.0 };

    let mut c = b - INV_PHI * (b - a);
    let mut d = a + INV_PHI * (b - a);
    let mut fc = sign * f(c);
    let mut fd = sign * f(d);

    for _ in 0..120 {
        if (b - a).abs() <= tol {
            break;
        }
        if fc < fd {
            b = d;
            d = c;
            fd = fc;
            c = b - INV_PHI * (b - a);
            fc = sign * f(c);
        } else {
            a = c;
            c = d;
            fc = fd;
            d = a + INV_PHI * (b - a);
            fd = sign * f(d);
        }
    }
    let x = 0.5 * (a + b);
    (x, f(x))
}
