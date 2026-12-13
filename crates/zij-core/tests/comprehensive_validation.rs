use std::f64::consts::PI;

use zij_core::ephemeris::spk::SpkEphemeris;
use zij_core::ephemeris::AnalyticEphemeris;
use zij_core::frames::{
    j2000_to_true_of_date_iau2006, true_of_date_to_j2000_iau2006, EquatorialCoords,
};
use zij_core::hilal::{compute_crescent_visibility, CrescentKind};
use zij_core::refraction::HohenkerkSinclairRefraction;
use zij_core::salat::high_lat::HighLatitudeMethod;
use zij_core::salat::{compute_prayer_times, AsrMadhab, SalatConfig, SalatConvention};
use zij_core::time::{CalendarDate, DeltaTProvider, IersBulletinADeltaT, TimeInstant};
use zij_core::topocentric::telescope::{compute_telescope_pointing, EpochMode, RefractionMode};
use zij_core::units::{ObserverLocation, Radians};

#[test]
fn all_prayer_conventions_and_asr_madhabs_work_consistently() {
    let cairo = ObserverLocation::new(30.0444, 31.2357, 25.0, 2.0).unwrap();
    let date = CalendarDate::new(2026, 4, 15, 0.0).unwrap();
    let eph = AnalyticEphemeris;
    let dt = IersBulletinADeltaT::builtin();
    let refr = HohenkerkSinclairRefraction;

    let conventions = [
        SalatConvention::Mwl,
        SalatConvention::Isna,
        SalatConvention::UmmAlQura,
        SalatConvention::Egyptian,
        SalatConvention::Karachi,
        SalatConvention::Diyanet,
        SalatConvention::Tehran,
        SalatConvention::Moonsighting,
        SalatConvention::AccurateTimesDefault,
        SalatConvention::Custom {
            fajr_angle_deg: 17.0,
            isha_angle_deg: 16.0,
            isha_minutes_after_maghrib: None,
        },
    ];

    for conv in conventions {
        let std_res = compute_prayer_times(
            date,
            &cairo,
            SalatConfig {
                convention: conv,
                asr_madhab: AsrMadhab::Standard,
                ..Default::default()
            },
            &eph,
            &dt,
            &refr,
        )
        .unwrap();

        let han_res = compute_prayer_times(
            date,
            &cairo,
            SalatConfig {
                convention: conv,
                asr_madhab: AsrMadhab::Hanafi,
                ..Default::default()
            },
            &eph,
            &dt,
            &refr,
        )
        .unwrap();

        let f = std_res.value.fajr.occurred().expect("Fajr occurred");
        let s = std_res.value.shurooq.occurred().expect("Shurooq occurred");
        let d = std_res.value.dhuhr.occurred().expect("Dhuhr occurred");
        let a_std = std_res.value.asr.occurred().expect("Asr Standard occurred");
        let a_han = han_res.value.asr.occurred().expect("Asr Hanafi occurred");
        let m = std_res.value.maghrib.occurred().expect("Maghrib occurred");

        assert!(f < s && s < d && d < a_std && a_std < a_han && a_han < m);

        if conv == SalatConvention::Tehran {
            let m_mwl = compute_prayer_times(
                date,
                &cairo,
                SalatConfig {
                    convention: SalatConvention::Mwl,
                    ..Default::default()
                },
                &eph,
                &dt,
                &refr,
            )
            .unwrap()
            .value
            .maghrib
            .occurred()
            .unwrap();
            assert!(
                m > m_mwl + 0.15,
                "Tehran 4.5 deg Maghrib ({m:.3}h) should be later than sunset ({m_mwl:.3}h)"
            );
        }
    }

    // Umm al-Qura uses 120m Isha during Ramadan (2026-03-01 is Ramadan 1447 AH)
    let ramadan_date = CalendarDate::new(2026, 3, 1, 0.0).unwrap();
    let uq_ram = compute_prayer_times(
        ramadan_date,
        &cairo,
        SalatConfig {
            convention: SalatConvention::UmmAlQura,
            ..Default::default()
        },
        &eph,
        &dt,
        &refr,
    )
    .unwrap()
    .value;
    let m_ram = uq_ram.maghrib.occurred().unwrap();
    let i_ram = uq_ram.isha.occurred().unwrap();
    let diff_ram = (i_ram - m_ram).rem_euclid(24.0) * 60.0;
    assert!(
        (diff_ram - 120.0).abs() < 0.01,
        "Umm al-Qura Ramadan Isha should be +120m, got {diff_ram:.2}m"
    );
}

