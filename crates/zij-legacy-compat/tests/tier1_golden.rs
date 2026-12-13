use std::path::Path;
use zij_core::ephemeris::{AnalyticEphemeris, BodyState, EphemerisProvider, SpkEphemeris};
use zij_core::frames::{
    apply_annual_aberration, body_state_to_apparent_equatorial, gast_iau2006, light_time_days,
    mean_obliquity_iau2006, mean_obliquity_laskar, nutation_iau2000b,
};
use zij_core::refraction::HohenkerkSinclairRefraction;
use zij_core::time::{CalendarDate, DeltaTProvider, EspenakMeeusDeltaT, IersBulletinADeltaT, TimeInstant};
use zij_core::topocentric::{
    compute_telescope_pointing, equatorial_to_horizontal, geocentric_to_topocentric_equatorial,
    horizontal_parallax, moon_semi_diameter, sun_semi_diameter, EpochMode, RefractionMode,
};
use zij_core::units::{Degrees, JulianDay, ObserverLocation, Radians};
use zij_legacy_compat::LegacyOdeEphemeris;

const ACCURATE_TIMES_DIR: &str = r"C:\Accurate Times";

fn hms_to_deg(h: u8, m: u8, s: f64) -> f64 {
    ((h as f64) + (m as f64) / 60.0 + s / 3600.0) * 15.0
}

#[test]
fn tier1_delta_t_matches_golden_outputs() {
    let dt_visib = EspenakMeeusDeltaT.delta_t(JulianDay(2_461_473.166_50)).0;
    assert!((dt_visib - 75.81).abs() < 0.01, "Expected 75.81 s, got {dt_visib:.4} s");

    let jd_res = CalendarDate::new(2026, 12, 13, 12.0).unwrap().to_jd();
    let dt_res = EspenakMeeusDeltaT.delta_t(jd_res).0;
    assert!((dt_res - 75.7).abs() < 0.05, "Expected ~75.7 s, got {dt_res:.4} s");

    let dt_iers = IersBulletinADeltaT::builtin().delta_t(jd_res).0;
    assert!((dt_iers - 69.15).abs() < 0.2, "Expected ~69.15 s from IERS, got {dt_iers:.4} s");
}

