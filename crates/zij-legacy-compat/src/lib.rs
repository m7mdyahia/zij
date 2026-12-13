//! Test-only compatibility crate reading `Accurate Times 5.7` `.ode` ephemeris tables
//! (`termfull.ode`, `elp.ode`, `mterm.ode`) to run Tier 1 bit-level domain parity tests
//! against `zij-core`. Never linked into production `zij-core` builds.

use std::path::Path;
use zij_core::ephemeris::{BodyState, EphemerisFrame, EphemerisProvider};
use zij_core::error::{Result, ZijError};
use zij_core::units::{constants::AU_KM, Degrees, JulianDay, Vec3};

#[derive(Debug, Clone, Copy)]
struct VsopTerm {
    a: f64,
    b: f64,
    c: f64,
}

#[derive(Debug, Clone, Copy)]
struct ElpMainTerm {
    a: f64,
    c0: f64,
    c1: f64,
    c2: f64,
    c3: f64,
    c4: f64,
}

#[derive(Debug, Clone, Copy)]
struct ElpPertTerm {
    a: f64,
    c0: f64,
    c1: f64,
}

#[derive(Debug, Clone, Copy)]
struct NutationTerm {
    d: f64,
    m: f64,
    mp: f64,
    f: f64,
    omega: f64,
    dpsi_0: f64,
    dpsi_t: f64,
    deps_0: f64,
    deps_t: f64,
}

/// Legacy Accurate Times 5.7 ephemeris backed by `termfull.ode`, `elp.ode`, and `mterm.ode`.
#[derive(Debug, Clone)]
pub struct LegacyOdeEphemeris {
    vsop_l: [Vec<VsopTerm>; 6],
    vsop_b: [Vec<VsopTerm>; 3],
    vsop_r: [Vec<VsopTerm>; 6],
    elp_lon_main: Vec<ElpMainTerm>,
    elp_lon_p0: Vec<ElpPertTerm>,
    elp_lon_p1: Vec<ElpPertTerm>,
    elp_lon_p2: Vec<ElpPertTerm>,
    elp_lat_main: Vec<ElpMainTerm>,
    elp_lat_p0: Vec<ElpPertTerm>,
    elp_lat_p1: Vec<ElpPertTerm>,
    elp_lat_p2: Vec<ElpPertTerm>,
    elp_dist_main: Vec<ElpMainTerm>,
    elp_dist_p0: Vec<ElpPertTerm>,
    elp_dist_p1: Vec<ElpPertTerm>,
    elp_dist_p2: Vec<ElpPertTerm>,
    nutation: Vec<NutationTerm>,
}

impl LegacyOdeEphemeris {
    /// Loads `termfull.ode`, `elp.ode`, and `mterm.ode` from an Accurate Times install directory.
    pub fn from_dir(dir: impl AsRef<Path>) -> Result<Self> {
        let d = dir.as_ref();
        let termfull = std::fs::read_to_string(d.join("termfull.ode"))?;
        let elp = std::fs::read_to_string(d.join("elp.ode"))?;
        let mterm = std::fs::read_to_string(d.join("mterm.ode"))?;
        Self::from_strings(&termfull, &elp, &mterm)
    }

