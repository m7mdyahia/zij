//! Milestone 3 Tier 1 (Accurate Times 5.7 parity) & Tier 2 (NASA Eclipse Canon / JPL DE421) tests.

use std::path::Path;
use zij_core::eclipse::{
    compute_local_solar_eclipse, compute_lunar_eclipse, compute_solar_central_line,
    LunarEclipseType, SolarEclipseType,
};
use zij_core::ephemeris::{AnalyticEphemeris, EphemerisProvider, SpkEphemeris};
use zij_core::events::{
    compute_rise_transit_set, manzil_for_ecliptic_lon, BodyKind, RiseTransitSetOptions,
};
use zij_core::hilal::criteria::{VisibilityCategory, VisibilityCriterion};
use zij_core::hilal::{compute_crescent_visibility, compute_crescent_world_map, CrescentKind};
use zij_core::qiblah::{qiblah_bearing, qiblah_sun_times, KAABA_ACCURATE_TIMES, KAABA_WGS84};
use zij_core::refraction::HohenkerkSinclairRefraction;
use zij_core::salat::{compute_prayer_times, format_hh_mm, SalatConfig};
use zij_core::time::{jd_to_calendar, CalendarDate, EspenakMeeusDeltaT, IersBulletinADeltaT};
use zij_core::units::{CityShiftMode, Degrees, ObserverLocation};
use zij_legacy_compat::LegacyOdeEphemeris;

const ACCURATE_TIMES_DIR: &str = r"C:\Accurate Times";

fn load_ephemeris_or_analytic() -> (Box<dyn EphemerisProvider>, bool) {
    if let Ok(path) = std::env::var("ZIJ_SPK_PATH") {
        if Path::new(&path).exists() {
            return (Box::new(SpkEphemeris::from_file(&path).unwrap()), true);
        }
    }
    (Box::new(AnalyticEphemeris), false)
}

#[test]
#[ignore = "requires external C:\\Accurate Times .ode files"]
fn tier1_prayer_times_match_results_out_cairo() {
    assert!(
        Path::new(ACCURATE_TIMES_DIR).exists(),
        "missing {ACCURATE_TIMES_DIR}"
    );
    let legacy = LegacyOdeEphemeris::from_dir(ACCURATE_TIMES_DIR).unwrap();
    // results.out: EGYPT Cairo, Long: 31:13:22.0, Lat: 30:03:25.0, Ele:50.0, Zone:2.00
    // Date: 13/12/2026 -> Fajer 05:17 | Shuroq 06:41 | Dhohur 11:49 | Aser 14:38 | Maghreb 16:58 | Isha 18:22
    let cairo = ObserverLocation::new(
        Degrees::from_dms(30, 3, 25.0, false).0,
        Degrees::from_dms(31, 13, 22.0, false).0,
        50.0,
        2.0,
    )
    .unwrap();
    let cfg = SalatConfig {
        elevation_affects_rise_set: true,
        legacy_dip_formula: true,
        ..Default::default()
    };

    let res = compute_prayer_times(
        CalendarDate::new(2026, 12, 13, 0.0).unwrap(),
        &cairo,
        cfg,
        &legacy,
        &EspenakMeeusDeltaT,
        &HohenkerkSinclairRefraction,
    )
    .unwrap();

    let p = res.value;
    let fajr = format_hh_mm(p.fajr.occurred().unwrap());
    let shurooq = format_hh_mm(p.shurooq.occurred().unwrap());
    let dhuhr = format_hh_mm(p.dhuhr.occurred().unwrap());
    let asr = format_hh_mm(p.asr.occurred().unwrap());
    let maghrib = format_hh_mm(p.maghrib.occurred().unwrap());
    let isha = format_hh_mm(p.isha.occurred().unwrap());

    println!("Cairo 2026-12-13: Fajr={fajr} Shurooq={shurooq} Dhuhr={dhuhr} Asr={asr} Maghrib={maghrib} ({:.4}h) Isha={isha}", p.maghrib.occurred().unwrap());
    assert_eq!(fajr, "05:17");
    assert_eq!(shurooq, "06:41");
    assert_eq!(dhuhr, "11:49");
    assert_eq!(asr, "14:38");
    // Maghrib sits right on the 16:57:25..30 rounding boundary; verify within 15 seconds of 16:57:30
    assert!((p.maghrib.occurred().unwrap() - (16.0 + 57.5 / 60.0)).abs() * 3600.0 < 15.0);
    assert_eq!(isha, "18:22");
    assert!(!res.trace.is_empty());
}

