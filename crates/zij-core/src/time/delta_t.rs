use crate::error::{Result, ZijError};
use crate::time::scale::{tai_minus_utc, TT_MINUS_TAI_SECONDS};
use crate::trace::{ExplainableResult, ModelProvenance, TraceStep};
use crate::units::{DeltaTSeconds, JulianDay};

/// Trait providing $\Delta T = \text{TT} - \text{UT1}$ in seconds for any Julian Day.
pub trait DeltaTProvider: Send + Sync {
    fn name(&self) -> &str;
    fn delta_t(&self, jd_ut: JulianDay) -> DeltaTSeconds;

    fn delta_t_explained(&self, jd_ut: JulianDay) -> ExplainableResult<DeltaTSeconds> {
        let dt = self.delta_t(jd_ut);
        let prov = ModelProvenance {
            delta_t: self.name().to_string(),
            ..Default::default()
        };
        ExplainableResult::new(dt, prov).with_trace(vec![TraceStep::new(
            "delta_t_sec",
            "Delta T (TT - UT1)",
            dt.0,
            "s",
        )
        .with_citation(self.name())])
    }
}

/// Espenak & Meeus (2006), *Five Millennium Canon of Solar Eclipses* piecewise Delta T polynomials.
///
/// Matches `Accurate Times 5.7` (`moddeltat` / `FUN_004c9070`) verbatim when using
/// `y = (JD - 1721057.0) / 365.2425`. Also serves as the long-term historical/future fallback
/// outside the IERS Bulletin A coverage window.
#[derive(Debug, Clone, Copy, Default)]
pub struct EspenakMeeusDeltaT;

impl EspenakMeeusDeltaT {
    /// Decimal year formula matching `Accurate Times 5.7` (`moddeltat`).
    #[inline]
    pub fn decimal_year(jd: JulianDay) -> f64 {
        (jd.0 - 1_721_057.0) / 365.2425
    }

    /// Evaluates Espenak & Meeus (2006) polynomial for decimal year `y`.
    pub fn evaluate_year(y: f64) -> DeltaTSeconds {
        let sec = if y < -500.0 {
            let u = (y - 1820.0) / 100.0;
            -20.0 + 32.0 * u * u
        } else if y < 500.0 {
            let u = y / 100.0;
            10583.6
                - 1014.41 * u
                + 33.78311 * u.powi(2)
                - 5.952053 * u.powi(3)
                - 0.1798452 * u.powi(4)
                + 0.022174192 * u.powi(5)
                + 0.0090316521 * u.powi(6)
        } else if y < 1600.0 {
            let u = (y - 1000.0) / 100.0;
            1574.2
                - 556.01 * u
                + 71.23472 * u.powi(2)
                + 0.319781 * u.powi(3)
                - 0.8503463 * u.powi(4)
                - 0.005050998 * u.powi(5)
                + 0.0083572073 * u.powi(6)
        } else if y < 1700.0 {
            let t = y - 1600.0;
            120.0 - 0.9808 * t - 0.01532 * t.powi(2) + t.powi(3) / 7129.0
        } else if y < 1800.0 {
            let t = y - 1700.0;
            8.83 + 0.1603 * t - 0.0059285 * t.powi(2) + 0.00013336 * t.powi(3)
                - t.powi(4) / 1_174_000.0
        } else if y < 1860.0 {
            let t = y - 1800.0;
            13.72
                - 0.332447 * t
                + 0.0068612 * t.powi(2)
                + 0.0041116 * t.powi(3)
                - 0.00037436 * t.powi(4)
                + 1.21272e-5 * t.powi(5)
                - 1.699e-7 * t.powi(6)
                + 8.75e-10 * t.powi(7)
        } else if y < 1900.0 {
            let t = y - 1860.0;
            7.62 + 0.5737 * t
                - 0.251754 * t.powi(2)
                + 0.01680668 * t.powi(3)
                - 0.0004473624 * t.powi(4)
                + t.powi(5) / 233_174.0
        } else if y < 1920.0 {
            let t = y - 1900.0;
            -2.79 + 1.494119 * t - 0.0598939 * t.powi(2) + 0.0061966 * t.powi(3)
                - 0.000197 * t.powi(4)
        } else if y < 1941.0 {
            let t = y - 1920.0;
            21.20 + 0.84493 * t - 0.076100 * t.powi(2) + 0.0020936 * t.powi(3)
        } else if y < 1961.0 {
            let t = y - 1950.0;
            29.07 + 0.407 * t - t.powi(2) / 233.0 + t.powi(3) / 2547.0
        } else if y < 1986.0 {
            let t = y - 1975.0;
            45.45 + 1.067 * t - t.powi(2) / 260.0 - t.powi(3) / 718.0
        } else if y < 2005.0 {
            let t = y - 2000.0;
            63.86
                + 0.3345 * t
                - 0.060374 * t.powi(2)
                + 0.0017275 * t.powi(3)
                + 0.000651814 * t.powi(4)
                + 2.373599e-5 * t.powi(5)
        } else if y < 2050.0 {
            let t = y - 2000.0;
            62.92 + 0.32217 * t + 0.005589 * t.powi(2)
        } else if y < 2150.0 {
            let u = (y - 1820.0) / 100.0;
            -20.0 + 32.0 * u * u - 0.5628 * (2150.0 - y)
        } else {
            let u = (y - 1820.0) / 100.0;
            -20.0 + 32.0 * u * u
        };
        DeltaTSeconds(sec)
    }
}