    pub fn from_strings(termfull: &str, elp: &str, mterm: &str) -> Result<Self> {
        // 1. Parse termfull.ode (2,425 lines: L0..L5, B0..B2, R0..R5)
        let all_vsop: Vec<VsopTerm> = termfull
            .lines()
            .filter(|l| !l.trim().is_empty())
            .map(|l| {
                let mut it = l.split(',').map(|s| s.trim().parse::<f64>().unwrap_or(0.0));
                VsopTerm {
                    a: it.next().unwrap_or(0.0),
                    b: it.next().unwrap_or(0.0),
                    c: it.next().unwrap_or(0.0),
                }
            })
            .collect();
        if all_vsop.len() != 2425 {
            return Err(ZijError::InvalidSpkFormat(format!(
                "expected 2425 VSOP87D lines in termfull.ode, found {}",
                all_vsop.len()
            )));
        }
        let counts = [559, 341, 142, 22, 11, 5, 184, 99, 65, 526, 292, 139, 27, 10, 3];
        let mut cursor = 0usize;
        let mut take = |n: usize| -> Vec<VsopTerm> {
            let slice = all_vsop[cursor..cursor + n].to_vec();
            cursor += n;
            slice
        };
        let vsop_l = [
            take(counts[0]),
            take(counts[1]),
            take(counts[2]),
            take(counts[3]),
            take(counts[4]),
            take(counts[5]),
        ];
        let vsop_b = [take(counts[6]), take(counts[7]), take(counts[8])];
        let vsop_r = [
            take(counts[9]),
            take(counts[10]),
            take(counts[11]),
            take(counts[12]),
            take(counts[13]),
            take(counts[14]),
        ];

        // 2. Parse elp.ode (1,324 lines across 12 exact sub-blocks)
        let elp_lines: Vec<&str> = elp.lines().filter(|l| !l.trim().is_empty()).collect();
        if elp_lines.len() != 1324 {
            return Err(ZijError::InvalidSpkFormat(format!(
                "expected 1324 ELP lines in elp.ode, found {}",
                elp_lines.len()
            )));
        }
        let parse_main = |slice: &[&str]| -> Vec<ElpMainTerm> {
            slice
                .iter()
                .map(|l| {
                    let p: Vec<f64> = l.split_whitespace().map(|s| s.parse().unwrap_or(0.0)).collect();
                    ElpMainTerm {
                        a: p[1],
                        c0: p[2],
                        c1: p[3],
                        c2: p[4],
                        c3: p[5],
                        c4: p[6],
                    }
                })
                .collect()
        };
        let parse_pert = |slice: &[&str]| -> Vec<ElpPertTerm> {
            slice
                .iter()
                .map(|l| {
                    let p: Vec<f64> = l.split_whitespace().map(|s| s.parse().unwrap_or(0.0)).collect();
                    ElpPertTerm {
                        a: p[1],
                        c0: p[2],
                        c1: p[3],
                    }
                })
                .collect()
        };

        let elp_lon_main = parse_main(&elp_lines[0..218]);
        let elp_lon_p0 = parse_pert(&elp_lines[218..462]);
        let elp_lon_p1 = parse_pert(&elp_lines[462..616]);
        let elp_lon_p2 = parse_pert(&elp_lines[616..641]);

        let elp_lat_main = parse_main(&elp_lines[641..829]);
        let elp_lat_p0 = parse_pert(&elp_lines[829..893]);
        let elp_lat_p1 = parse_pert(&elp_lines[893..957]);
        let elp_lat_p2 = parse_pert(&elp_lines[957..969]);

        let elp_dist_main = parse_main(&elp_lines[969..1123]);
        let elp_dist_p0 = parse_pert(&elp_lines[1123..1237]);
        let elp_dist_p1 = parse_pert(&elp_lines[1237..1305]);
        let elp_dist_p2 = parse_pert(&elp_lines[1305..1324]);

        // 3. Parse mterm.ode lines 1..=63 (IAU 1980 Nutation)
        let mut nutation = Vec::with_capacity(63);
        for line in mterm.lines().filter(|l| !l.trim().is_empty()).take(63) {
            let p: Vec<f64> = line.split(',').map(|s| s.trim().parse().unwrap_or(0.0)).collect();
            nutation.push(NutationTerm {
                d: p[1],
                m: p[2],
                mp: p[3],
                f: p[4],
                omega: p[5],
                dpsi_0: p[6],
                dpsi_t: p[7],
                deps_0: p[8],
                deps_t: p[9],
            });
        }

        Ok(Self {
            vsop_l,
            vsop_b,
            vsop_r,
            elp_lon_main,
            elp_lon_p0,
            elp_lon_p1,
            elp_lon_p2,
            elp_lat_main,
            elp_lat_p0,
            elp_lat_p1,
            elp_lat_p2,
            elp_dist_main,
            elp_dist_p0,
            elp_dist_p1,
            elp_dist_p2,
            nutation,
        })
    }

    /// Computes IAU 1980 Nutation `(delta_psi_deg, delta_eps_deg)` matching `modobliquity`.
    pub fn nutation_deg(&self, jde: JulianDay) -> (f64, f64) {
        let t = jde.centuries_since_j2000();
        let t2 = t * t;
        let t3 = t2 * t;
        let d = 297.85036 + 445267.111480 * t - 0.0019142 * t2 + t3 / 189_474.0;
        let m = 357.52772 + 35999.050340 * t - 0.0001603 * t2 - t3 / 300_000.0;
        let mp = 134.96298 + 477198.867398 * t + 0.0086972 * t2 + t3 / 56_250.0;
        let f = 93.27191 + 483202.017538 * t - 0.0036825 * t2 + t3 / 327_270.0;
        let om = 125.04452 - 1934.136261 * t + 0.0020708 * t2 + t3 / 450_000.0;

        let mut dpsi = 0.0;
        let mut deps = 0.0;
        for term in &self.nutation {
            let arg = (term.d * d + term.m * m + term.mp * mp + term.f * f + term.omega * om).to_radians();
            dpsi += (term.dpsi_0 + term.dpsi_t * t) * arg.sin();
            deps += (term.deps_0 + term.deps_t * t) * arg.cos();
        }
        (dpsi / 36_000_000.0, deps / 36_000_000.0)
    }

    fn eval_vsop_series(blocks: &[Vec<VsopTerm>], tau: f64) -> f64 {
        let mut total = 0.0;
        let mut tau_pow = 1.0;
        for block in blocks {
            let sum: f64 = block.iter().map(|t| t.a * (t.b + t.c * tau).cos()).sum();
            total += sum * tau_pow;
            tau_pow *= tau;
        }
        total
    }
}