#[test]
#[ignore = "requires external C:\\Accurate Times .ode files"]
fn tier1_legacy_ode_matches_visib_out_full_geocentric_coordinates() {
    assert!(
        Path::new(ACCURATE_TIMES_DIR).exists(),
        "missing {ACCURATE_TIMES_DIR}"
    );
    let legacy = LegacyOdeEphemeris::from_dir(ACCURATE_TIMES_DIR).expect("load .ode tables");

    // Cairo from visib.out: Long 31:13:22.0 E, Lat 30:03:25.0 N, Ele 50.0 m, Zone +2.0
    let cairo = ObserverLocation::new(
        Degrees::from_dms(30, 3, 25.0, false).0,
        Degrees::from_dms(31, 13, 22.0, false).0,
        50.0,
        2.0,
    )
    .unwrap();

    let jd_ut = JulianDay(2_461_473.166_50);
    let instant = TimeInstant::from_ut1(jd_ut, &EspenakMeeusDeltaT);
    let jde = instant.jd_tt;

    let (_, deps_ode) = legacy.nutation_deg(jde);
    let true_eps = Radians(mean_obliquity_laskar(jde).0 + Degrees(deps_ode).to_radians().0);
    let gast = gast_iau2006(jd_ut, jde);

    // --- SUN ---
    let sun_state = legacy.solar_geocentric(jde).unwrap();
    let (sun_lon, _, _) = sun_state.to_spherical_deg();
    let sun_eq = body_state_to_apparent_equatorial(sun_state, jde, true_eps);
    let sun_hz = equatorial_to_horizontal(sun_eq, gast, &cairo);

    let exp_sun_lon = Degrees::from_dms(347, 51, 5.0, false).0;
    let exp_sun_ra = hms_to_deg(23, 15, 19.0);
    let exp_sun_dec = Degrees::from_dms(4, 48, 6.0, true).0;
    let exp_sun_alt = Degrees::from_dms(1, 4, 58.0, true).0;
    let exp_sun_azm = Degrees::from_dms(265, 4, 43.0, false).0;

    assert!(
        (sun_lon.0 - exp_sun_lon).abs() * 3600.0 < 3.0,
        "Sun lon diff = {:.2}\"",
        (sun_lon.0 - exp_sun_lon) * 3600.0
    );
    assert!(
        (sun_eq.ra.to_degrees().0 - exp_sun_ra).abs() * 3600.0 < 15.0,
        "Sun RA diff = {:.2}\"",
        (sun_eq.ra.to_degrees().0 - exp_sun_ra) * 3600.0
    );
    assert!(
        (sun_eq.dec.to_degrees().0 - exp_sun_dec).abs() * 3600.0 < 3.0,
        "Sun Dec diff = {:.2}\"",
        (sun_eq.dec.to_degrees().0 - exp_sun_dec) * 3600.0
    );
    assert!(
        (sun_hz.altitude.to_degrees().0 - exp_sun_alt).abs() * 3600.0 < 10.0,
        "Sun Alt diff = {:.2}\"",
        (sun_hz.altitude.to_degrees().0 - exp_sun_alt) * 3600.0
    );
    assert!(
        (sun_hz.azimuth.to_degrees().0 - exp_sun_azm).abs() * 3600.0 < 10.0,
        "Sun Azm diff = {:.2}\"",
        (sun_hz.azimuth.to_degrees().0 - exp_sun_azm) * 3600.0
    );

    // --- MOON ---
    let moon_state = legacy.lunar_geocentric(jde).unwrap();
    let (moon_lon, moon_lat, moon_dist) = moon_state.to_spherical_deg();
    let moon_eq = body_state_to_apparent_equatorial(moon_state, jde, true_eps);
    let moon_hz = equatorial_to_horizontal(moon_eq, gast, &cairo);
    let moon_sd = moon_semi_diameter(moon_dist.0).to_arcseconds().0;
    let moon_hp = horizontal_parallax(moon_dist.0).to_arcseconds().0;

    let exp_moon_lon = Degrees::from_dms(350, 59, 21.0, false).0;
    let exp_moon_lat = Degrees::from_dms(2, 39, 41.0, false).0;
    let exp_moon_ra = hms_to_deg(23, 22, 42.0);
    let exp_moon_dec = Degrees::from_dms(1, 7, 29.0, true).0;
    let exp_moon_alt = Degrees::from_dms(2, 21, 29.0, false).0;
    let exp_moon_azm = Degrees::from_dms(267, 20, 0.0, false).0;
    let exp_moon_sd = 15.0 * 60.0 + 11.0; // 00:15:11
    let exp_moon_hp = 55.0 * 60.0 + 44.0; // 00:55:44

    assert!(
        (moon_lon.0 - exp_moon_lon).abs() * 3600.0 < 3.0,
        "Moon lon diff = {:.2}\"",
        (moon_lon.0 - exp_moon_lon) * 3600.0
    );
    assert!(
        (moon_lat.0 - exp_moon_lat).abs() * 3600.0 < 3.0,
        "Moon lat diff = {:.2}\"",
        (moon_lat.0 - exp_moon_lat) * 3600.0
    );
    assert!(
        (moon_dist.0 - 393_439.71).abs() < 2.0,
        "Moon dist diff = {:.2} km",
        moon_dist.0 - 393_439.71
    );
    assert!(
        (moon_eq.ra.to_degrees().0 - exp_moon_ra).abs() * 3600.0 < 15.0,
        "Moon RA diff = {:.2}\"",
        (moon_eq.ra.to_degrees().0 - exp_moon_ra) * 3600.0
    );
    assert!(
        (moon_eq.dec.to_degrees().0 - exp_moon_dec).abs() * 3600.0 < 3.0,
        "Moon Dec diff = {:.2}\"",
        (moon_eq.dec.to_degrees().0 - exp_moon_dec) * 3600.0
    );
    assert!(
        (moon_hz.altitude.to_degrees().0 - exp_moon_alt).abs() * 3600.0 < 10.0,
        "Moon Alt diff = {:.2}\"",
        (moon_hz.altitude.to_degrees().0 - exp_moon_alt) * 3600.0
    );
    assert!(
        (moon_hz.azimuth.to_degrees().0 - exp_moon_azm).abs() * 3600.0 < 10.0,
        "Moon Azm diff = {:.2}\"",
        (moon_hz.azimuth.to_degrees().0 - exp_moon_azm) * 3600.0
    );
    assert!(
        (moon_sd - exp_moon_sd).abs() < 1.5,
        "Moon SD diff = {:.2}\"",
        moon_sd - exp_moon_sd
    );
    assert!(
        (moon_hp - exp_moon_hp).abs() < 1.5,
        "Moon HP diff = {:.2}\"",
        moon_hp - exp_moon_hp
    );
}

