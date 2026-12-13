use std::path::Path;
use zij_core::ephemeris::{AnalyticEphemeris, EphemerisProvider, SpkEphemeris};
use zij_core::events::EventStatus;
use zij_core::qiblah::{qiblah_bearing, KAABA_ACCURATE_TIMES, KAABA_WGS84};
use zij_core::refraction::HohenkerkSinclairRefraction;
use zij_core::salat::{compute_prayer_times, format_hh_mm_ss, SalatConfig};
use zij_core::time::{CalendarDate, DeltaTProvider, EspenakMeeusDeltaT, IersBulletinADeltaT};
use zij_core::units::{Degrees, ObserverLocation};
use zij_legacy_compat::LegacyOdeEphemeris;

fn fmt_status(s: EventStatus<f64>) -> String {
    match s {
        EventStatus::Occurred(h) => format_hh_mm_ss(h),
        other => format!("{other:?}"),
    }
}

fn diff_sec(a: EventStatus<f64>, b: EventStatus<f64>) -> String {
    match (a.occurred(), b.occurred()) {
        (Some(ha), Some(hb)) => format!("{:+.2} s", (ha - hb) * 3600.0),
        _ => "N/A".to_string(),
    }
}

fn run_diff_legacy() {
    let cairo = ObserverLocation::new(
        Degrees::from_dms(30, 3, 25.0, false).0,
        Degrees::from_dms(31, 13, 22.0, false).0,
        50.0,
        2.0,
    )
    .unwrap();
    let date = CalendarDate::new(2026, 12, 13, 0.0).unwrap();
    let cfg = SalatConfig::default();

    // Modern Zij stack: JPL DE421 SPK (if present) + IERS Bulletin A Delta T + Hohenkerk-Sinclair
    let spk_path = Path::new(r"C:\Users\z004r8et\tools\ephemeris\de421.bsp");
    let modern_eph: Box<dyn EphemerisProvider> = if spk_path.exists() {
        Box::new(SpkEphemeris::from_file(spk_path).expect("load de421.bsp"))
    } else {
        Box::new(AnalyticEphemeris)
    };
    let modern_dt = IersBulletinADeltaT::builtin();
    let modern = compute_prayer_times(
        date,
        &cairo,
        cfg,
        modern_eph.as_ref(),
        &modern_dt,
        &HohenkerkSinclairRefraction,
    )
    .unwrap();

    // Legacy Accurate Times stack: .ode tables (if present) + Espenak-Meeus 2006 Delta T
    let ode_dir = Path::new(r"C:\Accurate Times");
    let legacy_eph: Box<dyn EphemerisProvider> = if ode_dir.exists() {
        Box::new(LegacyOdeEphemeris::from_dir(ode_dir).expect("load .ode"))
    } else {
        Box::new(AnalyticEphemeris)
    };
    let mut legacy_cfg = cfg;
    legacy_cfg.legacy_dip_formula = true;
    let legacy = compute_prayer_times(
        date,
        &cairo,
        legacy_cfg,
        legacy_eph.as_ref(),
        &EspenakMeeusDeltaT,
        &HohenkerkSinclairRefraction,
    )
    .unwrap();

    let noon_jd = CalendarDate::new(2026, 12, 13, 12.0).unwrap().to_jd();
    println!("=== Project Zij (Modern) vs. Accurate Times 5.7 (Legacy) ===");
    println!("Location: Cairo (30°03'25\" N, 31°13'22\" E, 50m, UTC+2) | Date: 2026-12-13");
    println!(
        "Modern Stack : {} | {} (Delta T = {:.3} s)",
        modern_eph.name(),
        modern_dt.name(),
        modern_dt.delta_t(noon_jd).0
    );
    println!(
        "Legacy Stack : {} | {} (Delta T = {:.3} s)",
        legacy_eph.name(),
        EspenakMeeusDeltaT.name(),
        EspenakMeeusDeltaT.delta_t(noon_jd).0
    );
    println!("{:-<64}", "");
    println!("{:<12} {:<14} {:<14} {:<12}", "Event", "Modern Zij", "Legacy AT", "Delta");
    println!("{:-<64}", "");
    let rows = [
        ("Fajr", modern.value.fajr, legacy.value.fajr),
        ("Shurooq", modern.value.shurooq, legacy.value.shurooq),
        ("Dhuhr", modern.value.dhuhr, legacy.value.dhuhr),
        ("Asr", modern.value.asr, legacy.value.asr),
        ("Maghrib", modern.value.maghrib, legacy.value.maghrib),
        ("Isha", modern.value.isha, legacy.value.isha),
    ];
    for (name, m, l) in rows {
        println!(
            "{:<12} {:<14} {:<14} {:<12}",
            name,
            fmt_status(m),
            fmt_status(l),
            diff_sec(m, l)
        );
    }
    println!("{:-<64}", "");
    let q_mod = qiblah_bearing(&cairo, KAABA_WGS84).value.0;
    let q_leg = qiblah_bearing(&cairo, KAABA_ACCURATE_TIMES).value.0;
    println!(
        "Qiblah Bearing: Modern WGS84 = {:.4}° | Legacy AT = {:.4}° (diff = {:+.4}°)",
        q_mod,
        q_leg,
        q_mod - q_leg
    );
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.get(1).map(|s| s.as_str()) == Some("diff-legacy") {
        run_diff_legacy();
    } else {
        println!("Project Zij CLI — Usage: zij-cli diff-legacy");
        run_diff_legacy();
    }
}
