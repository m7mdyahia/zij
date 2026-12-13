use crate::data_manager::AppState;
use crate::ObserverDto;
use serde::{Deserialize, Serialize};
use tauri::State;
use zij_core::events::rise_set::BodyKind;
use zij_core::events::solver::apparent_equatorial;
use zij_core::frames::gast_iau2006;
use zij_core::refraction::{HohenkerkSinclairRefraction, RefractionModel};
use zij_core::time::{CalendarDate, TimeInstant};
use zij_core::topocentric::{equatorial_to_horizontal, geocentric_to_topocentric_equatorial};
use zij_core::units::constants::AU_KM;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NasaVerifyRequest {
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub hour_utc: f64,
    /// `"sun"` or `"moon"`
    pub body: String,
    /// `true` => `APPARENT='REFRACTED'`, `false` => `APPARENT='AIRLESS'`
    pub refracted: bool,
    pub observer: ObserverDto,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PositionReadout {
    pub ra_deg: f64,
    pub dec_deg: f64,
    pub alt_deg: f64,
    pub az_deg: f64,
    pub distance_km: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NasaVerificationDeltas {
    pub d_ra_arcsec: f64,
    pub d_dec_arcsec: f64,
    pub d_alt_arcsec: f64,
    pub d_az_arcsec: f64,
    pub d_dist_km: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NasaVerificationResult {
    pub body: String,
    pub refracted: bool,
    pub jd_utc: f64,
    pub zij_ephemeris: String,
    pub zij_delta_t: String,
    pub zij: PositionReadout,
    pub nasa: PositionReadout,
    pub deltas: NasaVerificationDeltas,
    pub horizons_url: String,
}

#[derive(Debug, Deserialize)]
struct HorizonsApiJson {
    result: Option<String>,
    error: Option<String>,
}

fn wrap_angle_diff_deg(a: f64, b: f64) -> f64 {
    let mut d = (a - b) % 360.0;
    if d > 180.0 {
        d -= 360.0;
    } else if d < -180.0 {
        d += 360.0;
    }
    d
}

/// Parses the first CSV row between `$$SOE` and `$$EOE` from a NASA Horizons JSON `result` string.
pub fn parse_horizons_csv_row(result_text: &str) -> Result<PositionReadout, String> {
    let mut in_soe = false;
    for line in result_text.lines() {
        let trimmed = line.trim();
        if trimmed == "$$SOE" {
            in_soe = true;
            continue;
        }
        if trimmed == "$$EOE" {
            break;
        }
        if in_soe && !trimmed.is_empty() {
            let cols: Vec<&str> = trimmed.split(',').map(|s| s.trim()).collect();
            if cols.len() < 8 {
                return Err(format!("Unexpected Horizons CSV row ({} cols): {trimmed}", cols.len()));
            }
            let ra_deg = cols[3]
                .parse::<f64>()
                .map_err(|e| format!("Failed parsing Horizons RA '{}': {e}", cols[3]))?;
            let dec_deg = cols[4]
                .parse::<f64>()
                .map_err(|e| format!("Failed parsing Horizons Dec '{}': {e}", cols[4]))?;
            let az_deg = cols[5]
                .parse::<f64>()
                .map_err(|e| format!("Failed parsing Horizons Az '{}': {e}", cols[5]))?;
            let alt_deg = cols[6]
                .parse::<f64>()
                .map_err(|e| format!("Failed parsing Horizons Elev '{}': {e}", cols[6]))?;
            let dist_au = cols[7]
                .parse::<f64>()
                .map_err(|e| format!("Failed parsing Horizons delta '{}': {e}", cols[7]))?;
            return Ok(PositionReadout {
                ra_deg,
                dec_deg,
                alt_deg,
                az_deg,
                distance_km: dist_au * AU_KM,
            });
        }
    }
    Err("No $$SOE..$$EOE data block found in NASA Horizons response".into())
}

#[tauri::command]
pub async fn verify_vs_nasa_horizons(
    req: NasaVerifyRequest,
    state: State<'_, AppState>,
) -> Result<NasaVerificationResult, String> {
    let observer = req.observer.to_location_for_date(req.year, req.month, req.day)?;
    let date = CalendarDate::new(req.year, req.month, req.day, req.hour_utc)
        .map_err(|e| e.to_string())?;
    let jd_utc = date.to_jd();

    let (eph, dt_provider) = state.snapshot_providers(req.observer.delta_t_model.as_deref());
    let instant = TimeInstant::from_utc(jd_utc, dt_provider.as_ref());
    let gast = gast_iau2006(instant.jd_ut1, instant.jd_tt);

    let (body_kind, cmd_id, body_label) = if req.body.eq_ignore_ascii_case("moon") {
        (BodyKind::Moon, "301", "Moon")
    } else {
        (BodyKind::Sun, "10", "Sun")
    };

    let geo = apparent_equatorial(eph.as_ref(), body_kind, instant.jd_tt)
        .map_err(|e| e.to_string())?;
    let topo = geocentric_to_topocentric_equatorial(geo, gast, &observer);
    let hz = equatorial_to_horizontal(topo, gast, &observer);

    let refr = HohenkerkSinclairRefraction;
    let alt_deg = if req.refracted {
        let r = refr.refraction_from_geometric(hz.altitude, &observer);
        (hz.altitude.0 + r.0).to_degrees()
    } else {
        hz.altitude.to_degrees().0
    };

    let zij = PositionReadout {
        ra_deg: topo.ra.to_degrees().normalize_360().0,
        dec_deg: topo.dec.to_degrees().0,
        alt_deg,
        az_deg: hz.azimuth.to_degrees().normalize_360().0,
        distance_km: topo.distance_km,
    };

    let elev_km = observer.elevation.0 / 1000.0;
    let apparent_mode = if req.refracted { "REFRACTED" } else { "AIRLESS" };
    let horizons_url = format!(
        "https://ssd.jpl.nasa.gov/api/horizons.api?format=json&MAKE_EPHEM=YES&EPHEM_TYPE=OBSERVER&COMMAND='{}'&CENTER='coord@399'&COORD_TYPE='GEODETIC'&SITE_COORD='{:.6},{:.6},{:.4}'&TLIST='{:.8}'&QUANTITIES='2,4,20'&ANG_FORMAT='DEG'&APPARENT='{}'&CSV_FORMAT='YES'",
        cmd_id,
        observer.longitude.0,
        observer.latitude.0,
        elev_km,
        jd_utc.0,
        apparent_mode
    );

    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(20))
        .user_agent("Project-Zij-Desktop/0.1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(&horizons_url)
        .send()
        .await
        .map_err(|e| format!("NASA Horizons request failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("NASA Horizons returned HTTP {}", resp.status()));
    }

    let payload: HorizonsApiJson = resp
        .json()
        .await
        .map_err(|e| format!("Failed decoding NASA Horizons JSON: {e}"))?;
    if let Some(err) = payload.error {
        return Err(format!("NASA Horizons API error: {err}"));
    }
    let result_text = payload
        .result
        .ok_or_else(|| "NASA Horizons response missing 'result' field".to_string())?;
    let nasa = parse_horizons_csv_row(&result_text)?;

    let deltas = NasaVerificationDeltas {
        d_ra_arcsec: wrap_angle_diff_deg(zij.ra_deg, nasa.ra_deg) * 3600.0,
        d_dec_arcsec: (zij.dec_deg - nasa.dec_deg) * 3600.0,
        d_alt_arcsec: (zij.alt_deg - nasa.alt_deg) * 3600.0,
        d_az_arcsec: wrap_angle_diff_deg(zij.az_deg, nasa.az_deg) * 3600.0,
        d_dist_km: zij.distance_km - nasa.distance_km,
    };

    Ok(NasaVerificationResult {
        body: body_label.to_string(),
        refracted: req.refracted,
        jd_utc: jd_utc.0,
        zij_ephemeris: eph.name().to_string(),
        zij_delta_t: dt_provider.name().to_string(),
        zij,
        nasa,
        deltas,
        horizons_url,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data_manager::AppState;

    #[test]
    fn parses_sample_horizons_csv_output() {
        let sample = "\
$$SOE
 2026-Dec-13 12:00, , , 260.75248, -23.16881, 206.798431, 33.439120, 0.98431234567890,
$$EOE";
        let row = parse_horizons_csv_row(sample).unwrap();
        assert!((row.ra_deg - 260.75248).abs() < 1e-6);
        assert!((row.dec_deg - (-23.16881)).abs() < 1e-6);
        assert!((row.az_deg - 206.798431).abs() < 1e-6);
        assert!((row.alt_deg - 33.439120).abs() < 1e-6);
        assert!((row.distance_km - 0.98431234567890 * AU_KM).abs() < 1e-3);
    }

    #[test]
    #[ignore = "requires live network access to ssd.jpl.nasa.gov"]
    fn live_verify_cairo_sun_and_moon_vs_nasa_horizons() {
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        rt.block_on(async {
        let state = AppState::initialize(std::env::temp_dir().join("zij-test-data"));
        let obs = ObserverDto {
            latitude_deg: 30.0569,
            longitude_deg: 31.2228,
            elevation_m: 50.0,
            utc_offset_hours: 2.0,
            timezone_iana: Some("Africa/Cairo".into()),
            city_diameter_km: 0.0,
            city_shift_mode: "CenterSymmetric".into(),
            pressure_mbar: 1010.0,
            temperature_c: 10.0,
            humidity_pct: 60.0,
            lapse_rate_k_per_m: 0.0065,
            wavelength_um: 0.574,
            delta_t_model: Some("iers".into()),
            atmosphere_enabled: true,
        };

        let (eph, dt_provider) = state.snapshot_providers(Some("iers"));
        let date = CalendarDate::new(2026, 12, 13, 12.0).unwrap();
        let jd_utc = date.to_jd();
        let instant = TimeInstant::from_utc(jd_utc, dt_provider.as_ref());
        let gast = gast_iau2006(instant.jd_ut1, instant.jd_tt);
        let loc = obs.to_location().unwrap();

        let client = reqwest::Client::builder()
            .user_agent("Project-Zij-Desktop/0.1.0")
            .build()
            .unwrap();

        for (body_kind, cmd_id, label) in [(BodyKind::Sun, "10", "Sun"), (BodyKind::Moon, "301", "Moon")] {
            let geo = apparent_equatorial(eph.as_ref(), body_kind, instant.jd_tt).unwrap();
            let topo = geocentric_to_topocentric_equatorial(geo, gast, &loc);
            let hz = equatorial_to_horizontal(topo, gast, &loc);
            let zij = PositionReadout {
                ra_deg: topo.ra.to_degrees().normalize_360().0,
                dec_deg: topo.dec.to_degrees().0,
                alt_deg: hz.altitude.to_degrees().0,
                az_deg: hz.azimuth.to_degrees().normalize_360().0,
                distance_km: topo.distance_km,
            };

            let url = format!(
                "https://ssd.jpl.nasa.gov/api/horizons.api?format=json&MAKE_EPHEM=YES&EPHEM_TYPE=OBSERVER&COMMAND='{}'&CENTER='coord@399'&COORD_TYPE='GEODETIC'&SITE_COORD='{:.6},{:.6},{:.4}'&TLIST='{:.8}'&QUANTITIES='2,4,20'&ANG_FORMAT='DEG'&APPARENT='AIRLESS'&CSV_FORMAT='YES'",
                cmd_id, loc.longitude.0, loc.latitude.0, loc.elevation.0 / 1000.0, jd_utc.0
            );
            let payload: HorizonsApiJson = client.get(&url).send().await.unwrap().json().await.unwrap();
            let nasa = parse_horizons_csv_row(payload.result.as_deref().unwrap()).unwrap();

            let d_ra = wrap_angle_diff_deg(zij.ra_deg, nasa.ra_deg) * 3600.0;
            let d_dec = (zij.dec_deg - nasa.dec_deg) * 3600.0;
            let d_alt = (zij.alt_deg - nasa.alt_deg) * 3600.0;
            let d_az = wrap_angle_diff_deg(zij.az_deg, nasa.az_deg) * 3600.0;
            let d_dist = zij.distance_km - nasa.distance_km;

            println!(
                "LIVE NASA VERIFY [{label}] ({}) -> dRA={d_ra:+.2}\" dDec={d_dec:+.2}\" dAlt={d_alt:+.2}\" dAz={d_az:+.2}\" dDist={d_dist:+.2} km",
                eph.name()
            );
            assert!(d_dec.abs() < 15.0, "{label} dDec too large: {d_dec}");
            assert!(d_alt.abs() < 15.0, "{label} dAlt too large: {d_alt}");
        }
        });
    }
}