#[test]
fn high_latitude_edinburgh_may_night_fraction_is_smooth_without_jumps() {
    // Edinburgh (55.9533 N, 3.1883 W) experiences persistent twilight near mid-May.
    // MiddleOfNight / OneSeventhOfNight / AngleBased must smoothly cap Isha/Fajr
    // with no multi-hour jump across May 1..=15.
    let edinburgh = ObserverLocation::new(55.9533, -3.1883, 50.0, 1.0).unwrap();
    let eph = AnalyticEphemeris;
    let dt = IersBulletinADeltaT::builtin();
    let refr = HohenkerkSinclairRefraction;

    for method in [
        HighLatitudeMethod::MiddleOfNight,
        HighLatitudeMethod::OneSeventhOfNight,
        HighLatitudeMethod::AngleBased,
    ] {
        let mut prev_fajr: Option<f64> = None;
        let mut prev_isha: Option<f64> = None;
        for day in 1..=15 {
            let res = compute_prayer_times(
                CalendarDate::new(2026, 5, day, 0.0).unwrap(),
                &edinburgh,
                SalatConfig {
                    convention: SalatConvention::Mwl,
                    high_latitude: method,
                    ..Default::default()
                },
                &eph,
                &dt,
                &refr,
            )
            .unwrap()
            .value;

            let fajr = res.fajr.occurred().expect("fallback produces Fajr");
            let isha = res.isha.occurred().expect("fallback produces Isha");

            if let (Some(pf), Some(pi)) = (prev_fajr, prev_isha) {
                let df = (fajr - pf).abs();
                let mut di = (isha - pi).abs();
                if di > 12.0 {
                    di = 24.0 - di;
                }
                assert!(
                    df < 0.75,
                    "{method:?} May {day}: Fajr jumped by {df:.2}h ({pf:.2} -> {fajr:.2})"
                );
                assert!(
                    di < 0.75,
                    "{method:?} May {day}: Isha jumped by {di:.2}h ({pi:.2} -> {isha:.2})"
                );
            }
            prev_fajr = Some(fajr);
            prev_isha = Some(isha);
        }
    }
}

#[test]
fn crescent_mabims_uses_sunset_and_yallop_uses_geocentric_arcv() {
    let jakarta = ObserverLocation::new(-6.2088, 106.8456, 10.0, 7.0).unwrap();
    let date = CalendarDate::new(2027, 3, 9, 0.0).unwrap();
    let eph = AnalyticEphemeris;
    let dt = IersBulletinADeltaT::builtin();
    let refr = HohenkerkSinclairRefraction;

    let res = compute_crescent_visibility(
        date,
        CrescentKind::WaxingNewEvening,
        &jakarta,
        &eph,
        &dt,
        &refr,
    )
    .unwrap()
    .value;

    // Best Time happens after sunset, so sunset Moon altitude is higher than Best Time Moon altitude.
    assert!(
        res.sunset_moon_alt_deg > res.best_time_moon_alt_deg,
        "sunset_moon_alt_deg ({:.3}) should exceed best_time_moon_alt_deg ({:.3})",
        res.sunset_moon_alt_deg,
        res.best_time_moon_alt_deg
    );
    assert!(res.sunset_arcl_deg.is_finite() && res.sunset_arcl_deg > 5.0);

    // Yallop evaluates with geocentric ARCV + topocentric crescent width W'.
    let expected_q = (res.geocentric_arcv_deg
        - (11.8371
            - 6.3226 * res.best_time_width_arcmin
            + 0.7319 * res.best_time_width_arcmin.powi(2)
            - 0.1018 * res.best_time_width_arcmin.powi(3)))
        / 10.0;
    assert!(
        (res.yallop.metric - expected_q).abs() < 1e-6,
        "Yallop q ({:.6}) != expected ({:.6})",
        res.yallop.metric,
        expected_q
    );

    // Odeh, SAAO, Umm al-Qura and MABIMS should all produce finite metrics
    assert!(res.odeh.metric.is_finite());
    assert!(res.saao.metric.is_finite());
    assert!(res.umm_al_qura.metric.is_finite());
    assert!(res.mabims.metric.is_finite());
}

