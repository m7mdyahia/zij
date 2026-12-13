//! Ultra-fast 1°-resolution (`360x120`) `rayon`-parallelized Crescent Visibility World Map generator.
//!
//! Precomputes a 72-hour, 15-minute geocentric Sun/Moon/GAST lookup table once per map request
//! (with Catmull-Rom cubic interpolation), then evaluates all 43,200 `(lat, lon)` cells in parallel
//! using `zij-core`'s exact topocentric geometry and criterion evaluators (`Odeh`, `Yallop`, `SAAO`,
//! `MABIMS`, `Umm al-Qura`). Outputs both discrete zone codes and continuous `metrics`/`feasibility`
//! fields for smooth anti-aliased sub-pixel contour rendering.

use crate::data_manager::AppState;
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;
use std::time::Instant;
use tauri::State;
use zij_core::events::phases::{find_lunar_phase_near, LunarPhaseKind, PhaseFrame};
use zij_core::events::rise_set::BodyKind;
use zij_core::events::solver::apparent_equatorial;
use zij_core::frames::{equatorial_to_ecliptic, gast_iau2006, mean_obliquity_iau2006, EquatorialCoords};
use zij_core::hilal::criteria::{
    evaluate_mabims, evaluate_odeh, evaluate_saao, evaluate_umm_al_qura, evaluate_yallop,
    saao_dalt_thresholds, VisibilityCategory, VisibilityCriterion,
};
use zij_core::hilal::CrescentKind;
use zij_core::refraction::{BennettSaemundssonRefraction, GeometricRefraction, RefractionModel};
use zij_core::time::{CalendarDate, TimeInstant};
use zij_core::topocentric::{
    equatorial_to_horizontal, geocentric_to_topocentric_equatorial, moon_semi_diameter,
};
use zij_core::units::{JulianDay, ObserverLocation, Radians};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FastWorldMapRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub waxing: bool,
    pub criterion: String,
    pub width: usize,
    pub height: usize,
    pub delta_t_model: Option<String>,
    #[serde(default)]
    pub atmosphere_enabled: Option<bool>,
}

/// Compact flat-array world map payload for fast IPC & smooth sub-pixel contour rendering.
/// Zone codes: `0=Impossible, 1=NotVisible, 2=OpticalAidOnly, 3=OpticalOrNakedEye, 4=NakedEyePerfect, 5=EasilyNakedEye, 6=Unknown`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FastWorldMapResponse {
    pub width: usize,
    pub height: usize,
    pub criterion: String,
    pub kind: String,
    pub zones: Vec<u8>,
    /// Continuous criterion metric (`V` for Odeh, `q` for Yallop, etc.); `< -9000` means Unknown.
    pub metrics: Vec<f32>,
    /// Continuous optical margin for SAAO (`arcv - optical_thresh`); mirrors `metrics` for other criteria.
    pub aux_metrics: Vec<f32>,
    /// Continuous lag/age feasibility margin in minutes (`> 0` feasible, `<= 0` Impossible, `< -9000` Unknown).
    pub feasibility: Vec<f32>,
    pub compute_ms: u64,
}

#[derive(Clone, Copy)]
struct EphemSample {
    gast: f64,
    sun_ra: f64,
    sun_dec: f64,
    sun_dist: f64,
    moon_ra: f64,
    moon_dec: f64,
    moon_dist: f64,
}

struct EphemTable {
    jd0: f64,
    step_days: f64,
    samples: Vec<EphemSample>,
}

impl EphemTable {
    #[inline]
    fn wrap_pi(mut d: f64) -> f64 {
        d = d.rem_euclid(2.0 * PI);
        if d > PI {
            d -= 2.0 * PI;
        }
        d
    }

    #[inline]
    fn catmull_rom(y0: f64, y1: f64, y2: f64, y3: f64, f: f64) -> f64 {
        let f2 = f * f;
        let f3 = f2 * f;
        0.5 * ((2.0 * y1)
            + (-y0 + y2) * f
            + (2.0 * y0 - 5.0 * y1 + 4.0 * y2 - y3) * f2
            + (-y0 + 3.0 * y1 - 3.0 * y2 + y3) * f3)
    }