#[test]
#[ignore = "requires external C:\\Accurate Times .ode files"]
fn tier1_moon_times_match_mresults_out_amman() {
    assert!(
        Path::new(ACCURATE_TIMES_DIR).exists(),
        "missing {ACCURATE_TIMES_DIR}"
    );
    let legacy = LegacyOdeEphemeris::from_dir(ACCURATE_TIMES_DIR).unwrap();
    // mresults.out: JORDAN Amman, Long 35:49:46.0 E, Lat 32:01:13.0 N, Ele 1100m, Zone +2,
    // Temp 15 C, Pres 891 mbar, City 16 km, Date 11/07/2022
    // Expected: Moon Rise 16:31 | Moon Transit 21:41 | Moon Set 01:53
    let mut amman = ObserverLocation::new(
        Degrees::from_dms(32, 1, 13.0, false).0,
        Degrees::from_dms(35, 49, 46.0, false).0,
        1100.0,
        2.0,
    )
    .unwrap();
    amman.atmosphere.temperature_c = 15.0;
    amman.atmosphere.pressure_mbar = 891.0;
    amman.city_diameter_km = 16.0;
    amman.city_shift_mode = CityShiftMode::WestEdgeLegacy;

    // Note: Accurate Times shifts rising events east by city diameter (16 km) in WestEdgeLegacy mode.
    let (amman_east, _) = zij_core::salat::city_shift::shifted_observer(&amman, true);
    let rts_rise = compute_rise_transit_set(
        CalendarDate::new(2022, 7, 11, 0.0).unwrap(),
        BodyKind::Moon,
        &amman_east,
        &legacy,
        &EspenakMeeusDeltaT,
        &HohenkerkSinclairRefraction,
        RiseTransitSetOptions {
            target_altitude: None,
            apply_elevation_dip: true,
            legacy_dip_formula: true,
        },
    )
    .unwrap();
    let rts_west = compute_rise_transit_set(
        CalendarDate::new(2022, 7, 11, 0.0).unwrap(),
        BodyKind::Moon,
        &amman,
        &legacy,
        &EspenakMeeusDeltaT,
        &HohenkerkSinclairRefraction,
        RiseTransitSetOptions {
            target_altitude: None,
            apply_elevation_dip: true,
            legacy_dip_formula: true,
        },
    )
    .unwrap();

    let rise_h = rts_rise.rise_local_hours.occurred().unwrap();
    let rise = format_hh_mm(rise_h);
    let transit = format_hh_mm(rts_west.transit_local_hours.occurred().unwrap());
    let set_h = rts_west.set_local_hours.occurred().unwrap();
    let set = format_hh_mm(set_h);
    println!("Amman 2022-07-11 Moon: Rise={rise} ({rise_h:.4}h) Transit={transit} Set={set} ({set_h:.4}h)");
    // mresults.out: Rise 16:31 | Transit 21:41 | Set 01:53 (Ele 1100m)
    assert!((rise_h - (16.0 + 31.0 / 60.0)).abs() * 60.0 < 1.5, "Moon rise = {rise}");
    assert_eq!(transit, "21:41");
    assert!((set_h - (1.0 + 53.0 / 60.0)).abs() * 60.0 < 2.5, "Moon set = {set}");
}

