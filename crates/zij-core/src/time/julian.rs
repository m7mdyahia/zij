use crate::error::{Result, ZijError};
use crate::units::JulianDay;
use serde::{Deserialize, Serialize};

/// Civil calendar date with fractional UTC/local hour (proleptic Julian before 1582-10-15, Gregorian on/after).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct CalendarDate {
    /// Astronomical year numbering (`1 = 1 CE`, `0 = 1 BCE`, `-1 = 2 BCE`).
    pub year: i32,
    /// Month `1..=12`.
    pub month: u8,
    /// Day of month `1..=31`.
    pub day: u8,
    /// Fractional hour of day (`0.0..24.0`).
    pub hour: f64,
}

/// Returns the maximum valid day number for `(year, month)` in the proleptic Julian/Gregorian calendar.
fn max_days_in_month(year: i32, month: u8) -> u8 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            let is_leap = if year > 1582 {
                (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)
            } else {
                year.rem_euclid(4) == 0
            };
            if is_leap { 29 } else { 28 }
        }
        _ => 0,
    }
}

impl CalendarDate {
    pub fn new(year: i32, month: u8, day: u8, hour: f64) -> Result<Self> {
        let max_d = max_days_in_month(year, month);
        if max_d == 0 || day < 1 || day > max_d || !hour.is_finite() || !(0.0..=24.0).contains(&hour)
        {
            return Err(ZijError::InvalidDate { year, month, day });
        }
        Ok(Self {
            year,
            month,
            day,
            hour,
        })
    }

    pub fn from_ymd_hms(year: i32, month: u8, day: u8, h: u8, m: u8, s: f64) -> Result<Self> {
        let hour = (h as f64) + (m as f64) / 60.0 + s / 3600.0;
        Self::new(year, month, day, hour)
    }

    pub fn to_jd(self) -> JulianDay {
        calendar_to_jd(self)
    }
}

/// Converts a Gregorian/Julian calendar date to Julian Day (Meeus, Chapter 7).
///
/// Dates on or after 1582-10-15 use the Gregorian calendar; earlier dates use the Julian calendar.
pub fn calendar_to_jd(date: CalendarDate) -> JulianDay {
    let d = (date.day as f64) + date.hour / 24.0;
    let (y, m) = if date.month <= 2 {
        ((date.year - 1) as f64, (date.month + 12) as f64)
    } else {
        (date.year as f64, date.month as f64)
    };

    let is_gregorian = date.year > 1582
        || (date.year == 1582 && date.month > 10)
        || (date.year == 1582 && date.month == 10 && date.day >= 15);

    let b = if is_gregorian {
        let a = (y / 100.0).floor();
        2.0 - a + (a / 4.0).floor()
    } else {
        0.0
    };

    let jd = (365.25 * (y + 4716.0)).floor() + (30.6001 * (m + 1.0)).floor() + d + b - 1524.5;
    JulianDay(jd)
}

/// Converts a Julian Day to a Gregorian/Julian calendar date (Meeus, Chapter 7).
pub fn jd_to_calendar(jd: JulianDay) -> CalendarDate {
    let jd_plus = jd.0 + 0.5;
    let z = jd_plus.floor();
    let f = jd_plus - z;

    let a = if z < 2_299_161.0 {
        z
    } else {
        let alpha = ((z - 1_867_216.25) / 36_524.25).floor();
        z + 1.0 + alpha - (alpha / 4.0).floor()
    };

    let b = a + 1524.0;
    let c = ((b - 122.1) / 365.25).floor();
    let d = (365.25 * c).floor();
    let e = ((b - d) / 30.6001).floor();

    let day_frac = b - d - (30.6001 * e).floor() + f;
    let day = day_frac.floor() as u8;
    let hour = (day_frac - (day as f64)) * 24.0;

    let month = if e < 14.0 { (e - 1.0) as u8 } else { (e - 13.0) as u8 };
    let year = if month > 2 { (c - 4716.0) as i32 } else { (c - 4715.0) as i32 };

    CalendarDate {
        year,
        month,
        day,
        hour,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn j2000_roundtrip() {
        let d = CalendarDate::new(2000, 1, 1, 12.0).unwrap();
        let jd = calendar_to_jd(d);
        assert!((jd.0 - 2_451_545.0).abs() < 1e-12);
        let back = jd_to_calendar(jd);
        assert_eq!(back.year, 2000);
        assert_eq!(back.month, 1);
        assert_eq!(back.day, 1);
        assert!((back.hour - 12.0).abs() < 1e-9);
    }

    #[test]
    fn meeus_ch7_examples() {
        // 1957-10-04.81 -> 2436116.31
        let sputnik = CalendarDate::new(1957, 10, 4, 0.81 * 24.0).unwrap();
        assert!((calendar_to_jd(sputnik).0 - 2_436_116.31).abs() < 1e-9);

        // 333-01-27 12:00 (Julian) -> 1842713.0
        let jul = CalendarDate::new(333, 1, 27, 12.0).unwrap();
        assert!((calendar_to_jd(jul).0 - 1_842_713.0).abs() < 1e-9);
    }
}