    #[inline]
    fn catmull_angle(a0: f64, a1: f64, a2: f64, a3: f64, f: f64) -> f64 {
        let y0 = a1 + Self::wrap_pi(a0 - a1);
        let y1 = a1;
        let y2 = a1 + Self::wrap_pi(a2 - a1);
        let y3 = y2 + Self::wrap_pi(a3 - a2);
        Self::catmull_rom(y0, y1, y2, y3, f).rem_euclid(2.0 * PI)
    }

    fn eval(&self, jd_ut: f64) -> (Radians, EquatorialCoords, EquatorialCoords) {
        let max_idx = self.samples.len() - 2;
        let u = ((jd_ut - self.jd0) / self.step_days).clamp(0.0, max_idx as f64);
        let i1 = (u.floor() as usize).min(max_idx);
        let f = u - (i1 as f64);
        let i0 = i1.saturating_sub(1);
        let i2 = i1 + 1;
        let i3 = (i1 + 2).min(self.samples.len() - 1);

        let s0 = self.samples[i0];
        let s1 = self.samples[i1];
        let s2 = self.samples[i2];
        let s3 = self.samples[i3];

        let gast = Self::catmull_angle(s0.gast, s1.gast, s2.gast, s3.gast, f);
        let sun = EquatorialCoords {
            ra: Radians(Self::catmull_angle(s0.sun_ra, s1.sun_ra, s2.sun_ra, s3.sun_ra, f)),
            dec: Radians(Self::catmull_rom(s0.sun_dec, s1.sun_dec, s2.sun_dec, s3.sun_dec, f)),
            distance_km: Self::catmull_rom(s0.sun_dist, s1.sun_dist, s2.sun_dist, s3.sun_dist, f),
        };
        let moon = EquatorialCoords {
            ra: Radians(Self::catmull_angle(
                s0.moon_ra,
                s1.moon_ra,
                s2.moon_ra,
                s3.moon_ra,
                f,
            )),
            dec: Radians(Self::catmull_rom(
                s0.moon_dec,
                s1.moon_dec,
                s2.moon_dec,
                s3.moon_dec,
                f,
            )),
            distance_km: Self::catmull_rom(
                s0.moon_dist,
                s1.moon_dist,
                s2.moon_dist,
                s3.moon_dist,
                f,
            ),
        };
        (Radians(gast), sun, moon)
    }
}

fn encode_zone(cat: VisibilityCategory) -> u8 {
    match cat {
        VisibilityCategory::Impossible => 0,
        VisibilityCategory::NotVisible => 1,
        VisibilityCategory::OpticalAidOnly => 2,
        VisibilityCategory::OpticalOrNakedEye => 3,
        VisibilityCategory::NakedEyePerfect => 4,
        VisibilityCategory::EasilyNakedEye => 5,
        VisibilityCategory::Unknown => 6,
    }
}

/// Finds the first downward (`is_set = true`) or upward (`is_set = false`) horizon crossing
/// of Sun or Moon within `[jd_start, jd_start + 1.0]` using 30-min scan + high-precision secant/bisection.
fn find_event(
    table: &EphemTable,
    obs: &ObserverLocation,
    jd_start: f64,
    is_moon: bool,
    is_set: bool,
    atmosphere_enabled: bool,
) -> Option<f64> {
    let target_alt = if atmosphere_enabled {
        if is_moon {
            (-34.0 / 60.0_f64).to_radians()
        } else {
            (-50.0 / 60.0_f64).to_radians()
        }
    } else if is_moon {
        0.0
    } else {
        (-16.0 / 60.0_f64).to_radians()
    };

    let eval_f = |jd: f64| -> f64 {
        let (gast, sun_geo, moon_geo) = table.eval(jd);
        let geo = if is_moon { moon_geo } else { sun_geo };
        let topo = geocentric_to_topocentric_equatorial(geo, gast, obs);
        let hz = equatorial_to_horizontal(topo, gast, obs);
        let adj = if is_moon {
            let sd = moon_semi_diameter(topo.distance_km).0;
            target_alt - sd
        } else {
            target_alt
        };
        hz.altitude.0 - adj
    };

    let mut prev_t = jd_start;
    let mut prev_f = eval_f(prev_t);
    for h in 1..=48 {
        let t = jd_start + (h as f64) / 48.0;
        let f = eval_f(t);
        let crossed = if is_set {
            prev_f >= 0.0 && f < 0.0
        } else {
            prev_f <= 0.0 && f > 0.0
        };
        if crossed {
            let (mut a, mut fa) = (prev_t, prev_f);
            let (mut b, mut fb) = (t, f);
            for _ in 0..14 {
                let mid = if (fb - fa).abs() > 1e-12 {
                    let s = a - fa * (b - a) / (fb - fa);
                    if s > a && s < b { s } else { 0.5 * (a + b) }
                } else {
                    0.5 * (a + b)
                };
                let fm = eval_f(mid);
                if (fa >= 0.0) == (fm >= 0.0) {
                    a = mid;
                    fa = fm;
                } else {
                    b = mid;
                    fb = fm;
                }
                if (b - a) < 1e-8 {
                    break;
                }
            }
            return Some(0.5 * (a + b));
        }
        prev_t = t;
        prev_f = f;
    }
    None
}