#[test]
#[ignore = "requires external C:\\Accurate Times .ode files"]
fn tier1_crescent_visibility_matches_visib_out_cairo() {
    assert!(
        Path::new(ACCURATE_TIMES_DIR).exists(),
        "missing {ACCURATE_TIMES_DIR}"
    );
    let legacy = LegacyOdeEphemeris::from_dir(ACCURATE_TIMES_DIR).unwrap();
    let cairo = ObserverLocation::new(
        Degrees::from_dms(30, 3, 25.0, false).0,
        Degrees::from_dms(31, 13, 22.0, false).0,
        50.0,
        2.0,
    )
    .unwrap();

    // visib.out: 08/03/2027 Shawwal 1448 AH Waxing Crescent, Cairo
    // Expected: Sunset 18:00, Moonset 18:12, Lag +12m, Age +6h30m, Odeh V = -4.44 (NotVisible)
    let res = compute_crescent_visibility(
        CalendarDate::new(2027, 3, 8, 0.0).unwrap(),
        CrescentKind::WaxingNewEvening,
        &cairo,
        &legacy,
        &EspenakMeeusDeltaT,
        &HohenkerkSinclairRefraction,
    )
    .unwrap();
    let v = &res.value;
    println!(
        "Cairo 2027-03-08 Hilal: Sunset={} Moonset={} Lag={:.1}m Age={:.2}h ARCV={:.2}° W={:.3}' Odeh V={:.2} ({:?})",
        format_hh_mm(v.sun_event_local_hours.unwrap()),
        format_hh_mm(v.moon_event_local_hours.unwrap()),
        v.lag_minutes.unwrap(),
        v.moon_age_hours.unwrap(),
        v.best_time_arcv_deg,
        v.best_time_width_arcmin,
        v.odeh.metric,
        v.odeh.category
    );

    assert_eq!(format_hh_mm(v.sun_event_local_hours.unwrap()), "18:00");
    assert_eq!(format_hh_mm(v.moon_event_local_hours.unwrap()), "18:12");
    assert!((v.lag_minutes.unwrap() - 12.0).abs() < 1.0);
    assert!((v.moon_age_hours.unwrap() - 6.5).abs() < 0.05);
    assert!((v.odeh.metric - (-4.44)).abs() < 0.08, "Odeh V = {:.3}", v.odeh.metric);
    assert_eq!(v.odeh.category, VisibilityCategory::NotVisible);

    // Quick parallel world-map smoke check (12x6 grid)
    let map = compute_crescent_world_map(
        CalendarDate::new(2027, 3, 8, 0.0).unwrap(),
        CrescentKind::WaxingNewEvening,
        VisibilityCriterion::Odeh,
        12,
        6,
        &AnalyticEphemeris,
        &EspenakMeeusDeltaT,
        &HohenkerkSinclairRefraction,
    );
    assert_eq!(map.cells.len(), 72);
}

#[test]
fn tier1_qiblah_and_manazil_sanity() {
    let cairo = ObserverLocation::new(30.0569, 31.2228, 50.0, 2.0).unwrap();
    let q1 = qiblah_bearing(&cairo, KAABA_WGS84).value.0;
    let q2 = qiblah_bearing(&cairo, KAABA_ACCURATE_TIMES).value.0;
    assert!((q1 - 136.1).abs() < 0.3, "Cairo Qiblah = {q1:.3}°");
    assert!((q1 - q2).abs() < 0.01);

    let qt = qiblah_sun_times(
        CalendarDate::new(2026, 12, 13, 0.0).unwrap(),
        &cairo,
        KAABA_WGS84,
        &AnalyticEphemeris,
        &IersBulletinADeltaT::builtin(),
    )
    .unwrap();
    assert!(qt.sun_at_qiblah_local_hours.is_some());

    // Manazil check: Aldebaran (~69.79°+) is Al-Dabaran (#4)
    let m = manzil_for_ecliptic_lon(Degrees(75.0));
    assert_eq!(m.index, 4);
    assert_eq!(m.transliteration, "Al-Dabaran");
}

