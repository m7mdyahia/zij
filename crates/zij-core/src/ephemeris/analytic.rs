//! Built-in pure-Rust zero-file analytic ephemeris fallback (`Meeus Ch. 25` Solar + `Meeus Ch. 47` Lunar).
//!
//! Designed for zero-dependency offline execution, WASM builds without external `.bsp` kernels,
//! and deep historical epochs outside JPL DE440s coverage (e.g., classical Islamic astronomy 622–1550 CE).

use crate::ephemeris::{BodyState, EphemerisFrame, EphemerisProvider};
use crate::error::Result;
use crate::units::{constants::AU_KM, Degrees, JulianDay, Vec3};

/// Meeus Table 47.A: `(D, M, M', F, sigma_l [1e-6 deg], sigma_r [1e-3 km])` (top 30 dominant terms).
const MOON_LR_TERMS: &[(i8, i8, i8, i8, i32, i32)] = &[
    (0, 0, 1, 0, 6_288_774, -20_905_355),
    (2, 0, -1, 0, 1_274_027, -3_699_111),
    (2, 0, 0, 0, 658_314, -2_955_968),
    (0, 0, 2, 0, 213_618, -569_925),
    (0, 1, 0, 0, -185_116, 48_888),
    (0, 0, 0, 2, -114_332, -3_149),
    (2, 0, -2, 0, 58_793, 246_158),
    (2, -1, -1, 0, 57_066, -152_138),
    (2, 0, 1, 0, 53_322, -170_733),
    (2, -1, 0, 0, 45_758, -204_586),
    (0, 1, -1, 0, -40_923, -129_620),
    (1, 0, 0, 0, -34_720, 108_743),
    (0, 1, 1, 0, -30_383, 104_755),
    (2, 0, 0, -2, 15_327, 10_321),
    (0, 0, 1, 2, -12_528, 0),
    (0, 0, 1, -2, 10_980, 79_661),
    (4, 0, -1, 0, 10_675, -34_782),
    (0, 0, 3, 0, 10_034, -23_210),
    (4, 0, -2, 0, 8_548, -21_636),
    (2, 1, -1, 0, -7_888, 24_208),
    (2, 1, 0, 0, -6_766, 30_824),
    (1, 0, -1, 0, -5_163, -8_379),
    (1, 1, 0, 0, 4_987, -16_675),
    (2, -1, 1, 0, 4_036, -12_831),
    (2, 0, 2, 0, 3_994, -10_445),
    (4, 0, 0, 0, 3_861, -11_650),
    (2, 0, -3, 0, 3_665, 14_403),
    (0, 1, -2, 0, -2_689, -7_003),
    (2, 0, -1, 2, -2_602, 0),
    (2, -1, -2, 0, 2_390, 10_056),
];

/// Meeus Table 47.B: `(D, M, M', F, sigma_b [1e-6 deg])` (top 20 dominant terms).
const MOON_B_TERMS: &[(i8, i8, i8, i8, i32)] = &[
    (0, 0, 0, 1, 5_128_122),
    (0, 0, 1, 1, 280_602),
    (0, 0, 1, -1, 277_693),
    (2, 0, 0, -1, 173_237),
    (2, 0, -1, 1, 55_413),
    (2, 0, -1, -1, 46_271),
    (2, 0, 0, 1, 32_573),
    (0, 0, 2, 1, 17_198),
    (2, 0, 1, -1, 9_266),
    (0, 0, 2, -1, 8_822),
    (2, -1, 0, -1, 8_216),
    (2, 0, -2, -1, 4_324),
    (2, 0, 1, 1, 4_200),
    (2, 1, 0, -1, -3_359),
    (2, -1, -1, 1, 2_463),
    (2, -1, 0, 1, 2_211),
    (2, -1, -1, -1, 2_065),
    (0, 1, -1, -1, -1_870),
    (4, 0, -1, -1, 1_828),
    (0, 1, 0, 1, -1_794),
];

/// Zero-file pure-Rust analytic ephemeris provider (Meeus Ch. 25 Solar + Ch. 47 Lunar).
#[derive(Debug, Clone, Copy, Default)]
pub struct AnalyticEphemeris;

impl AnalyticEphemeris {
    /// Approximate nutation in longitude (degrees, Meeus Ch. 22 truncated).
    fn nutation_lon_deg(t: f64) -> f64 {
        let omega = (125.04452 - 1934.136261 * t).to_radians();
        let l_sun = (280.4665 + 36000.7698 * t).to_radians();
        let l_moon = (218.3165 + 481267.8813 * t).to_radians();
        (-17.20 * omega.sin() - 1.32 * (2.0 * l_sun).sin() - 0.23 * (2.0 * l_moon).sin()
            + 0.21 * (2.0 * omega).sin())
            / 3600.0
    }
}

impl EphemerisProvider for AnalyticEphemeris {
    fn name(&self) -> &str {
        "Zij-Analytic-Meeus25-47"
    }

    fn coverage_jd(&self) -> Option<(JulianDay, JulianDay)> {
        None
    }

