use crate::time::delta_t::DeltaTProvider;
use crate::units::{constants::SECONDS_PER_DAY, DeltaTSeconds, JulianDay};
use serde::{Deserialize, Serialize};

/// Exact offset TT - TAI in seconds (IAU definition).
pub const TT_MINUS_TAI_SECONDS: f64 = 32.184;

/// Supported astronomical time scales.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TimeScale {
    /// Coordinated Universal Time (civil time with leap seconds).
    Utc,
    /// International Atomic Time (`TAI = UTC + leap_seconds`).
    Tai,
    /// Terrestrial Time (`TT = TAI + 32.184 s`; practically identical to TDB/TDT to < 2 ms).
    Tt,
    /// Universal Time 1 (Earth rotation angle time; `TT - UT1 = Delta T`).
    Ut1,
}

/// Official IERS leap-second step table: `(effective_jd_utc, tai_minus_utc_seconds)`.
/// Covers all leap seconds from the introduction of modern UTC (1972-01-01) through 2026.
const LEAP_SECONDS: &[(f64, f64)] = &[
    (2_441_317.5, 10.0), // 1972-01-01
    (2_441_499.5, 11.0), // 1972-07-01
    (2_441_683.5, 12.0), // 1973-01-01
    (2_442_048.5, 13.0), // 1974-01-01
    (2_442_413.5, 14.0), // 1975-01-01
    (2_442_778.5, 15.0), // 1976-01-01
    (2_443_144.5, 16.0), // 1977-01-01
    (2_443_509.5, 17.0), // 1978-01-01
    (2_443_874.5, 18.0), // 1979-01-01
    (2_444_239.5, 19.0), // 1980-01-01
    (2_444_786.5, 20.0), // 1981-07-01
    (2_445_151.5, 21.0), // 1982-07-01
    (2_445_516.5, 22.0), // 1983-07-01
    (2_446_247.5, 23.0), // 1985-07-01
    (2_447_161.5, 24.0), // 1988-01-01
    (2_447_892.5, 25.0), // 1990-01-01
    (2_448_257.5, 26.0), // 1991-01-01
    (2_448_804.5, 27.0), // 1992-07-01
    (2_449_169.5, 28.0), // 1993-07-01
    (2_449_534.5, 29.0), // 1994-07-01
    (2_450_083.5, 30.0), // 1996-01-01
    (2_450_630.5, 31.0), // 1997-07-01
    (2_451_179.5, 32.0), // 1999-01-01
    (2_453_736.5, 33.0), // 2006-01-01
    (2_454_832.5, 34.0), // 2009-01-01
    (2_456_109.5, 35.0), // 2012-07-01
    (2_457_204.5, 36.0), // 2015-07-01
    (2_457_754.5, 37.0), // 2017-01-01
];

/// Returns `TAI - UTC` in seconds for a UTC Julian Day (`>= 1972-01-01`).
/// For pre-1972 epochs (before integer leap seconds existed), returns `0.0` so callers
/// use `DeltaTProvider` directly on UT1.
pub fn tai_minus_utc(jd_utc: JulianDay) -> f64 {
    if jd_utc.0 < LEAP_SECONDS[0].0 {
        return 0.0;
    }
    let idx = LEAP_SECONDS.partition_point(|&(epoch, _)| epoch <= jd_utc.0);
    LEAP_SECONDS[idx.saturating_sub(1)].1
}

/// An instant represented simultaneously across UTC, TAI, TT, and UT1.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct TimeInstant {
    pub jd_utc: JulianDay,
    pub jd_tai: JulianDay,
    pub jd_tt: JulianDay,
    pub jd_ut1: JulianDay,
    pub delta_t: DeltaTSeconds,
    pub tai_minus_utc_sec: f64,
}