impl EphemerisProvider for LegacyOdeEphemeris {
    fn name(&self) -> &str {
        "Legacy-AccurateTimes-VSOP87D-ELP2000-85"
    }

    fn coverage_jd(&self) -> Option<(JulianDay, JulianDay)> {
        None
    }

    fn solar_geocentric(&self, jde: JulianDay) -> Result<BodyState> {
        let tau = jde.millennia_since_j2000();
        let t = 10.0 * tau;

        let l_rad = Self::eval_vsop_series(&self.vsop_l, tau);
        let b_rad = Self::eval_vsop_series(&self.vsop_b, tau);
        let r_au = Self::eval_vsop_series(&self.vsop_r, tau);

        let mut lon = Degrees(l_rad.to_degrees() + 180.0).normalize_360().0;
        let mut lat = -b_rad.to_degrees();

        // FK5 correction (Meeus eq. 25.9, verified in modcorsh)
        let lam_p = (lon - 1.397 * t - 0.00031 * t * t).to_radians();
        lon -= 0.09033 / 3600.0;
        lat += (0.03916 / 3600.0) * (lam_p.cos() - lam_p.sin());

        // Nutation + annual aberration (-20.4898" / R)
        let (dpsi, _) = self.nutation_deg(jde);
        lon = Degrees(lon + dpsi - (20.4898 / 3600.0) / r_au).normalize_360().0;

        let pos_km = Vec3::from_spherical(Degrees(lon).to_radians(), Degrees(lat).to_radians(), r_au * AU_KM);
        Ok(BodyState {
            position_km: pos_km,
            velocity_km_s: None,
            frame: EphemerisFrame::ApparentEclipticOfDate,
        })
    }

    fn lunar_geocentric(&self, jde: JulianDay) -> Result<BodyState> {
        let t = jde.centuries_since_j2000();
        let t2 = t * t;
        let t3 = t2 * t;
        let t4 = t3 * t;

        let eval_main = |terms: &[ElpMainTerm], use_cos: bool| -> f64 {
            terms
                .iter()
                .map(|m| {
                    let arg = (m.c0 + m.c1 * t + m.c2 * 1e-4 * t2 + m.c3 * 1e-6 * t3 + m.c4 * 1e-8 * t4)
                        .to_radians();
                    m.a * if use_cos { arg.cos() } else { arg.sin() }
                })
                .sum()
        };
        let eval_pert = |terms: &[ElpPertTerm], use_cos: bool| -> f64 {
            terms
                .iter()
                .map(|p| {
                    let arg = (p.c0 + p.c1 * t).to_radians();
                    p.a * if use_cos { arg.cos() } else { arg.sin() }
                })
                .sum()
        };

        // ELP 2000-85 perturbation blocks: p0 scaled by 1e-4 (lon/lat) or 1e-1? Wait:
        // In elp.ode: lon p0 first term is 3.95801 (which is 0.000395801 deg -> 1e-4!),
        // p1 first term is 0.46578 (1e-4 * t!), p2 first term is 13.53 (1e-6 * t^2!).
        let w1 = 218.31665 + 481267.88134 * t - 13.268e-4 * t2 + 1.8561e-6 * t3 - 1.534e-8 * t4;
        let lon_main = eval_main(&self.elp_lon_main, false);
        let lon_pert = eval_pert(&self.elp_lon_p0, false) * 1e-4
            + eval_pert(&self.elp_lon_p1, false) * 1e-4 * t
            + eval_pert(&self.elp_lon_p2, false) * 1e-6 * t2;

        let lat_main = eval_main(&self.elp_lat_main, false);
        let lat_pert = eval_pert(&self.elp_lat_p0, false) * 1e-4
            + eval_pert(&self.elp_lat_p1, false) * 1e-4 * t
            + eval_pert(&self.elp_lat_p2, false) * 1e-6 * t2;

        let dist_main = eval_main(&self.elp_dist_main, true);
        let dist_pert = eval_pert(&self.elp_dist_p0, true)
            + eval_pert(&self.elp_dist_p1, true) * t
            + eval_pert(&self.elp_dist_p2, true) * 1e-2 * t2;

        let (dpsi, _) = self.nutation_deg(jde);
        let lon = Degrees(w1 + lon_main + lon_pert + dpsi).normalize_360().0;
        let lat = lat_main + lat_pert;
        let dist_km = 385_000.57 + dist_main + dist_pert;

        let pos_km = Vec3::from_spherical(Degrees(lon).to_radians(), Degrees(lat).to_radians(), dist_km);
        Ok(BodyState {
            position_km: pos_km,
            velocity_km_s: None,
            frame: EphemerisFrame::ApparentEclipticOfDate,
        })
    }
}