    fn solar_geocentric(&self, jde: JulianDay) -> Result<BodyState> {
        let t = jde.centuries_since_j2000();
        let l0 = Degrees(280.46646 + 36000.76983 * t + 0.0003032 * t * t).normalize_360();
        let m = Degrees(357.52911 + 35999.05029 * t - 0.0001537 * t * t).normalize_360();
        let m_rad = m.to_radians().0;
        let e = 0.016708634 - 0.000042037 * t - 0.0000001267 * t * t;

        let c = (1.914602 - 0.004817 * t - 0.000014 * t * t) * m_rad.sin()
            + (0.019993 - 0.000101 * t) * (2.0 * m_rad).sin()
            + 0.000289 * (3.0 * m_rad).sin();

        let true_lon = l0.0 + c;
        let true_anom = (m.0 + c).to_radians();
        let r_au = (1.000001018 * (1.0 - e * e)) / (1.0 + e * true_anom.cos());

        let omega = (125.04 - 1934.136 * t).to_radians();
        let app_lon = Degrees(true_lon - 0.00569 - 0.00478 * omega.sin()).normalize_360();

        let pos_km = Vec3::from_spherical(app_lon.to_radians(), Degrees(0.0).to_radians(), r_au * AU_KM);
        Ok(BodyState {
            position_km: pos_km,
            velocity_km_s: None,
            frame: EphemerisFrame::ApparentEclipticOfDate,
        })
    }

    fn lunar_geocentric(&self, jde: JulianDay) -> Result<BodyState> {
        let t = jde.centuries_since_j2000();
        let t2 = t * t;
        let t3 = t2 * t;
        let t4 = t3 * t;

        let lp = 218.3164477 + 481267.88123421 * t - 0.0015786 * t2 + t3 / 538_841.0 - t4 / 65_194_000.0;
        let d = 297.8501921 + 445267.1114034 * t - 0.0018819 * t2 + t3 / 545_868.0 - t4 / 113_065_000.0;
        let m = 357.5291092 + 35999.0502909 * t - 0.0001536 * t2 + t3 / 24_490_000.0;
        let mp = 134.9633964 + 477198.8675055 * t + 0.0087414 * t2 + t3 / 69_699.0 - t4 / 14_712_000.0;
        let f = 93.2720950 + 483202.0175233 * t - 0.0036539 * t2 - t3 / 3_526_000.0 + t4 / 863_310_000.0;

        let a1 = (119.75 + 131.849 * t).to_radians();
        let a2 = (53.09 + 479264.290 * t).to_radians();
        let a3 = (313.45 + 481266.484 * t).to_radians();
        let e = 1.0 - 0.002516 * t - 0.0000074 * t2;

        let mut sum_l = 0.0_f64;
        let mut sum_r = 0.0_f64;
        for &(cd, cm, cmp, cf, sl, sr) in MOON_LR_TERMS {
            let arg = ((cd as f64) * d + (cm as f64) * m + (cmp as f64) * mp + (cf as f64) * f).to_radians();
            let ef = match cm.abs() {
                1 => e,
                2 => e * e,
                _ => 1.0,
            };
            sum_l += (sl as f64) * ef * arg.sin();
            sum_r += (sr as f64) * ef * arg.cos();
        }
        sum_l += 3958.0 * a1.sin() + 1962.0 * (lp - f).to_radians().sin() + 318.0 * a2.sin();

        let mut sum_b = 0.0_f64;
        for &(cd, cm, cmp, cf, sb) in MOON_B_TERMS {
            let arg = ((cd as f64) * d + (cm as f64) * m + (cmp as f64) * mp + (cf as f64) * f).to_radians();
            let ef = match cm.abs() {
                1 => e,
                2 => e * e,
                _ => 1.0,
            };
            sum_b += (sb as f64) * ef * arg.sin();
        }
        sum_b += -2235.0 * lp.to_radians().sin()
            + 382.0 * a3.sin()
            + 175.0 * (a1 - f.to_radians()).sin()
            + 175.0 * (a1 + f.to_radians()).sin()
            + 127.0 * (lp - mp).to_radians().sin()
            - 115.0 * (lp + mp).to_radians().sin();

        let lon = Degrees(lp + sum_l * 1e-6 + Self::nutation_lon_deg(t)).normalize_360();
        let lat = Degrees(sum_b * 1e-6);
        let dist_km = 385_000.56 + sum_r * 1e-3;

        let pos_km = Vec3::from_spherical(lon.to_radians(), lat.to_radians(), dist_km);
        Ok(BodyState {
            position_km: pos_km,
            velocity_km_s: None,
            frame: EphemerisFrame::ApparentEclipticOfDate,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn analytic_matches_visib_out_rough_sanity() {
        // visib.out: JD 2461473.16650 (2027-03-08 18:00 Cairo LT)
        // G. Sun Lon: 347°51'05" (347.8514°), G. Moon Lon: 350°59'21" (350.9892°), Lat: +2°39'41" (+2.6614°), Dist: 393439.71 km
        let jde = JulianDay(2_461_473.166_50 + 75.81 / 86400.0);
        let eph = AnalyticEphemeris;
        let (slon, _, _) = eph.solar_geocentric(jde).unwrap().to_spherical_deg();
        let (mlon, mlat, mdist) = eph.lunar_geocentric(jde).unwrap().to_spherical_deg();

        assert!((slon.0 - 347.8514).abs() < 0.02, "sun lon={}", slon.0);
        assert!((mlon.0 - 350.9892).abs() < 0.05, "moon lon={}", mlon.0);
        assert!((mlat.0 - 2.6614).abs() < 0.05, "moon lat={}", mlat.0);
        assert!((mdist.0 - 393_439.71).abs() < 50.0, "moon dist={}", mdist.0);
    }
}