#[test]
#[ignore = "requires external C:\\Accurate Times .ode files"]
fn tier1_legacy_ode_matches_ephemeris_out_topocentric_sun() {
    assert!(
        Path::new(ACCURATE_TIMES_DIR).exists(),
        "missing {ACCURATE_TIMES_DIR}"
    );
    let legacy = LegacyOdeEphemeris::from_dir(ACCURATE_TIMES_DIR).expect("load .ode tables");

    // Amman from ephemeris.out: Long 35:49:46.0 E, Lat 32:01:13.0 N, Ele 1100.0 m, Zone +2.0
    let amman = ObserverLocation::new(
        Degrees::from_dms(32, 1, 13.0, false).0,
        Degrees::from_dms(35, 49, 46.0, false).0,
        1100.0,
        2.0,
    )
    .unwrap();

    // Row 1 of ephemeris.out: 22:00:00 01/01/2022 LT (= 20:00:00 UT1)
    // R.A. 18H 49M 29S, Dec -22:57:03, Alt -66:02:14, Azm 285:56:29, Lon 281:22:40, Dist 147106647.1, SD 00:16:16
    let jd_ut = CalendarDate::new(2022, 1, 1, 20.0).unwrap().to_jd();
    let instant = TimeInstant::from_ut1(jd_ut, &EspenakMeeusDeltaT);
    let jde = instant.jd_tt;

    let nut = nutation_iau2000b(jde);
    let true_eps = Radians(mean_obliquity_laskar(jde).0 + nut.deps.0);
    let gast = gast_iau2006(jd_ut, jde);

    let sun_state = legacy.solar_geocentric(jde).unwrap();
    let sun_geo = body_state_to_apparent_equatorial(sun_state, jde, true_eps);
    let sun_topo = geocentric_to_topocentric_equatorial(sun_geo, gast, &amman);
    let sun_hz = equatorial_to_horizontal(sun_topo, gast, &amman);
    let sun_sd = sun_semi_diameter(sun_topo.distance_km).to_arcseconds().0;

    let exp_ra = hms_to_deg(18, 49, 29.0);
    let exp_dec = Degrees::from_dms(22, 57, 3.0, true).0;
    let exp_alt = Degrees::from_dms(66, 2, 14.0, true).0;
    let exp_azm = Degrees::from_dms(285, 56, 29.0, false).0;
    let exp_sd = 16.0 * 60.0 + 16.0;

    assert!(
        (sun_topo.ra.to_degrees().0 - exp_ra).abs() * 3600.0 < 15.0,
        "Amman Sun RA diff = {:.2}\"",
        (sun_topo.ra.to_degrees().0 - exp_ra) * 3600.0
    );
    assert!(
        (sun_topo.dec.to_degrees().0 - exp_dec).abs() * 3600.0 < 3.0,
        "Amman Sun Dec diff = {:.2}\"",
        (sun_topo.dec.to_degrees().0 - exp_dec) * 3600.0
    );
    assert!(
        (sun_hz.altitude.to_degrees().0 - exp_alt).abs() * 3600.0 < 5.0,
        "Amman Sun Alt diff = {:.2}\"",
        (sun_hz.altitude.to_degrees().0 - exp_alt) * 3600.0
    );
    assert!(
        (sun_hz.azimuth.to_degrees().0 - exp_azm).abs() * 3600.0 < 10.0,
        "Amman Sun Azm diff = {:.2}\"",
        (sun_hz.azimuth.to_degrees().0 - exp_azm) * 3600.0
    );
    // Note: ephemeris.out reports geocentric distance (147106647.1 km), while sun_topo.distance_km
    // adds the exact night-side Earth-radius parallax (~+5826 km at alt = -66°).
    assert!(
        (sun_geo.distance_km - 147_106_647.1).abs() < 50.0,
        "Amman Sun Geo Dist diff = {:.1} km",
        sun_geo.distance_km - 147_106_647.1
    );
    assert!(
        ((sun_topo.distance_km - sun_geo.distance_km) - 5826.0).abs() < 20.0,
        "Expected ~+5826 km night-side topocentric distance offset, got {:.1} km",
        sun_topo.distance_km - sun_geo.distance_km
    );
    assert!((sun_sd - exp_sd).abs() < 1.5, "Amman Sun SD diff = {:.2}\"", sun_sd - exp_sd);

    // Telescope pointing sanity check on the Cairo crescent evening
    let tele = compute_telescope_pointing(
        TimeInstant::from_ut1(JulianDay(2_461_473.166_50), &EspenakMeeusDeltaT),
        &amman,
        &AnalyticEphemeris,
        &HohenkerkSinclairRefraction,
        RefractionMode::Refracted,
        EpochMode::J2000,
    )
    .unwrap();
    assert!(!tele.trace.is_empty());
    assert!(tele.value.moon_semi_diameter.to_arcseconds().0 > 800.0);
}

