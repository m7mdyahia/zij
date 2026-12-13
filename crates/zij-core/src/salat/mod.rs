//! Islamic Prayer Times solver (`salat`) with full explainable calculation traces.

pub mod city_shift;
pub mod high_lat;
pub mod presets;

use crate::ephemeris::EphemerisProvider;
use crate::error::{Result, ZijError};
use crate::events::rise_set::{
    compute_rise_transit_set, compute_rise_transit_set_window, BodyKind, EventStatus,
    RiseTransitSetOptions,
};
use crate::events::solver::{apparent_equatorial, brent_root};
use crate::frames::gast_iau2006;
use crate::hijri::{gregorian_to_hijri, HijriCalendarMethod};
use crate::refraction::RefractionModel;
use crate::salat::city_shift::shifted_observer;
use crate::salat::high_lat::{resolve_night_fraction_fallback, HighLatitudeMethod};
use crate::time::{CalendarDate, DeltaTProvider, TimeInstant};
use crate::topocentric::{equatorial_to_horizontal, geocentric_to_topocentric_equatorial};
use crate::trace::{ExplainableResult, ModelProvenance, TraceStep};
use crate::units::{Degrees, JulianDay, ObserverLocation, Radians};
use serde::{Deserialize, Serialize};

pub use presets::{AsrMadhab, PrayerOffsets, SalatConfig, SalatConvention};

/// Daily Islamic prayer times in fractional local hours `[0, 24)`.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct PrayerTimes {
    pub fajr: EventStatus<f64>,
    pub shurooq: EventStatus<f64>,
    pub dhuhr: EventStatus<f64>,
    pub asr: EventStatus<f64>,
    pub maghrib: EventStatus<f64>,
    pub isha: EventStatus<f64>,
    pub high_latitude_fallback_applied: bool,
}

/// Formats fractional local hours as `HH:MM` using `Accurate Times` `29.5 s` rounding rule
/// (or exact nearest-minute rounding).
pub fn format_hh_mm(local_hours: f64) -> String {
    let total_sec = local_hours.rem_euclid(24.0) * 3600.0;
    let total_min = ((total_sec + 30.5) / 60.0).floor() as u32 % (24 * 60);
    format!("{:02}:{:02}", total_min / 60, total_min % 60)
}

/// Formats fractional local hours as `HH:MM:SS`.
pub fn format_hh_mm_ss(local_hours: f64) -> String {
    let total_sec = (local_hours.rem_euclid(24.0) * 3600.0).round() as u32 % 86_400;
    let h = total_sec / 3600;
    let m = (total_sec % 3600) / 60;
    let s = total_sec % 60;
    format!("{h:02}:{m:02}:{s:02}")
}