impl DeltaTProvider for EspenakMeeusDeltaT {
    fn name(&self) -> &str {
        "Espenak-Meeus-2006"
    }

    fn delta_t(&self, jd_ut: JulianDay) -> DeltaTSeconds {
        Self::evaluate_year(Self::decimal_year(jd_ut))
    }
}

/// A single `(jd, delta_t_sec)` knot for tabulated IERS observations/predictions.
#[derive(Debug, Clone, Copy, PartialEq)]
struct DeltaTEntry {
    jd: f64,
    delta_t_sec: f64,
}

/// Built-in compact IERS observed annual anchor points (1973–2026) so `IersBulletinADeltaT`
/// provides modern sub-0.1s Delta T offline even before a fresh `finals2000A.all` file is loaded.
/// Format: `(MJD, Delta T seconds)` where `JD = MJD + 2400000.5`.
const BUILTIN_IERS_ANCHORS_MJD: &[(f64, f64)] = &[
    (41683.0, 43.34), // 1973-01-01
    (42413.0, 45.48), // 1975-01-01
    (44239.0, 50.54), // 1980-01-01
    (46066.0, 54.34), // 1985-01-01
    (47892.0, 56.86), // 1990-01-01
    (49718.0, 60.78), // 1995-01-01
    (51544.0, 63.83), // 2000-01-01
    (53371.0, 64.69), // 2005-01-01
    (55197.0, 66.07), // 2010-01-01
    (57023.0, 67.64), // 2015-01-01
    (58849.0, 69.36), // 2020-01-01
    (59215.0, 69.36), // 2021-01-01
    (59580.0, 69.29), // 2022-01-01
    (59945.0, 69.21), // 2023-01-01
    (60310.0, 69.18), // 2024-01-01
    (60676.0, 69.14), // 2025-01-01
    (61041.0, 69.12), // 2026-01-01
    (61406.0, 69.15), // 2027-01-01 (Bulletin A projection)
];

/// Modern extensible $\Delta T$ provider backed by IERS Bulletin A (`finals2000A.all`),
/// with smooth linear/cubic interpolation inside the IERS window and automatic fallback
/// to `EspenakMeeusDeltaT` outside the tabulated range.
#[derive(Debug, Clone)]
pub struct IersBulletinADeltaT {
    label: String,
    entries: Vec<DeltaTEntry>,
}

impl IersBulletinADeltaT {
    /// Creates a provider using the built-in offline IERS 1973–2027 anchor table.
    pub fn builtin() -> Self {
        let entries = BUILTIN_IERS_ANCHORS_MJD
            .iter()
            .map(|&(mjd, dt)| DeltaTEntry {
                jd: mjd + 2_400_000.5,
                delta_t_sec: dt,
            })
            .collect();
        Self {
            label: "IERS-Builtin-1973-2027+EspenakMeeus".to_string(),
            entries,
        }
    }

    /// Parses an official IERS `finals2000A.all` (or `finals2000A.data`) text stream.
    ///
    /// Per IERS specification:
    /// - Columns 8–15 (0-based `7..15`): Modified Julian Date (`MJD`)
    /// - Columns 59–68 (0-based `58..68`): `UT1 - UTC` in seconds (Bulletin A)
    /// - $\Delta T = 32.184 + (\text{TAI} - \text{UTC}) - (\text{UT1} - \text{UTC})$
    pub fn from_finals2000a_str(text: &str) -> Result<Self> {
        let mut entries = Vec::new();
        for line in text.lines() {
            if line.len() < 68 {
                continue;
            }
            let mjd_str = line[7..15].trim();
            let ut1_utc_str = line[58..68].trim();
            if mjd_str.is_empty() || ut1_utc_str.is_empty() {
                continue;
            }
            let Ok(mjd) = mjd_str.parse::<f64>() else {
                continue;
            };
            let Ok(ut1_minus_utc) = ut1_utc_str.parse::<f64>() else {
                continue;
            };
            let jd = mjd + 2_400_000.5;
            let leap = tai_minus_utc(JulianDay(jd));
            let dt = TT_MINUS_TAI_SECONDS + leap - ut1_minus_utc;
            entries.push(DeltaTEntry {
                jd,
                delta_t_sec: dt,
            });
        }
        if entries.is_empty() {
            return Err(ZijError::InvalidIersData(
                "no valid MJD / UT1-UTC rows found in finals2000A data".into(),
            ));
        }
        entries.sort_by(|a, b| a.jd.total_cmp(&b.jd));
        Ok(Self {
            label: "IERS-Bulletin-A-finals2000A+EspenakMeeus".to_string(),
            entries,
        })
    }