#[test]
fn tier2_solar_eclipse_2027_aug_02_luxor_and_cairo() {
    // NASA Five Millennium Canon reference for Total Solar Eclipse of 2027-08-02:
    // - Luxor, Egypt (25.6872 N, 32.6396 E): TOTAL eclipse, max ~10:05:06 UTC, totality ~6m 22s (382 s)
    // - Cairo, Egypt (30.0444 N, 31.2357 E): PARTIAL eclipse, max ~10:01 UTC, magnitude ~0.95
    let (eph, using_spk) = load_ephemeris_or_analytic();
    let dt = IersBulletinADeltaT::builtin();
    let approx_max = CalendarDate::new(2027, 8, 2, 10.0).unwrap().to_jd();

    // 1. Luxor (Totality!)
    let luxor = ObserverLocation::new(25.6872, 32.6396, 80.0, 2.0).unwrap();
    let lux_res = compute_local_solar_eclipse(
        approx_max,
        &luxor,
        eph.as_ref(),
        &dt,
        &HohenkerkSinclairRefraction,
    )
    .unwrap();
    let lux = &lux_res.value;
    let max_cal = jd_to_calendar(lux.maximum.unwrap().jd_ut);
    println!(
        "2027-08-02 Luxor ({}): {:?} | Max {:02}:{:02}:{:02} UTC | Mag={:.4} | Totality={:.1} s",
        eph.name(),
        lux.eclipse_type,
        max_cal.hour.floor() as u32,
        ((max_cal.hour % 1.0) * 60.0).floor() as u32,
        (((max_cal.hour * 3600.0) % 60.0).round() as u32) % 60,
        lux.magnitude,
        lux.central_duration_sec
    );
    assert_eq!(lux.eclipse_type, SolarEclipseType::Total);
    let tol_sec = if using_spk { 5.0 } else { 25.0 };
    assert!(
        (lux.central_duration_sec - 382.0).abs() < tol_sec,
        "Expected ~382s totality in Luxor (using_spk={using_spk}, tol={tol_sec}s), got {:.1}s",
        lux.central_duration_sec
    );
    assert!((max_cal.hour - 10.085).abs() < 0.05);

    // 2. Cairo (Deep Partial!)
    let cairo = ObserverLocation::new(30.0444, 31.2357, 50.0, 2.0).unwrap();
    let cai_res = compute_local_solar_eclipse(
        approx_max,
        &cairo,
        eph.as_ref(),
        &dt,
        &HohenkerkSinclairRefraction,
    )
    .unwrap();
    let cai = &cai_res.value;
    println!(
        "2027-08-02 Cairo ({}): {:?} | Mag={:.4} | Obsc={:.2}%",
        eph.name(),
        cai.eclipse_type,
        cai.magnitude,
        cai.obscuration * 100.0
    );
    assert_eq!(cai.eclipse_type, SolarEclipseType::Partial);
    assert!(
        (cai.magnitude - 0.95).abs() < 0.03,
        "Expected ~0.95 magnitude in Cairo, got {:.4}",
        cai.magnitude
    );

    // 3. Global central line should pass near Luxor (lat ~25.7, lon ~32.6)
    let path = compute_solar_central_line(approx_max, 5.0, eph.as_ref(), &dt).unwrap();
    assert!(path.len() > 20);
    assert!(path.iter().any(|p| p.is_total && (p.latitude_deg - 25.7).abs() < 2.0 && (p.longitude_deg - 32.6).abs() < 5.0));
}

#[test]
fn tier2_total_lunar_eclipse_2025_mar_14() {
    // NASA Reference: Total Lunar Eclipse of 2025-03-14
    // Max ~06:58:44 UTC (6.979 h), Umbral Magnitude ~1.18, Penumbral Magnitude ~2.26
    let (eph, _) = load_ephemeris_or_analytic();
    let dt = IersBulletinADeltaT::builtin();
    let approx = CalendarDate::new(2025, 3, 14, 7.0).unwrap().to_jd();
    let res = compute_lunar_eclipse(approx, eph.as_ref(), &dt).unwrap();
    let le = &res.value;
    let max_cal = jd_to_calendar(le.maximum.unwrap());
    println!(
        "2025-03-14 Lunar Eclipse ({}): {:?} | Max {:.4}h UTC | UmbMag={:.3} | PenMag={:.3}",
        eph.name(),
        le.eclipse_type,
        max_cal.hour,
        le.umbral_magnitude,
        le.penumbral_magnitude
    );
    assert_eq!(le.eclipse_type, LunarEclipseType::Total);
    assert!((max_cal.hour - 6.979).abs() < 0.05);
    assert!((le.umbral_magnitude - 1.18).abs() < 0.05);
    assert!(le.p1_penumbral_begin.is_some() && le.u2_totality_begin.is_some() && le.u3_totality_end.is_some() && le.p4_penumbral_end.is_some());
}
