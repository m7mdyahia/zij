use zij_core::ephemeris::{AnalyticEphemeris, EphemerisProvider};
use zij_core::time::{CalendarDate, DeltaTProvider, IersBulletinADeltaT, TimeInstant};

fn main() {
    let dt_provider = IersBulletinADeltaT::builtin();
    let eph = AnalyticEphemeris;

    let date = CalendarDate::new(2026, 12, 13, 12.0).expect("valid date");
    let instant = TimeInstant::from_utc(date.to_jd(), &dt_provider);
    let sun = eph.solar_geocentric(instant.jd_tt).expect("solar state");
    let moon = eph.lunar_geocentric(instant.jd_tt).expect("lunar state");

    let (slon, slat, sdist) = sun.to_spherical_deg();
    let (mlon, mlat, mdist) = moon.to_spherical_deg();

    println!("Project Zij CLI — Milestone 1 Smoke Check");
    println!("Epoch UTC: 2026-12-13 12:00:00 (JD_UTC={:.5}, JDE={:.5})", instant.jd_utc.0, instant.jd_tt.0);
    println!("Delta T ({}): {:.3} s", dt_provider.name(), instant.delta_t.0);
    println!("Sun  ({}): lon={:.5} deg, lat={:.5} deg, dist={:.1} km", eph.name(), slon.0, slat.0, sdist.0);
    println!("Moon ({}): lon={:.5} deg, lat={:.5} deg, dist={:.2} km", eph.name(), mlon.0, mlat.0, mdist.0);
}