#[test]
#[ignore = "requires external ZIJ_SPK_PATH .bsp kernel"]
fn tier2_real_jpl_de421_spk_kernel_end_to_end() {
    let spk_env = std::env::var("ZIJ_SPK_PATH").expect("ZIJ_SPK_PATH env var must be set");
    let spk_path = Path::new(&spk_env);
    assert!(spk_path.exists(), "missing SPK kernel at {}", spk_path.display());
    let spk = SpkEphemeris::from_file(spk_path).expect("parse real NASA JPL SPK kernel");

    // Epoch: visib.out Best Time (2027-03-08 18:05 LT Cairo, JD_UT = 2461473.17020)
    let jd_ut = JulianDay(2_461_473.170_20);
    let instant = TimeInstant::from_ut1(jd_ut, &EspenakMeeusDeltaT);
    let jde = instant.jd_tt;
    let nut = nutation_iau2000b(jde);
    let true_eps = Radians(mean_obliquity_iau2006(jde).0 + nut.deps.0);

    // Earth barycentric velocity for relativistic annual aberration
    let earth_bary = spk.earth_barycentric(jde).unwrap();
    let v_earth = earth_bary.velocity_km_s.expect("SPK provides velocity");

    // Sun apparent direction: astrometric = Sun(jde - lt) - Earth(jde) (only target is back-dated),
    // then apply relativistic annual aberration with Earth's barycentric velocity at jde.
    let sun_raw = spk.solar_geocentric(jde).unwrap();
    let lt_sun = light_time_days(sun_raw.distance_km().0);
    let sun_ssb_emit = spk
        .evaluate_direct(zij_core::ephemeris::spk::naif_id::SUN, zij_core::ephemeris::spk::naif_id::SSB, JulianDay(jde.0 - lt_sun).seconds_since_j2000())
        .unwrap()
        .0;
    let sun_astrometric = sun_ssb_emit.sub(earth_bary.position_km);
    let sun_app_vec = apply_annual_aberration(sun_astrometric, v_earth, sun_raw.distance_au().0);
    let sun_eq = body_state_to_apparent_equatorial(
        BodyState {
            position_km: sun_app_vec,
            velocity_km_s: sun_raw.velocity_km_s,
            frame: sun_raw.frame,
        },
        jde,
        true_eps,
    );

    // Moon with light-time + IAU 2006/2000B GCRS -> True of Date
    let moon_raw = spk.lunar_geocentric(jde).unwrap();
    let moon_lt = spk
        .lunar_geocentric(JulianDay(jde.0 - light_time_days(moon_raw.distance_km().0)))
        .unwrap();
    let moon_eq = body_state_to_apparent_equatorial(moon_lt, jde, true_eps);

    // Compare directly against visib.out Best Time (18:05 LT, JD 2461473.17020):
    // G. Sun RA:  23H 15M 19S (348.82917°), Dec: -04°:48':00" (-4.80000°)
    // G. Moon RA: 23H 22M 52S (350.71667°), Dec: -01°:06':11" (-1.10306°), Dist: 393427.31 km
    let exp_sun_ra = hms_to_deg(23, 15, 19.0);
    let exp_sun_dec = Degrees::from_dms(4, 48, 0.0, true).0;
    let exp_moon_ra = hms_to_deg(23, 22, 52.0);
    let exp_moon_dec = Degrees::from_dms(1, 6, 11.0, true).0;

    let d_sun_ra = (sun_eq.ra.to_degrees().0 - exp_sun_ra) * 3600.0;
    let d_sun_dec = (sun_eq.dec.to_degrees().0 - exp_sun_dec) * 3600.0;
    let d_moon_ra = (moon_eq.ra.to_degrees().0 - exp_moon_ra) * 3600.0;
    let d_moon_dec = (moon_eq.dec.to_degrees().0 - exp_moon_dec) * 3600.0;
    let d_moon_dist = moon_raw.distance_km().0 - 393_427.31;

    println!(
        "JPL DE421 vs visib.out: Sun dRA={d_sun_ra:+.2}\" dDec={d_sun_dec:+.2}\" | Moon dRA={d_moon_ra:+.2}\" dDec={d_moon_dec:+.2}\" dDist={d_moon_dist:+.2} km"
    );

    // visib.out prints RA rounded to whole seconds (15") and Dec to whole arcseconds (1")
    assert!(d_sun_ra.abs() < 15.0, "DE421 Sun dRA={d_sun_ra:.2}\"");
    assert!(d_sun_dec.abs() < 2.0, "DE421 Sun dDec={d_sun_dec:.2}\"");
    assert!(d_moon_ra.abs() < 15.0, "DE421 Moon dRA={d_moon_ra:.2}\"");
    assert!(d_moon_dec.abs() < 2.0, "DE421 Moon dDec={d_moon_dec:.2}\"");
    assert!(d_moon_dist.abs() < 5.0, "DE421 Moon dDist={d_moon_dist:.2} km");
}