#[test]
fn telescope_pointing_sign_and_j2000_roundtrip_are_consistent() {
    let cairo = ObserverLocation::new(30.0444, 31.2357, 50.0, 2.0).unwrap();
    let dt = IersBulletinADeltaT::builtin();
    let eph = AnalyticEphemeris;
    let refr = HohenkerkSinclairRefraction;

    let jd_ut = CalendarDate::new(2027, 3, 9, 16.2).unwrap().to_jd();
    let instant = TimeInstant::from_ut1(jd_ut, &dt);

    // 1. Frame transform round-trip: JNow -> J2000 -> JNow < 1e-11 rad
    let sample = EquatorialCoords {
        ra: Radians(1.2345),
        dec: Radians(-0.3456),
        distance_km: 384_400.0,
    };
    let j2000 = true_of_date_to_j2000_iau2006(sample, instant.jd_tt);
    let back = j2000_to_true_of_date_iau2006(j2000, instant.jd_tt);
    let mut d_ra = (back.ra.0 - sample.ra.0).abs();
    if d_ra > PI {
        d_ra = 2.0 * PI - d_ra;
    }
    let d_dec = (back.dec.0 - sample.dec.0).abs();
    assert!(d_ra < 1e-11, "J2000 round-trip d_ra={d_ra:e}");
    assert!(d_dec < 1e-11, "J2000 round-trip d_dec={d_dec:e}");

    // 2. Verify crescent limb azimuthal direction matches sin(gamma) convention:
    // +gamma is East-from-zenith (counter-clockwise on sky = smaller Az when East < South),
    // so crescent_limb.az - moon_center.az has opposite sign of sin(gamma).
    let tp = compute_telescope_pointing(
        instant,
        &cairo,
        &eph,
        &refr,
        RefractionMode::Airless,
        EpochMode::JNow,
    )
    .unwrap()
    .value;

    let mut d_az = tp.crescent_limb.horizontal.azimuth.0 - tp.moon_center.horizontal.azimuth.0;
    if d_az > PI {
        d_az -= 2.0 * PI;
    } else if d_az < -PI {
        d_az += 2.0 * PI;
    }
    let expected_d_az =
        -(tp.moon_semi_diameter.0 * tp.zenith_limb_angle.0.sin()) / tp.moon_center.horizontal.altitude.0.cos();
    assert!(
        (d_az - expected_d_az).abs() < 1e-12,
        "Azimuth limb sign mismatch: got {d_az:e}, expected {expected_d_az:e}"
    );
}

#[test]
fn delta_t_bulletin_a_boundary_is_smooth_across_2027_transition() {
    let dt = IersBulletinADeltaT::builtin();
    let t0 = dt.delta_t(CalendarDate::new(2026, 12, 31, 0.0).unwrap().to_jd()).0;
    let t1 = dt.delta_t(CalendarDate::new(2027, 1, 1, 0.0).unwrap().to_jd()).0;
    let t2 = dt.delta_t(CalendarDate::new(2027, 1, 2, 0.0).unwrap().to_jd()).0;

    assert!((t1 - t0).abs() < 0.05, "Jump 2026-12-31 -> 2027-01-01: {t0:.3} -> {t1:.3}");
    assert!((t2 - t1).abs() < 0.05, "Jump 2027-01-01 -> 2027-01-02: {t1:.3} -> {t2:.3}");
}

#[test]
fn invalid_dates_and_malformed_spk_bytes_return_clean_errors() {
    assert!(CalendarDate::new(2026, 2, 29, 0.0).is_err());
    assert!(CalendarDate::new(2024, 2, 29, 0.0).is_ok());
    assert!(CalendarDate::new(2026, 13, 1, 0.0).is_err());
    assert!(CalendarDate::new(2026, 6, 15, f64::NAN).is_err());
    assert!(CalendarDate::new(2026, 6, 15, 25.0).is_err());

    assert!(SpkEphemeris::from_bytes("empty", Vec::new()).is_err());
    assert!(SpkEphemeris::from_bytes("short", vec![0u8; 512]).is_err());

    let mut bogus_header = vec![0u8; 2048];
    bogus_header[0..8].copy_from_slice(b"DAF/SPK ");
    assert!(SpkEphemeris::from_bytes("bogus", bogus_header).is_err());
}