#[tauri::command]
pub async fn compute_hilal_world_map_cmd(
    req: FastWorldMapRequest,
    state: State<'_, AppState>,
) -> Result<FastWorldMapResponse, String> {
    let date = CalendarDate::new(req.year, req.month, req.day, 0.0).map_err(|e| e.to_string())?;
    let (eph, dt_provider) = state.snapshot_providers(req.delta_t_model.as_deref());

    tokio::task::spawn_blocking(move || {
        let t0 = Instant::now();
        let kind = if req.waxing {
            CrescentKind::WaxingNewEvening
        } else {
            CrescentKind::WaningOldMorning
        };
        let criterion = match req.criterion.as_str() {
            "Yallop" => VisibilityCriterion::Yallop,
            "SAAO" => VisibilityCriterion::Saao,
            "MABIMS" => VisibilityCriterion::Mabims,
            "UmmAlQura" => VisibilityCriterion::UmmAlQura,
            _ => VisibilityCriterion::Odeh,
        };

        let jd_mid = CalendarDate::new(date.year, date.month, date.day, 12.0)
            .map_err(|e| e.to_string())?
            .to_jd();

        // 1. Geocentric New Moon conjunction computed ONCE
        let conj = find_lunar_phase_near(
            jd_mid,
            LunarPhaseKind::NewMoon,
            &PhaseFrame::Geocentric,
            eph.as_ref(),
            dt_provider.as_ref(),
        )
        .map_err(|e| e.to_string())?;
        let conj_jd_ut = conj.jd_ut.0;
        let eps_mid = mean_obliquity_iau2006(jd_mid);

        // 2. Precompute 72h 15-min geocentric ephemeris table (289 points) so -180..+180 has zero cutoff
        let jd0 = date.to_jd().0 - 1.0; // -24h before UTC midnight
        let step_days = 0.25 / 24.0; // 15 minutes
        let n_samples = 289;
        let mut samples = Vec::with_capacity(n_samples);
        for i in 0..n_samples {
            let jd_ut = jd0 + (i as f64) * step_days;
            let inst = TimeInstant::from_ut1(JulianDay(jd_ut), dt_provider.as_ref());
            let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt).0;
            let sun = apparent_equatorial(eph.as_ref(), BodyKind::Sun, inst.jd_tt)
                .map_err(|e| e.to_string())?;
            let moon = apparent_equatorial(eph.as_ref(), BodyKind::Moon, inst.jd_tt)
                .map_err(|e| e.to_string())?;
            samples.push(EphemSample {
                gast,
                sun_ra: sun.ra.0,
                sun_dec: sun.dec.0,
                sun_dist: sun.distance_km,
                moon_ra: moon.ra.0,
                moon_dec: moon.dec.0,
                moon_dist: moon.distance_km,
            });
        }
        let table = EphemTable {
            jd0,
            step_days,
            samples,
        };

        let width = req.width.clamp(36, 360);
        let height = req.height.clamp(18, 120);
        let is_set = matches!(kind, CrescentKind::WaxingNewEvening);
        let atmosphere_enabled = req.atmosphere_enabled.unwrap_or(true);
        let base_utc_midnight = date.to_jd().0;

        type MapRow = (Vec<u8>, Vec<f32>, Vec<f32>, Vec<f32>);

        // 3. Parallel evaluation across all rows (360x120 = 43,200 cells)
        let rows: Vec<MapRow> = (0..height)
            .into_par_iter()
            .map(|y| {
                let lat = 60.0 - ((y as f64) + 0.5) * 120.0 / (height as f64);
                let mut z_row = Vec::with_capacity(width);
                let mut m_row = Vec::with_capacity(width);
                let mut a_row = Vec::with_capacity(width);
                let mut f_row = Vec::with_capacity(width);

                for x in 0..width {
                    let lon = -180.0 + ((x as f64) + 0.5) * 360.0 / (width as f64);
                    let tz = lon / 15.0;
                    let obs = ObserverLocation::new(lat, lon, 0.0, tz).unwrap();
                    let local_midnight_jd_ut = base_utc_midnight - tz / 24.0;

                    let sun_ev =
                        find_event(&table, &obs, local_midnight_jd_ut, false, is_set, atmosphere_enabled);
                    let moon_ev =
                        find_event(&table, &obs, local_midnight_jd_ut, true, is_set, atmosphere_enabled);

                    let (zone, metric, aux, feas) = match (sun_ev, moon_ev) {
                        (Some(s_jd), Some(m_jd)) => {
                            let lag_days = if is_set { m_jd - s_jd } else { s_jd - m_jd };
                            let lag_min = lag_days * 1440.0;
                            let geo_age_min = if is_set {
                                (s_jd - conj_jd_ut) * 1440.0
                            } else {
                                (conj_jd_ut - s_jd) * 1440.0
                            };

                            // Sunset (or Sunrise) topocentric geometry for MABIMS & SAAO (Caldwell & Laney 2001)
                            let (gast_ss, sun_geo_ss, moon_geo_ss) = table.eval(s_jd);
                            let sun_topo_ss =
                                geocentric_to_topocentric_equatorial(sun_geo_ss, gast_ss, &obs);
                            let moon_topo_ss =
                                geocentric_to_topocentric_equatorial(moon_geo_ss, gast_ss, &obs);
                            let sun_hz_ss = equatorial_to_horizontal(sun_topo_ss, gast_ss, &obs);
                            let moon_hz_ss = equatorial_to_horizontal(moon_topo_ss, gast_ss, &obs);
                            let sunset_moon_alt_deg = moon_hz_ss.altitude.to_degrees().0;
                            let ss_app_moon_alt_deg = if atmosphere_enabled {
                                BennettSaemundssonRefraction
                                    .geometric_to_apparent(moon_hz_ss.altitude, &obs)
                                    .to_degrees()
                                    .0
                            } else {
                                GeometricRefraction
                                    .geometric_to_apparent(moon_hz_ss.altitude, &obs)
                                    .to_degrees()
                                    .0
                            };
                            let ss_sd_deg =
                                moon_semi_diameter(moon_topo_ss.distance_km).to_degrees().0;
                            let sunset_dalt_deg = ss_app_moon_alt_deg - ss_sd_deg;
                            let mut sunset_daz_deg = (moon_hz_ss.azimuth.0 - sun_hz_ss.azimuth.0)
                                .to_degrees()
                                .abs();
                            if sunset_daz_deg > 180.0 {
                                sunset_daz_deg = 360.0 - sunset_daz_deg;
                            }
                            let cos_arcl_ss = (sun_topo_ss.dec.0.sin() * moon_topo_ss.dec.0.sin()
                                + sun_topo_ss.dec.0.cos()
                                    * moon_topo_ss.dec.0.cos()
                                    * (sun_topo_ss.ra.0 - moon_topo_ss.ra.0).cos())
                            .clamp(-1.0, 1.0);
                            let sunset_arcl_deg = cos_arcl_ss.acos().to_degrees();

                            let sun_ecl_ss = equatorial_to_ecliptic(sun_topo_ss, eps_mid);
                            let moon_ecl_ss = equatorial_to_ecliptic(moon_topo_ss, eps_mid);
                            let mut d_lon_deg =
                                (moon_ecl_ss.lon.0 - sun_ecl_ss.lon.0).to_degrees().rem_euclid(360.0);
                            if d_lon_deg > 180.0 {
                                d_lon_deg -= 360.0;
                            }
                            let topo_age_min = if is_set {
                                d_lon_deg * (1440.0 / 12.190749)
                            } else {
                                -d_lon_deg * (1440.0 / 12.190749)
                            };

                            let feas = if matches!(criterion, VisibilityCriterion::UmmAlQura) {
                                lag_min.min(geo_age_min)
                            } else {
                                lag_min.min(topo_age_min)
                            };

                            let best_jd = if is_set {
                                s_jd + (4.0 / 9.0) * lag_days.max(0.0)
                            } else {
                                s_jd - (4.0 / 9.0) * lag_days.max(0.0)
                            };
                            let (gast, sun_geo, moon_geo) = table.eval(best_jd);
                            let sun_topo = geocentric_to_topocentric_equatorial(sun_geo, gast, &obs);
                            let moon_topo =
                                geocentric_to_topocentric_equatorial(moon_geo, gast, &obs);
                            let sun_hz = equatorial_to_horizontal(sun_topo, gast, &obs);
                            let moon_hz = equatorial_to_horizontal(moon_topo, gast, &obs);
                            let sun_geo_hz = equatorial_to_horizontal(sun_geo, gast, &obs);
                            let moon_geo_hz = equatorial_to_horizontal(moon_geo, gast, &obs);

                            let arcv = (moon_hz.altitude.0 - sun_hz.altitude.0).to_degrees();
                            let geo_arcv =
                                (moon_geo_hz.altitude.0 - sun_geo_hz.altitude.0).to_degrees();
                            let mut daz = (moon_hz.azimuth.0 - sun_hz.azimuth.0)
                                .to_degrees()
                                .abs();
                            if daz > 180.0 {
                                daz = 360.0 - daz;
                            }
                            let cos_arcl = (sun_topo.dec.0.sin() * moon_topo.dec.0.sin()
                                + sun_topo.dec.0.cos()
                                    * moon_topo.dec.0.cos()
                                    * (sun_topo.ra.0 - moon_topo.ra.0).cos())
                            .clamp(-1.0, 1.0);
                            let sd_arcmin =
                                moon_semi_diameter(moon_topo.distance_km).to_degrees().0 * 60.0;
                            let width_arcmin = sd_arcmin * (1.0 - cos_arcl);

                            let (verdict, aux_m) = match criterion {
                                VisibilityCriterion::Odeh => {
                                    let v = evaluate_odeh(arcv, width_arcmin);
                                    (v, v.metric)
                                }
                                VisibilityCriterion::Yallop => {
                                    // Yallop (1997): geocentric ARCV with topocentric W'
                                    let v = evaluate_yallop(geo_arcv, width_arcmin);
                                    (v, v.metric)
                                }
                                VisibilityCriterion::Saao => {
                                    let v = evaluate_saao(sunset_dalt_deg, sunset_daz_deg);
                                    let (_, opt_thresh) = saao_dalt_thresholds(sunset_daz_deg);
                                    (v, sunset_dalt_deg - opt_thresh)
                                }
                                VisibilityCriterion::Mabims => {
                                    // Neo-MABIMS (2021): evaluated at Sunset
                                    let v = evaluate_mabims(sunset_moon_alt_deg, sunset_arcl_deg);
                                    (v, v.metric)
                                }
                                VisibilityCriterion::UmmAlQura => {
                                    let v = evaluate_umm_al_qura(geo_age_min / 60.0, lag_min);
                                    (v, v.metric)
                                }
                            };

                            let zone_cat = if feas <= 0.0 {
                                VisibilityCategory::Impossible
                            } else {
                                verdict.category
                            };
                            (zone_cat, verdict.metric as f32, aux_m as f32, feas as f32)
                        }
                        _ => (VisibilityCategory::Unknown, -9999.0_f32, -9999.0_f32, -9999.0_f32),
                    };

                    z_row.push(encode_zone(zone));
                    m_row.push(metric);
                    a_row.push(aux);
                    f_row.push(feas);
                }
                (z_row, m_row, a_row, f_row)
            })
            .collect();

        let total = width * height;
        let mut zones = Vec::with_capacity(total);
        let mut metrics = Vec::with_capacity(total);
        let mut aux_metrics = Vec::with_capacity(total);
        let mut feasibility = Vec::with_capacity(total);
        for (zr, mr, ar, fr) in rows {
            zones.extend(zr);
            metrics.extend(mr);
            aux_metrics.extend(ar);
            feasibility.extend(fr);
        }

        Ok(FastWorldMapResponse {
            width,
            height,
            criterion: format!("{criterion:?}"),
            kind: format!("{kind:?}"),
            zones,
            metrics,
            aux_metrics,
            feasibility,
            compute_ms: t0.elapsed().as_millis() as u64,
        })
    })
    .await
    .map_err(|e| format!("World map task panicked: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use zij_core::ephemeris::AnalyticEphemeris;
    use zij_core::time::EspenakMeeusDeltaT;

    #[test]
    fn benchmark_fast_world_map_360x120() {
        let t0 = Instant::now();
        let date = CalendarDate::new(2027, 3, 8, 0.0).unwrap();
        let eph: Arc<dyn zij_core::ephemeris::EphemerisProvider> = Arc::new(AnalyticEphemeris);
        let dt_provider: Arc<dyn zij_core::time::DeltaTProvider> = Arc::new(EspenakMeeusDeltaT);

        let jd_mid = CalendarDate::new(2027, 3, 8, 12.0).unwrap().to_jd();
        let conj = find_lunar_phase_near(
            jd_mid,
            LunarPhaseKind::NewMoon,
            &PhaseFrame::Geocentric,
            eph.as_ref(),
            dt_provider.as_ref(),
        )
        .unwrap();
        let conj_jd_ut = conj.jd_ut.0;

        let jd0 = date.to_jd().0 - 1.0;
        let step_days = 0.25 / 24.0;
        let mut samples = Vec::with_capacity(289);
        for i in 0..289 {
            let jd_ut = jd0 + (i as f64) * step_days;
            let inst = TimeInstant::from_ut1(JulianDay(jd_ut), dt_provider.as_ref());
            let gast = gast_iau2006(inst.jd_ut1, inst.jd_tt).0;
            let sun = apparent_equatorial(eph.as_ref(), BodyKind::Sun, inst.jd_tt).unwrap();
            let moon = apparent_equatorial(eph.as_ref(), BodyKind::Moon, inst.jd_tt).unwrap();
            samples.push(EphemSample {
                gast,
                sun_ra: sun.ra.0,
                sun_dec: sun.dec.0,
                sun_dist: sun.distance_km,
                moon_ra: moon.ra.0,
                moon_dec: moon.dec.0,
                moon_dist: moon.distance_km,
            });
        }
        let table = EphemTable { jd0, step_days, samples };
        let width = 360usize;
        let height = 120usize;
        let base_utc_midnight = date.to_jd().0;

        let valid_count: usize = (0..height)
            .into_par_iter()
            .map(|y| {
                let lat = 60.0 - ((y as f64) + 0.5) * 120.0 / (height as f64);
                let mut count = 0usize;
                for x in 0..width {
                    let lon = -180.0 + ((x as f64) + 0.5) * 360.0 / (width as f64);
                    let tz = lon / 15.0;
                    let obs = ObserverLocation::new(lat, lon, 0.0, tz).unwrap();
                    let local_midnight = base_utc_midnight - tz / 24.0;
                    if let (Some(s_jd), Some(m_jd)) = (
                        find_event(&table, &obs, local_midnight, false, true, true),
                        find_event(&table, &obs, local_midnight, true, true, true),
                    ) {
                        let lag = m_jd - s_jd;
                        if lag > 0.0 && conj_jd_ut <= s_jd {
                            count += 1;
                        }
                    }
                }
                count
            })
            .sum();

        let elapsed = t0.elapsed().as_millis();
        println!("360x120 (43,200 cells) parallel world map computed in {elapsed} ms (valid cells: {valid_count})");
        assert!(valid_count > 10_000, "expected substantial visible/valid region on 2027-03-08");
    }
}
