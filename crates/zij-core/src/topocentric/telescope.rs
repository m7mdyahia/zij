//! Telescope crescent-limb pointing solver (`frmtele` parity + explainable trace).
//!
//! Computes exact Sun, Moon Center, and Crescent Limb coordinates with selectable
//! `Airless` vs `Refracted` and `JNow` vs `J2000` modes.

use crate::ephemeris::EphemerisProvider;
use crate::error::Result;
use crate::frames::{
    body_state_to_apparent_equatorial, gast_iau2006, jnow_to_j2000_equatorial,
    mean_obliquity_iau2006, nutation_iau2000b, EquatorialCoords,
};
use crate::refraction::RefractionModel;
use crate::time::TimeInstant;
use crate::topocentric::parallax::{
    equatorial_to_horizontal, geocentric_to_topocentric_equatorial, horizontal_to_equatorial,
    moon_semi_diameter, HorizontalCoords,
};
use crate::trace::{ExplainableResult, ModelProvenance, TraceStep};
use crate::units::{ObserverLocation, Radians};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// Whether telescope coordinates include atmospheric refraction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RefractionMode {
    /// Geometric (airless) coordinates, for GoTo mounts with internal refraction compensation.
    Airless,
    /// Apparent refracted coordinates, for mounts that slew directly to input coordinates.
    Refracted,
}

/// Equatorial reference epoch for telescope coordinates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum EpochMode {
    /// True Equator and Equinox of Date (`JNow`).
    JNow,
    /// Mean Equator and Equinox of J2000.0 (`J2000`).
    J2000,
}

/// Equatorial + Horizontal coordinates for one sky target (Sun, Moon center, or Crescent limb).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct SkyTargetCoords {
    pub equatorial: EquatorialCoords,
    pub horizontal: HorizontalCoords,
}

/// Complete telescope pointing output for crescent observation.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct TelescopePointing {
    pub sun: SkyTargetCoords,
    pub moon_center: SkyTargetCoords,
    pub crescent_limb: SkyTargetCoords,
    /// Position angle of Moon's bright limb `chi` (radians, East of North).
    pub bright_limb_pa: Radians,
    /// Parallactic angle `q` (radians).
    pub parallactic_angle: Radians,
    /// Bright-limb orientation angle relative to zenith `gamma = chi - q` (radians, `[0, 2*pi)`).
    pub zenith_limb_angle: Radians,
    /// Apparent topocentric lunar semi-diameter (radians).
    pub moon_semi_diameter: Radians,
    pub moon_above_horizon: bool,
}

/// Position angle of the Moon's bright limb `chi` (Meeus eq. 48.5), in radians `[0, 2*pi)`.
pub fn bright_limb_position_angle(sun: EquatorialCoords, moon: EquatorialCoords) -> Radians {
    let da = sun.ra.0 - moon.ra.0;
    let (sda, cda) = da.sin_cos();
    let (sds, cds) = sun.dec.sin_cos();
    let (sdm, cdm) = moon.dec.sin_cos();
    let chi = (cds * sda).atan2(sds * cdm - cds * sdm * cda).rem_euclid(2.0 * PI);
    Radians(chi)
}

/// Parallactic angle `q` of a celestial body (Meeus eq. 14.1), in radians.
pub fn parallactic_angle(
    body: EquatorialCoords,
    gast: Radians,
    observer: &ObserverLocation,
) -> Radians {
    let phi = observer.latitude.to_radians().0;
    let lon_e = observer.longitude.to_radians().0;
    let h = gast.0 + lon_e - body.ra.0;
    let (sh, ch) = h.sin_cos();
    let (sd, cd) = body.dec.sin_cos();
    let q = sh.atan2(phi.tan() * cd - sd * ch);
    Radians(q)
}