/// Computes the six daily Islamic prayer times with full physical provenance & trace.
pub fn compute_prayer_times(
    date: CalendarDate,
    observer: &ObserverLocation,
    config: SalatConfig,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<ExplainableResult<PrayerTimes>> {
    let (morning_obs, morning_shift_deg) = shifted_observer(observer, true);
    let (evening_obs, evening_shift_deg) = shifted_observer(observer, false);

    let (fajr_angle, isha_angle, mut isha_fixed_min) = config.convention.parameters();
    let maghrib_angle = config.convention.maghrib_angle_deg();

    // Umm al-Qura adds +30 min (total 120 min after Maghrib) during Ramadan
    if matches!(config.convention, SalatConvention::UmmAlQura) {
        if let Ok(hijri) = gregorian_to_hijri(
            date.year,
            date.month,
            date.day,
            HijriCalendarMethod::UmmAlQura,
            observer,
            ephemeris,
            delta_t,
            refraction,
        ) {
            if hijri.hijri.month == 9 {
                isha_fixed_min = Some(120.0);
            }
        }
    }

    // 1. Sunrise (Shurooq) on morning-shifted observer
    let rise_opts = RiseTransitSetOptions {
        target_altitude: None,
        apply_elevation_dip: config.elevation_affects_rise_set,
        legacy_dip_formula: config.legacy_dip_formula,
    };
    let sun_morning = compute_rise_transit_set(
        date,
        BodyKind::Sun,
        &morning_obs,
        ephemeris,
        delta_t,
        refraction,
        rise_opts,
    )?;

    // 2. Dhuhr (Solar Transit) and Sunset / Maghrib on evening-shifted observer
    let sun_evening = if morning_shift_deg == evening_shift_deg {
        sun_morning
    } else {
        compute_rise_transit_set(
            date,
            BodyKind::Sun,
            &evening_obs,
            ephemeris,
            delta_t,
            refraction,
            rise_opts,
        )?
    };
    let maghrib_status = if let Some(m_angle) = maghrib_angle {
        compute_rise_transit_set(
            date,
            BodyKind::Sun,
            &evening_obs,
            ephemeris,
            delta_t,
            refraction,
            RiseTransitSetOptions {
                target_altitude: Some(Degrees(-m_angle).to_radians()),
                apply_elevation_dip: config.elevation_affects_twilight,
                legacy_dip_formula: config.legacy_dip_formula,
            },
        )?
        .set_local_hours
    } else {
        sun_evening.set_local_hours
    };

    // 3. Fajr twilight on morning-shifted observer
    let fajr_rts = compute_rise_transit_set(
        date,
        BodyKind::Sun,
        &morning_obs,
        ephemeris,
        delta_t,
        refraction,
        RiseTransitSetOptions {
            target_altitude: Some(Degrees(-fajr_angle).to_radians()),
            apply_elevation_dip: config.elevation_affects_twilight,
            legacy_dip_formula: config.legacy_dip_formula,
        },
    )?;

    // 4. Isha twilight (or fixed minutes after Maghrib for Umm al-Qura).
    // Search [12h, 36h] local time so post-midnight evening twilight belongs to tonight rather than last night.
    let mut isha_status = if let Some(mins) = isha_fixed_min {
        match maghrib_status {
            EventStatus::Occurred(m) => EventStatus::Occurred((m + mins / 60.0).rem_euclid(24.0)),
            other => other,
        }
    } else {
        compute_rise_transit_set_window(
            date,
            BodyKind::Sun,
            &evening_obs,
            ephemeris,
            delta_t,
            refraction,
            RiseTransitSetOptions {
                target_altitude: Some(Degrees(-isha_angle).to_radians()),
                apply_elevation_dip: config.elevation_affects_twilight,
                legacy_dip_formula: config.legacy_dip_formula,
            },
            12.0,
            36.0,
        )?
        .set_local_hours
    };

    let mut fajr_status = fajr_rts.rise_local_hours;
    let mut hl_applied = false;

    // 5. High-latitude fallback when Fajr/Isha is missing or exceeds night-fraction cap
    if config.high_latitude != HighLatitudeMethod::None {
        match config.high_latitude {
            HighLatitudeMethod::NearestLatitudeMwl2009 { reference_lat_deg } => {
                let obs_abs_lat = observer.latitude.0.abs();
                let ref_abs_lat = reference_lat_deg.abs();

                // Compute reference night & twilight ratios at ±reference_lat_deg (48° MWL 2009),
                // falling back to Angle-Based proportions if 48° itself enters persistent twilight
                // (e.g. Egyptian 19.5° near June solstice).
                let need_check = fajr_status.occurred().is_none()
                    || (isha_status.occurred().is_none() && isha_fixed_min.is_none())
                    || obs_abs_lat > ref_abs_lat;

                if need_check {
                    let sign = if observer.latitude.0 >= 0.0 { 1.0 } else { -1.0 };
                    let mut ref_m = morning_obs.clone();
                    ref_m.latitude = Degrees(sign * ref_abs_lat);
                    let mut ref_e = evening_obs.clone();
                    ref_e.latitude = Degrees(sign * ref_abs_lat);

                    let ref_sun_m = compute_rise_transit_set(
                        date,
                        BodyKind::Sun,
                        &ref_m,
                        ephemeris,
                        delta_t,
                        refraction,
                        RiseTransitSetOptions {
                            target_altitude: None,
                            apply_elevation_dip: false,
                            legacy_dip_formula: config.legacy_dip_formula,
                        },
                    )?;
                    let ref_sun_e = compute_rise_transit_set(
                        date,
                        BodyKind::Sun,
                        &ref_e,
                        ephemeris,
                        delta_t,
                        refraction,
                        RiseTransitSetOptions {
                            target_altitude: None,
                            apply_elevation_dip: false,
                            legacy_dip_formula: config.legacy_dip_formula,
                        },
                    )?;

                    let night_48 = match (
                        ref_sun_m.rise_local_hours.occurred(),
                        ref_sun_e.set_local_hours.occurred(),
                    ) {
                        (Some(s48), Some(m48)) => Some(((s48, m48), (s48 + 24.0 - m48).rem_euclid(24.0))),
                        _ => None,
                    };

                    let rf = compute_rise_transit_set(
                        date,
                        BodyKind::Sun,
                        &ref_m,
                        ephemeris,
                        delta_t,
                        refraction,
                        RiseTransitSetOptions {
                            target_altitude: Some(Degrees(-fajr_angle).to_radians()),
                            apply_elevation_dip: config.elevation_affects_twilight,
                            legacy_dip_formula: config.legacy_dip_formula,
                        },
                    )?;
                    let ri = compute_rise_transit_set_window(
                        date,
                        BodyKind::Sun,
                        &ref_e,
                        ephemeris,
                        delta_t,
                        refraction,
                        RiseTransitSetOptions {
                            target_altitude: Some(Degrees(-isha_angle).to_radians()),
                            apply_elevation_dip: config.elevation_affects_twilight,
                            legacy_dip_formula: config.legacy_dip_formula,
                        },
                        12.0,
                        36.0,
                    )?;

                    let r_fajr = match (night_48, rf.rise_local_hours.occurred()) {
                        (Some(((s48, _), n48)), Some(f48)) if n48 > 0.1 => {
                            ((s48 + 24.0 - f48).rem_euclid(24.0) / n48).clamp(0.05, 0.48)
                        }
                        _ => (fajr_angle / 60.0).clamp(0.05, 0.48),
                    };
                    let r_isha = match (night_48, ri.set_local_hours.occurred()) {
                        (Some(((_, m48), n48)), Some(i48)) if n48 > 0.1 => {
                            ((i48 + 24.0 - m48).rem_euclid(24.0) / n48).clamp(0.05, 0.48)
                        }
                        _ => (isha_angle / 60.0).clamp(0.05, 0.48),
                    };

                    match (
                        sun_morning.rise_local_hours.occurred(),
                        sun_evening.set_local_hours.occurred(),
                    ) {
                        (Some(sh), Some(mg)) => {
                            let local_night = (sh + 24.0 - mg).rem_euclid(24.0);
                            if local_night > 0.0 && local_night < 24.0 {
                                let cand_fajr = (sh - local_night * r_fajr).rem_euclid(24.0);
                                let cap_before = local_night * r_fajr;
                                match fajr_status.occurred() {
                                    None => {
                                        fajr_status = EventStatus::Occurred(cand_fajr);
                                        hl_applied = true;
                                    }
                                    Some(f_h) if obs_abs_lat > ref_abs_lat && local_night < 12.0 => {
                                        let before_sh = (sh + 24.0 - f_h).rem_euclid(24.0);
                                        if before_sh < local_night && before_sh > cap_before + 1e-6 {
                                            fajr_status = EventStatus::Occurred(cand_fajr);
                                            hl_applied = true;
                                        }
                                    }
                                    _ => {}
                                }

                                if isha_fixed_min.is_none() {
                                    let cand_isha = (mg + local_night * r_isha).rem_euclid(24.0);
                                    let cap_after = local_night * r_isha;
                                    match isha_status.occurred() {
                                        None => {
                                            isha_status = EventStatus::Occurred(cand_isha);
                                            hl_applied = true;
                                        }
                                        Some(i_h) if obs_abs_lat > ref_abs_lat && local_night < 12.0 => {
                                            let after_mg = (i_h + 24.0 - mg).rem_euclid(24.0);
                                            if after_mg < local_night && after_mg > cap_after + 1e-6 {
                                                isha_status = EventStatus::Occurred(cand_isha);
                                                hl_applied = true;
                                            }
                                        }
                                        _ => {}
                                    }
                                }
                            }
                        }
                        _ => {
                            // Extreme polar day/night where even Sunrise/Sunset does not occur:
                            // anchor a virtual night of 48° duration around local solar midnight.
                            let dhuhr_anchor = sun_evening.transit_local_hours.occurred().unwrap_or(12.0);
                            let solar_midnight = (dhuhr_anchor + 12.0).rem_euclid(24.0);
                            let virtual_night = night_48.map(|(_, n)| n).unwrap_or(8.0).clamp(2.0, 12.0);
                            if fajr_status.occurred().is_none() {
                                let cand_fajr =
                                    (solar_midnight + virtual_night * (0.5 - r_fajr)).rem_euclid(24.0);
                                fajr_status = EventStatus::Occurred(cand_fajr);
                                hl_applied = true;
                            }
                            if isha_status.occurred().is_none() && isha_fixed_min.is_none() {
                                let cand_isha =
                                    (solar_midnight - virtual_night * (0.5 - r_isha)).rem_euclid(24.0);
                                isha_status = EventStatus::Occurred(cand_isha);
                                hl_applied = true;
                            }
                        }
                    }
                }
            }
            other => {
                if let (Some(sh), Some(mg)) = (
                    sun_morning.rise_local_hours.occurred(),
                    sun_evening.set_local_hours.occurred(),
                ) {
                    if let Some((f_cap, i_cap)) =
                        resolve_night_fraction_fallback(other, sh, mg, fajr_angle, isha_angle)
                    {
                        let night_h = (sh + 24.0 - mg).rem_euclid(24.0);
                        let cap_before_shurooq = (sh + 24.0 - f_cap).rem_euclid(24.0);
                        match fajr_status.occurred() {
                            None => {
                                fajr_status = EventStatus::Occurred(f_cap);
                                hl_applied = true;
                            }
                            Some(f_h) => {
                                let before_shurooq = (sh + 24.0 - f_h).rem_euclid(24.0);
                                if before_shurooq < night_h && before_shurooq > cap_before_shurooq {
                                    fajr_status = EventStatus::Occurred(f_cap);
                                    hl_applied = true;
                                }
                            }
                        }
                        if isha_fixed_min.is_none() {
                            let cap_after_maghrib = (i_cap + 24.0 - mg).rem_euclid(24.0);
                            match isha_status.occurred() {
                                None => {
                                    isha_status = EventStatus::Occurred(i_cap);
                                    hl_applied = true;
                                }
                                Some(i_h) => {
                                    let after_maghrib = (i_h + 24.0 - mg).rem_euclid(24.0);
                                    if after_maghrib < night_h && after_maghrib > cap_after_maghrib
                                    {
                                        isha_status = EventStatus::Occurred(i_cap);
                                        hl_applied = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 6. Asr prayer: shadow_factor + tan(|phi - dec_noon|), solved dynamically in the afternoon
    let (asr_status, asr_target_deg) = compute_asr(
        date,
        &evening_obs,
        sun_evening.transit_local_hours.occurred(),
        sun_evening.set_local_hours.occurred(),
        config.asr_madhab,
        ephemeris,
        delta_t,
        refraction,
    )?;

    // Apply manual minute offsets
    let apply_off = |st: EventStatus<f64>, min: f64| match st {
        EventStatus::Occurred(h) => EventStatus::Occurred((h + min / 60.0).rem_euclid(24.0)),
        other => other,
    };

    let prayers = PrayerTimes {
        fajr: apply_off(fajr_status, config.offsets.fajr_min),
        shurooq: apply_off(sun_morning.rise_local_hours, config.offsets.shurooq_min),
        dhuhr: apply_off(sun_evening.transit_local_hours, config.offsets.dhuhr_min),
        asr: apply_off(asr_status, config.offsets.asr_min),
        maghrib: apply_off(maghrib_status, config.offsets.maghrib_min),
        isha: apply_off(isha_status, config.offsets.isha_min),
        high_latitude_fallback_applied: hl_applied,
    };

    let noon_jd = CalendarDate::new(date.year, date.month, date.day, 12.0)?.to_jd();
    let dt_sec = delta_t.delta_t(noon_jd).0;
    let horiz_r_arcmin = refraction
        .refraction_from_apparent(Radians(0.0), observer)
        .to_degrees()
        .0
        * 60.0;

    let prov = ModelProvenance {
        ephemeris: ephemeris.name().to_string(),
        delta_t: delta_t.name().to_string(),
        frame: "IAU-2006-2000B-WGS84".to_string(),
        refraction: refraction.name().to_string(),
    };

    let mut trace = vec![
        TraceStep::new("delta_t_sec", "Delta T (TT - UT1)", dt_sec, "s").with_citation(delta_t.name()),
        TraceStep::new("horizon_refraction_arcmin", "Horizon Atmospheric Refraction", horiz_r_arcmin, "arcmin")
            .with_citation(refraction.name()),
        TraceStep::new("fajr_angle_deg", "Fajr Solar Depression Angle", fajr_angle, "deg"),
        TraceStep::new("isha_angle_deg", "Isha Solar Depression Angle", isha_angle, "deg"),
        TraceStep::new("asr_target_alt_deg", "Asr Target Solar Altitude", asr_target_deg, "deg"),
    ];
    if morning_shift_deg != 0.0 || evening_shift_deg != 0.0 {
        trace.push(TraceStep::new(
            "city_shift_morning_deg",
            "Morning Longitude Shift (City Diameter)",
            morning_shift_deg,
            "deg",
        ));
    }

    Ok(ExplainableResult::new(prayers, prov).with_trace(trace))
}

#[allow(clippy::too_many_arguments)]
fn compute_asr(
    date: CalendarDate,
    observer: &ObserverLocation,
    dhuhr_h: Option<f64>,
    maghrib_h: Option<f64>,
    madhab: AsrMadhab,
    ephemeris: &dyn EphemerisProvider,
    delta_t: &dyn DeltaTProvider,
    refraction: &dyn RefractionModel,
) -> Result<(EventStatus<f64>, f64)> {
    let Some(t_noon) = dhuhr_h else {
        return Ok((EventStatus::None, 0.0));
    };
    let midnight_local = CalendarDate::new(date.year, date.month, date.day, 0.0)?;
    let jd0_ut = JulianDay(midnight_local.to_jd().0 - observer.utc_offset_hours / 24.0);
    let phi = observer.latitude.to_radians().0;
    let k = madhab.shadow_factor();

    let eval_asr_diff = |local_h: f64| -> Result<(f64, f64)> {
        let jd_ut = JulianDay(jd0_ut.0 + local_h / 24.0);
        let inst = TimeInstant::from_ut1(jd_ut, delta_t);
        let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt);
        let geo = apparent_equatorial(ephemeris, BodyKind::Sun, inst.jd_tt)?;
        let topo = geocentric_to_topocentric_equatorial(geo, gast, observer);
        let hz = equatorial_to_horizontal(topo, gast, observer);
        let app_alt = refraction.geometric_to_apparent(hz.altitude, observer).0;

        // Target apparent altitude: arccot(k + tan(|phi - dec|))
        let target = (1.0 / (k + (phi - topo.dec.0).abs().tan())).atan();
        Ok((app_alt - target, target.to_degrees()))
    };

    let t_end = match maghrib_h {
        Some(m) if m < t_noon => m + 24.0,
        Some(m) => m,
        None => t_noon + 12.0,
    };
    let (v_start, target_deg) = eval_asr_diff(t_noon)?;
    let (v_end, _) = eval_asr_diff(t_end)?;
    if v_start >= 0.0 && v_end <= 0.0 {
        let mut eval_err: Option<ZijError> = None;
        let root = brent_root(
            |x| match eval_asr_diff(x) {
                Ok((d, _)) => d,
                Err(e) => {
                    if eval_err.is_none() {
                        eval_err = Some(e);
                    }
                    f64::NAN
                }
            },
            t_noon,
            t_end,
            1e-8,
            60,
        );
        if let Some(e) = eval_err {
            return Err(e);
        }
        if let Some(root) = root {
            return Ok((EventStatus::Occurred(root.rem_euclid(24.0)), target_deg));
        }
    }
    Ok((EventStatus::None, target_deg))
}