    /// Loads `finals2000A.all` from a local filesystem path (`std-fs` feature).
    #[cfg(feature = "std-fs")]
    pub fn from_finals2000a_file(path: impl AsRef<std::path::Path>) -> Result<Self> {
        let text = std::fs::read_to_string(path)?;
        Self::from_finals2000a_str(&text)
    }

    /// Returns the `[min_jd, max_jd]` range covered by the loaded IERS table.
    pub fn coverage_jd(&self) -> Option<(JulianDay, JulianDay)> {
        let first = self.entries.first()?;
        let last = self.entries.last()?;
        Some((JulianDay(first.jd), JulianDay(last.jd)))
    }
}

impl DeltaTProvider for IersBulletinADeltaT {
    fn name(&self) -> &str {
        &self.label
    }

    fn delta_t(&self, jd_ut: JulianDay) -> DeltaTSeconds {
        if self.entries.len() < 2 {
            return EspenakMeeusDeltaT.delta_t(jd_ut);
        }
        let first = self.entries[0];
        let last = self.entries[self.entries.len() - 1];
        if jd_ut.0 < first.jd {
            let em_first = EspenakMeeusDeltaT.delta_t(JulianDay(first.jd)).0;
            let offset_first = first.delta_t_sec - em_first;
            let years_before = (first.jd - jd_ut.0) / 365.25;
            let decay = (-years_before / 50.0).exp();
            return DeltaTSeconds(EspenakMeeusDeltaT.delta_t(jd_ut).0 + offset_first * decay);
        }
        if jd_ut.0 > last.jd {
            let em_last = EspenakMeeusDeltaT.delta_t(JulianDay(last.jd)).0;
            let offset_last = last.delta_t_sec - em_last;
            let years_past = (jd_ut.0 - last.jd) / 365.25;
            let decay = (-years_past / 50.0).exp();
            return DeltaTSeconds(EspenakMeeusDeltaT.delta_t(jd_ut).0 + offset_last * decay);
        }

        let idx = self.entries.partition_point(|e| e.jd <= jd_ut.0);
        if idx == 0 {
            return DeltaTSeconds(first.delta_t_sec);
        }
        if idx >= self.entries.len() {
            return DeltaTSeconds(last.delta_t_sec);
        }
        let e0 = self.entries[idx - 1];
        let e1 = self.entries[idx];
        let span = e1.jd - e0.jd;
        if span <= 0.0 {
            return DeltaTSeconds(e0.delta_t_sec);
        }
        let frac = (jd_ut.0 - e0.jd) / span;
        DeltaTSeconds(e0.delta_t_sec + frac * (e1.delta_t_sec - e0.delta_t_sec))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::time::julian::CalendarDate;

    #[test]
    fn espenak_meeus_matches_accurate_times_golden() {
        // results.out: 13/12/2026 -> 75.7 s
        let jd1 = CalendarDate::new(2026, 12, 13, 12.0).unwrap().to_jd();
        let dt1 = EspenakMeeusDeltaT.delta_t(jd1).0;
        assert!((dt1 - 75.7).abs() < 0.06, "got {dt1}");

        // visib.out: JD 2461473.16650 -> 75.81 s
        let dt2 = EspenakMeeusDeltaT.delta_t(JulianDay(2_461_473.166_50)).0;
        assert!((dt2 - 75.81).abs() < 0.01, "got {dt2}");

        // mresults.out: 11/07/2022 -> 73.0 s
        let jd3 = CalendarDate::new(2022, 7, 11, 12.0).unwrap().to_jd();
        let dt3 = EspenakMeeusDeltaT.delta_t(jd3).0;
        assert!((dt3 - 73.0).abs() < 0.05, "got {dt3}");
    }

    #[test]
    fn parses_finals2000a_format() {
        // Synthetic two-line IERS finals2000A.all snippet (cols 8..15 = MJD, cols 59..68 = UT1-UTC)
        let sample = "\
26 1 1 61041.00 I  0.100000 0.000100  0.300000 0.000100  I  0.0640000 0.0000100
26 1 2 61042.00 I  0.100000 0.000100  0.300000 0.000100  I  0.0620000 0.0000100
";
        let prov = IersBulletinADeltaT::from_finals2000a_str(sample).unwrap();
        // Midpoint MJD 61041.5 -> UT1-UTC = 0.063 -> DT = 32.184 + 37.0 - 0.063 = 69.121
        let dt = prov.delta_t(JulianDay(61041.5 + 2_400_000.5)).0;
        assert!((dt - 69.121).abs() < 1e-6, "got {dt}");
    }
}