impl TimeInstant {
    /// Construct from a UTC Julian Day using the supplied `DeltaTProvider`.
    pub fn from_utc(jd_utc: JulianDay, dt_provider: &dyn DeltaTProvider) -> Self {
        if jd_utc.0 >= LEAP_SECONDS[0].0 {
            let leap = tai_minus_utc(jd_utc);
            let jd_tai = JulianDay(jd_utc.0 + leap / SECONDS_PER_DAY);
            let jd_tt = JulianDay(jd_tai.0 + TT_MINUS_TAI_SECONDS / SECONDS_PER_DAY);
            let delta_t = dt_provider.delta_t(jd_utc);
            let jd_ut1 = JulianDay(jd_tt.0 - delta_t.to_days());
            Self {
                jd_utc,
                jd_tai,
                jd_tt,
                jd_ut1,
                delta_t,
                tai_minus_utc_sec: leap,
            }
        } else {
            // Pre-1972: treat input as UT1 directly and derive TT via Delta T.
            Self::from_ut1(jd_utc, dt_provider)
        }
    }

    /// Construct from a UT1 Julian Day using the supplied `DeltaTProvider`.
    pub fn from_ut1(jd_ut1: JulianDay, dt_provider: &dyn DeltaTProvider) -> Self {
        let delta_t = dt_provider.delta_t(jd_ut1);
        let jd_tt = JulianDay(jd_ut1.0 + delta_t.to_days());
        let jd_tai = JulianDay(jd_tt.0 - TT_MINUS_TAI_SECONDS / SECONDS_PER_DAY);
        let leap = tai_minus_utc(jd_ut1);
        let jd_utc = if leap > 0.0 {
            JulianDay(jd_tai.0 - leap / SECONDS_PER_DAY)
        } else {
            jd_ut1
        };
        Self {
            jd_utc,
            jd_tai,
            jd_tt,
            jd_ut1,
            delta_t,
            tai_minus_utc_sec: leap,
        }
    }

    /// Construct from a TT (JDE) Julian Day using the supplied `DeltaTProvider`.
    pub fn from_tt(jd_tt: JulianDay, dt_provider: &dyn DeltaTProvider) -> Self {
        // Two-step fixed-point iteration for UT1 = TT - DeltaT(UT1)
        let mut jd_ut1 = jd_tt;
        for _ in 0..2 {
            let dt = dt_provider.delta_t(jd_ut1);
            jd_ut1 = JulianDay(jd_tt.0 - dt.to_days());
        }
        let delta_t = DeltaTSeconds((jd_tt.0 - jd_ut1.0) * SECONDS_PER_DAY);
        let jd_tai = JulianDay(jd_tt.0 - TT_MINUS_TAI_SECONDS / SECONDS_PER_DAY);
        let leap = tai_minus_utc(jd_ut1);
        let jd_utc = if leap > 0.0 {
            JulianDay(jd_tai.0 - leap / SECONDS_PER_DAY)
        } else {
            jd_ut1
        };
        Self {
            jd_utc,
            jd_tai,
            jd_tt,
            jd_ut1,
            delta_t,
            tai_minus_utc_sec: leap,
        }
    }

    /// Returns the Julian Day in the requested scale.
    pub fn jd(&self, scale: TimeScale) -> JulianDay {
        match scale {
            TimeScale::Utc => self.jd_utc,
            TimeScale::Tai => self.jd_tai,
            TimeScale::Tt => self.jd_tt,
            TimeScale::Ut1 => self.jd_ut1,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::time::delta_t::IersBulletinADeltaT;
    use crate::time::julian::CalendarDate;

    #[test]
    fn utc_tai_tt_ut1_consistency_2026() {
        let dt_prov = IersBulletinADeltaT::builtin();
        let jd_utc = CalendarDate::new(2026, 6, 15, 12.0).unwrap().to_jd();
        let inst = TimeInstant::from_utc(jd_utc, &dt_prov);
        assert!((inst.tai_minus_utc_sec - 37.0).abs() < 1e-12);
        assert!(((inst.jd_tt.0 - inst.jd_tai.0) * SECONDS_PER_DAY - 32.184).abs() < 1e-4);
        assert!(((inst.jd_tt.0 - inst.jd_ut1.0) * SECONDS_PER_DAY - inst.delta_t.0).abs() < 1e-4);

        // Round-trip from TT
        let back = TimeInstant::from_tt(inst.jd_tt, &dt_prov);
        assert!((back.jd_ut1.0 - inst.jd_ut1.0).abs() * SECONDS_PER_DAY < 1e-4);
    }
}