/// Computes Sun, Moon Center, and Crescent Limb coordinates for telescope slewing.
pub fn compute_telescope_pointing(
    instant: TimeInstant,
    observer: &ObserverLocation,
    ephemeris: &dyn EphemerisProvider,
    refraction: &dyn RefractionModel,
    refraction_mode: RefractionMode,
    epoch_mode: EpochMode,
) -> Result<ExplainableResult<TelescopePointing>> {
    let jde = instant.jd_tt;
    let nut = nutation_iau2000b(jde);
    let true_eps = Radians(mean_obliquity_iau2006(jde).0 + nut.deps.0);
    let gast = gast_iau2006(instant.jd_ut1, jde);

    let sun_geo = body_state_to_apparent_equatorial(ephemeris.solar_geocentric(jde)?, jde, true_eps);
    let moon_geo = body_state_to_apparent_equatorial(ephemeris.lunar_geocentric(jde)?, jde, true_eps);

    let sun_topo = geocentric_to_topocentric_equatorial(sun_geo, gast, observer);
    let moon_topo = geocentric_to_topocentric_equatorial(moon_geo, gast, observer);

    let sun_hz = equatorial_to_horizontal(sun_topo, gast, observer);
    let moon_hz = equatorial_to_horizontal(moon_topo, gast, observer);

    let chi = bright_limb_position_angle(sun_topo, moon_topo);
    let q = parallactic_angle(moon_topo, gast, observer);
    let gamma = Radians((chi.0 - q.0).rem_euclid(2.0 * PI));
    let sd_moon = moon_semi_diameter(moon_topo.distance_km);

    // Offset Moon center by lunar semi-diameter along the bright-limb zenith angle
    let alt_cres = Radians(moon_hz.altitude.0 + sd_moon.0 * gamma.0.cos());
    let cos_alt = moon_hz.altitude.0.cos().max(1e-6);
    let az_cres = Radians((moon_hz.azimuth.0 + (sd_moon.0 * gamma.0.sin()) / cos_alt).rem_euclid(2.0 * PI));
    let cres_hz = HorizontalCoords {
        altitude: alt_cres,
        azimuth: az_cres,
    };

    let finalize = |hz: HorizontalCoords, eq_jnow: EquatorialCoords| -> SkyTargetCoords {
        let (final_hz, mut final_eq) = match refraction_mode {
            RefractionMode::Airless => (hz, eq_jnow),
            RefractionMode::Refracted => {
                let app_alt = refraction.geometric_to_apparent(hz.altitude, observer);
                let ref_hz = HorizontalCoords {
                    altitude: app_alt,
                    azimuth: hz.azimuth,
                };
                let ref_eq = horizontal_to_equatorial(ref_hz, gast, observer, eq_jnow.distance_km);
                (ref_hz, ref_eq)
            }
        };
        if epoch_mode == EpochMode::J2000 {
            final_eq = jnow_to_j2000_equatorial(final_eq, jde);
        }
        SkyTargetCoords {
            equatorial: final_eq,
            horizontal: final_hz,
        }
    };

    let cres_eq_jnow = horizontal_to_equatorial(cres_hz, gast, observer, moon_topo.distance_km);
    let sun_out = finalize(sun_hz, sun_topo);
    let moon_out = finalize(moon_hz, moon_topo);
    let cres_out = finalize(cres_hz, cres_eq_jnow);

    let pointing = TelescopePointing {
        sun: sun_out,
        moon_center: moon_out,
        crescent_limb: cres_out,
        bright_limb_pa: chi,
        parallactic_angle: q,
        zenith_limb_angle: gamma,
        moon_semi_diameter: sd_moon,
        moon_above_horizon: moon_out.horizontal.altitude.0 > 0.0,
    };

    let prov = ModelProvenance {
        ephemeris: ephemeris.name().to_string(),
        delta_t: format!("{:.3}s", instant.delta_t.0),
        frame: match epoch_mode {
            EpochMode::JNow => "IAU-2006-2000B-JNow".into(),
            EpochMode::J2000 => "IAU-2006-2000B-J2000".into(),
        },
        refraction: match refraction_mode {
            RefractionMode::Airless => "Airless".into(),
            RefractionMode::Refracted => refraction.name().to_string(),
        },
    };

    let trace = vec![
        TraceStep::new("bright_limb_pa_deg", "Moon Bright-Limb Position Angle (chi)", chi.to_degrees().0, "deg")
            .with_citation("Meeus-Eq-48.5"),
        TraceStep::new("parallactic_angle_deg", "Parallactic Angle (q)", q.to_degrees().0, "deg")
            .with_citation("Meeus-Eq-14.1"),
        TraceStep::new("zenith_limb_angle_deg", "Bright-Limb Zenith Angle (chi - q)", gamma.to_degrees().0, "deg"),
        TraceStep::new("moon_sd_arcmin", "Topocentric Lunar Semi-Diameter", sd_moon.to_degrees().0 * 60.0, "arcmin"),
    ];

    Ok(ExplainableResult::new(pointing, prov).with_trace(trace))
}
