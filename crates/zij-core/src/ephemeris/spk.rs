//! Pure-Rust, WASM-compatible NAIF DAF/SPK Type 2 (Chebyshev polynomial) kernel reader.
//!
//! Supports NASA JPL DE440, DE440s, DE421, DE430, and custom Sun/Moon/Earth-sliced `.bsp` kernels
//! directly from `&[u8]` or `impl Read + Seek` with zero C/FFI dependencies.

use crate::ephemeris::{BodyState, EphemerisFrame, EphemerisProvider};
use crate::error::{Result, ZijError};
use crate::units::{JulianDay, Vec3};
use std::io::{Read, Seek, SeekFrom};

/// Standard NAIF body IDs used by JPL DE ephemerides.
pub mod naif_id {
    pub const SSB: i32 = 0;
    pub const EMB: i32 = 3;
    pub const SUN: i32 = 10;
    pub const MOON: i32 = 301;
    pub const EARTH: i32 = 399;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Endian {
    Little,
    Big,
}

impl Endian {
    #[inline]
    fn read_i32(self, b: &[u8]) -> i32 {
        let arr: [u8; 4] = [b[0], b[1], b[2], b[3]];
        match self {
            Endian::Little => i32::from_le_bytes(arr),
            Endian::Big => i32::from_be_bytes(arr),
        }
    }

    #[inline]
    fn read_f64(self, b: &[u8]) -> f64 {
        let arr: [u8; 8] = [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]];
        match self {
            Endian::Little => f64::from_le_bytes(arr),
            Endian::Big => f64::from_be_bytes(arr),
        }
    }
}

/// Metadata for a single SPK Type 2 segment (position-only Chebyshev polynomials, km & km/s).
#[derive(Debug, Clone)]
struct SpkType2Segment {
    target: i32,
    center: i32,
    start_et: f64,
    end_et: f64,
    /// 1-based DAF double-precision word index of the first record.
    init_word: usize,
    /// Epoch of the first record (ET seconds past J2000).
    init_et: f64,
    /// Duration of each Chebyshev interval in seconds.
    intlen: f64,
    /// Number of f64 values per record (`2 + 3 * num_coeffs`).
    rsize: usize,
    /// Number of Chebyshev intervals in this segment.
    n_records: usize,
}

/// Pure-Rust JPL DE / NAIF SPK Type 2 ephemeris provider.
#[derive(Debug, Clone)]
pub struct SpkEphemeris {
    label: String,
    endian: Endian,
    raw: Vec<u8>,
    segments: Vec<SpkType2Segment>,
    min_et: f64,
    max_et: f64,
}

impl SpkEphemeris {
    /// Parses a NAIF DAF/SPK `.bsp` binary from an in-memory byte slice (WASM-clean).
    pub fn from_bytes(label: impl Into<String>, bytes: Vec<u8>) -> Result<Self> {
        if bytes.len() < 1024 {
            return Err(ZijError::InvalidSpkFormat("file smaller than 1024-byte DAF record".into()));
        }
        let locidw = std::str::from_utf8(&bytes[0..8]).unwrap_or("");
        if !locidw.starts_with("DAF/SPK") {
            return Err(ZijError::InvalidSpkFormat(format!(
                "expected 'DAF/SPK ' header, found {:?}",
                locidw
            )));
        }

        // Detect endianness from LOCFMT at bytes 88..96 (or fallback to ND=2 check)
        let locfmt = std::str::from_utf8(&bytes[88..96]).unwrap_or("");
        let endian = if locfmt.starts_with("BIG-IEEE") {
            Endian::Big
        } else if locfmt.starts_with("LTL-IEEE") {
            Endian::Little
        } else {
            let nd_le = i32::from_le_bytes([bytes[8], bytes[9], bytes[10], bytes[11]]);
            if nd_le == 2 {
                Endian::Little
            } else {
                Endian::Big
            }
        };

        let nd = endian.read_i32(&bytes[8..12]);
        let ni = endian.read_i32(&bytes[12..16]);
        if nd != 2 || ni != 6 {
            return Err(ZijError::InvalidSpkFormat(format!(
                "unsupported DAF summary dimensions ND={nd}, NI={ni} (expected ND=2, NI=6)"
            )));
        }

        let mut fward = endian.read_i32(&bytes[76..80]) as usize;
        if fward == 0 {
            return Err(ZijError::InvalidSpkFormat("empty DAF summary chain (FWARD=0)".into()));
        }

        // Summary size in 8-byte f64 words: ND + ceil(NI / 2) = 2 + 3 = 5 words = 40 bytes
        let sum_bytes = ((nd as usize) + (ni as usize).div_ceil(2)) * 8;
        let mut segments = Vec::new();
        let mut min_et = f64::INFINITY;
        let mut max_et = f64::NEG_INFINITY;

        // Walk the linked list of 1024-byte DAF summary records
        let mut guard = 0usize;
        while fward != 0 {
            guard += 1;
            if guard > 10_000 {
                return Err(ZijError::InvalidSpkFormat("cycle detected in DAF summary chain".into()));
            }
            let rec_off = (fward - 1) * 1024;
            if rec_off + 1024 > bytes.len() {
                return Err(ZijError::InvalidSpkFormat(format!(
                    "summary record {fward} out of file bounds"
                )));
            }
            let next_rec = endian.read_f64(&bytes[rec_off..rec_off + 8]) as usize;
            let nsum = endian.read_f64(&bytes[rec_off + 16..rec_off + 24]) as usize;

            for i in 0..nsum {
                let off = rec_off + 24 + i * sum_bytes;
                if off + sum_bytes > rec_off + 1024 {
                    break;
                }
                let start_et = endian.read_f64(&bytes[off..off + 8]);
                let end_et = endian.read_f64(&bytes[off + 8..off + 16]);
                let target = endian.read_i32(&bytes[off + 16..off + 20]);
                let center = endian.read_i32(&bytes[off + 20..off + 24]);
                let _frame = endian.read_i32(&bytes[off + 24..off + 28]);
                let spk_type = endian.read_i32(&bytes[off + 28..off + 32]);
                let raw_init = endian.read_i32(&bytes[off + 32..off + 36]);
                let raw_final = endian.read_i32(&bytes[off + 36..off + 40]);

                if spk_type != 2 {
                    continue;
                }
                if raw_init < 1 || raw_final < raw_init + 4 {
                    return Err(ZijError::InvalidSpkFormat(format!(
                        "segment target={target} invalid word bounds [{raw_init}..{raw_final}]"
                    )));
                }
                let init_word = raw_init as usize;
                let final_word = raw_final as usize;
                if final_word.checked_mul(8).is_none_or(|b| b > bytes.len()) {
                    return Err(ZijError::InvalidSpkFormat(format!(
                        "segment target={target} word range [{init_word}..{final_word}] exceeds file length"
                    )));
                }
                // Type 2 directory occupies the last 4 f64 words of the segment:
                // [INIT, INTLEN, RSIZE, N]
                let dir_off = (final_word - 4) * 8;
                let init_et = endian.read_f64(&bytes[dir_off..dir_off + 8]);
                let intlen = endian.read_f64(&bytes[dir_off + 8..dir_off + 16]);
                let rsize_f = endian.read_f64(&bytes[dir_off + 16..dir_off + 24]);
                let n_rec_f = endian.read_f64(&bytes[dir_off + 24..dir_off + 32]);

                if !init_et.is_finite()
                    || !intlen.is_finite()
                    || !rsize_f.is_finite()
                    || !n_rec_f.is_finite()
                    || rsize_f < 5.0
                    || n_rec_f < 1.0
                    || intlen <= 0.0
                {
                    return Err(ZijError::InvalidSpkFormat(format!(
                        "invalid Type 2 directory for target={target}: rsize={rsize_f}, n={n_rec_f}, intlen={intlen}"
                    )));
                }
                let rsize = rsize_f as usize;
                let n_records = n_rec_f as usize;
                let end_rec = (init_word - 1)
                    .checked_add(n_records.saturating_mul(rsize));
                if !(rsize - 2).is_multiple_of(3) || end_rec.is_none_or(|e| e > final_word - 4) {
                    return Err(ZijError::InvalidSpkFormat(format!(
                        "invalid Type 2 record span for target={target}: rsize={rsize}, n={n_records}"
                    )));
                }

                min_et = min_et.min(start_et);
                max_et = max_et.max(end_et);
                segments.push(SpkType2Segment {
                    target,
                    center,
                    start_et,
                    end_et,
                    init_word,
                    init_et,
                    intlen,
                    rsize,
                    n_records,
                });
            }
            fward = next_rec;
        }

        if segments.is_empty() {
            return Err(ZijError::InvalidSpkFormat(
                "no SPK Type 2 Chebyshev segments found".into(),
            ));
        }

        Ok(Self {
            label: label.into(),
            endian,
            raw: bytes,
            segments,
            min_et,
            max_et,
        })
    }

    /// Reads a NAIF DAF/SPK `.bsp` stream from any `Read + Seek` source (WASM-clean).
    pub fn from_reader<R: Read + Seek>(label: impl Into<String>, mut reader: R) -> Result<Self> {
        reader
            .seek(SeekFrom::Start(0))
            .map_err(|e| ZijError::InvalidSpkFormat(format!("seek failed: {e}")))?;
        let mut bytes = Vec::new();
        reader
            .read_to_end(&mut bytes)
            .map_err(|e| ZijError::InvalidSpkFormat(format!("read failed: {e}")))?;
        Self::from_bytes(label, bytes)
    }

    /// Loads a `.bsp` kernel from a local filesystem path (`std-fs` feature).
    #[cfg(feature = "std-fs")]
    pub fn from_file(path: impl AsRef<std::path::Path>) -> Result<Self> {
        let p = path.as_ref();
        let label = p
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("JPL-SPK")
            .to_string();
        let bytes = std::fs::read(p)?;
        Self::from_bytes(label, bytes)
    }

    /// Evaluates a single direct segment `(target relative to center)` at `et` (TDB seconds past J2000).
    pub fn evaluate_direct(&self, target: i32, center: i32, et: f64) -> Result<(Vec3, Vec3)> {
        let seg = self
            .segments
            .iter()
            .rev() // NAIF convention: later segments override earlier ones
            .find(|s| s.target == target && s.center == center && et >= s.start_et && et <= s.end_et)
            .ok_or(ZijError::MissingEphemerisSegment { target, center, et })?;

        let mut rec_idx = ((et - seg.init_et) / seg.intlen).floor() as isize;
        if rec_idx < 0 {
            rec_idx = 0;
        } else if (rec_idx as usize) >= seg.n_records {
            rec_idx = (seg.n_records - 1) as isize;
        }
        let rec_word = (seg.init_word - 1) + (rec_idx as usize) * seg.rsize;
        let rec_off = rec_word * 8;

        let mid = self.endian.read_f64(&self.raw[rec_off..rec_off + 8]);
        let radius = self.endian.read_f64(&self.raw[rec_off + 8..rec_off + 16]);
        let n_coeff = (seg.rsize - 2) / 3;
        let tau = (et - mid) / radius;

        let eval_axis = |axis: usize| -> (f64, f64) {
            let base = rec_off + (2 + axis * n_coeff) * 8;
            let mut t_prev2 = 1.0_f64;
            let mut t_prev1 = tau;
            let mut dt_prev2 = 0.0_f64;
            let mut dt_prev1 = 1.0_f64;

            let c0 = self.endian.read_f64(&self.raw[base..base + 8]);
            let mut pos = c0;
            let mut vel = 0.0_f64;
            if n_coeff > 1 {
                let c1 = self.endian.read_f64(&self.raw[base + 8..base + 16]);
                pos += c1 * t_prev1;
                vel += c1 * dt_prev1;
            }
            for k in 2..n_coeff {
                let ck = self.endian.read_f64(&self.raw[base + k * 8..base + (k + 1) * 8]);
                let tk = 2.0 * tau * t_prev1 - t_prev2;
                let dtk = 2.0 * t_prev1 + 2.0 * tau * dt_prev1 - dt_prev2;
                pos += ck * tk;
                vel += ck * dtk;
                t_prev2 = t_prev1;
                t_prev1 = tk;
                dt_prev2 = dt_prev1;
                dt_prev1 = dtk;
            }
            (pos, vel / radius)
        };

        let (px, vx) = eval_axis(0);
        let (py, vy) = eval_axis(1);
        let (pz, vz) = eval_axis(2);
        Ok((Vec3::new(px, py, pz), Vec3::new(vx, vy, vz)))
    }

    fn earth_ssb(&self, et: f64) -> Result<(Vec3, Vec3)> {
        if let Ok(direct) = self.evaluate_direct(naif_id::EARTH, naif_id::SSB, et) {
            return Ok(direct);
        }
        let (e_emb_p, e_emb_v) = self.evaluate_direct(naif_id::EARTH, naif_id::EMB, et)?;
        let (emb_ssb_p, emb_ssb_v) = self.evaluate_direct(naif_id::EMB, naif_id::SSB, et)?;
        Ok((e_emb_p.add(emb_ssb_p), e_emb_v.add(emb_ssb_v)))
    }
}

impl EphemerisProvider for SpkEphemeris {
    fn name(&self) -> &str {
        &self.label
    }

    fn coverage_jd(&self) -> Option<(JulianDay, JulianDay)> {
        Some((
            JulianDay::from_seconds_since_j2000(self.min_et),
            JulianDay::from_seconds_since_j2000(self.max_et),
        ))
    }

    fn earth_barycentric(&self, jde: JulianDay) -> Result<BodyState> {
        let et = jde.seconds_since_j2000();
        let (pos, vel) = self.earth_ssb(et)?;
        Ok(BodyState {
            position_km: pos,
            velocity_km_s: Some(vel),
            frame: EphemerisFrame::IcrsEquatorial,
        })
    }

    fn solar_geocentric(&self, jde: JulianDay) -> Result<BodyState> {
        let et = jde.seconds_since_j2000();
        let (sun_p, sun_v) = self.evaluate_direct(naif_id::SUN, naif_id::SSB, et)?;
        let (earth_p, earth_v) = self.earth_ssb(et)?;
        Ok(BodyState {
            position_km: sun_p.sub(earth_p),
            velocity_km_s: Some(sun_v.sub(earth_v)),
            frame: EphemerisFrame::IcrsEquatorial,
        })
    }

    fn lunar_geocentric(&self, jde: JulianDay) -> Result<BodyState> {
        let et = jde.seconds_since_j2000();
        if let Ok((pos, vel)) = self.evaluate_direct(naif_id::MOON, naif_id::EARTH, et) {
            return Ok(BodyState {
                position_km: pos,
                velocity_km_s: Some(vel),
                frame: EphemerisFrame::IcrsEquatorial,
            });
        }
        let (moon_p, moon_v) = self.evaluate_direct(naif_id::MOON, naif_id::EMB, et)?;
        let (earth_p, earth_v) = self.evaluate_direct(naif_id::EARTH, naif_id::EMB, et)?;
        Ok(BodyState {
            position_km: moon_p.sub(earth_p),
            velocity_km_s: Some(moon_v.sub(earth_v)),
            frame: EphemerisFrame::IcrsEquatorial,
        })
    }
}

pub type SyntheticSpkSegment = (i32, i32, f64, f64, [Vec<f64>; 3]);

/// Helper for unit tests / tooling to construct a valid in-memory little-endian NAIF DAF/SPK Type 2 binary.
#[doc(hidden)]
pub fn build_synthetic_type2_spk(segments: &[SyntheticSpkSegment]) -> Vec<u8> {
    // Record 1: File record (1024 bytes)
    // Record 2: Summary record (1024 bytes)
    // Record 3+: Segment data words
    let mut buf = vec![0u8; 2048];
    buf[0..8].copy_from_slice(b"DAF/SPK ");
    buf[8..12].copy_from_slice(&2i32.to_le_bytes()); // ND = 2
    buf[12..16].copy_from_slice(&6i32.to_le_bytes()); // NI = 6
    buf[76..80].copy_from_slice(&2i32.to_le_bytes()); // FWARD = 2
    buf[80..84].copy_from_slice(&2i32.to_le_bytes()); // BWARD = 2
    buf[88..96].copy_from_slice(b"LTL-IEEE");

    // Summary record header at record 2 (offset 1024)
    buf[1024..1032].copy_from_slice(&0.0f64.to_le_bytes()); // NEXT = 0
    buf[1032..1040].copy_from_slice(&0.0f64.to_le_bytes()); // PREV = 0
    buf[1040..1048].copy_from_slice(&(segments.len() as f64).to_le_bytes()); // NSUM

    let mut cur_word: usize = 257; // 1-based f64 word index starting at record 3 (byte 2048)
    for (idx, (target, center, start_et, end_et, coeffs)) in segments.iter().enumerate() {
        let init_word = cur_word;
        let mid = 0.5 * (start_et + end_et);
        let radius = 0.5 * (end_et - start_et);
        let n_coeff = coeffs[0].len();
        let rsize = 2 + 3 * n_coeff;

        // Write 1 Chebyshev record: [MID, RADIUS, cx..., cy..., cz...]
        buf.extend_from_slice(&mid.to_le_bytes());
        buf.extend_from_slice(&radius.to_le_bytes());
        for axis in coeffs {
            for &c in axis {
                buf.extend_from_slice(&c.to_le_bytes());
            }
        }
        // Write Type 2 directory: [INIT, INTLEN, RSIZE, N=1]
        buf.extend_from_slice(&start_et.to_le_bytes());
        buf.extend_from_slice(&(end_et - start_et).to_le_bytes());
        buf.extend_from_slice(&(rsize as f64).to_le_bytes());
        buf.extend_from_slice(&1.0f64.to_le_bytes());

        let final_word = init_word + rsize + 4 - 1;
        cur_word = final_word + 1;

        let s_off = 1024 + 24 + idx * 40;
        buf[s_off..s_off + 8].copy_from_slice(&start_et.to_le_bytes());
        buf[s_off + 8..s_off + 16].copy_from_slice(&end_et.to_le_bytes());
        buf[s_off + 16..s_off + 20].copy_from_slice(&target.to_le_bytes());
        buf[s_off + 20..s_off + 24].copy_from_slice(&center.to_le_bytes());
        buf[s_off + 24..s_off + 28].copy_from_slice(&1i32.to_le_bytes()); // J2000 frame
        buf[s_off + 28..s_off + 32].copy_from_slice(&2i32.to_le_bytes()); // Type 2
        buf[s_off + 32..s_off + 36].copy_from_slice(&(init_word as i32).to_le_bytes());
        buf[s_off + 36..s_off + 40].copy_from_slice(&(final_word as i32).to_le_bytes());
    }
    // Pad to 1024-byte DAF record boundary
    while !buf.len().is_multiple_of(1024) {
        buf.push(0);
    }
    buf
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn synthetic_type2_spk_chebyshev_and_chaining() {
        // Construct a valid SPK covering ET in [-1000, +1000] (mid=0, radius=1000, tau=et/1000):
        // T0(tau)=1, T1(tau)=tau, T2(tau)=2*tau^2 - 1
        // EMB(3) rel SSB(0): x(tau) = 1.5e8 + 1000*tau + 50*(2*tau^2 - 1), y = 0, z = 0
        // Earth(399) rel EMB(3): x = -4671.0, y = 0, z = 0
        // Moon(301) rel EMB(3): x = 380000.0, y = 10000.0*tau, z = 0
        // Sun(10) rel SSB(0): x = 0, y = 0, z = 0
        let bytes = build_synthetic_type2_spk(&[
            (
                naif_id::EMB,
                naif_id::SSB,
                -1000.0,
                1000.0,
                [vec![1.5e8, 1000.0, 50.0], vec![0.0, 0.0, 0.0], vec![0.0, 0.0, 0.0]],
            ),
            (
                naif_id::EARTH,
                naif_id::EMB,
                -1000.0,
                1000.0,
                [vec![-4671.0, 0.0], vec![0.0, 0.0], vec![0.0, 0.0]],
            ),
            (
                naif_id::MOON,
                naif_id::EMB,
                -1000.0,
                1000.0,
                [vec![380_000.0, 0.0], vec![0.0, 10_000.0], vec![0.0, 0.0]],
            ),
            (
                naif_id::SUN,
                naif_id::SSB,
                -1000.0,
                1000.0,
                [vec![0.0, 0.0], vec![0.0, 0.0], vec![0.0, 0.0]],
            ),
        ]);

        let spk = SpkEphemeris::from_reader("Synthetic-DE", Cursor::new(bytes)).unwrap();
        // Evaluate at ET = 500s -> tau = 0.5
        let jde = JulianDay::from_seconds_since_j2000(500.0);
        let earth = spk.earth_barycentric(jde).unwrap();
        // x_emb = 1.5e8 + 1000*0.5 + 50*(2*0.25 - 1) = 1.5e8 + 500 - 25 = 150000475
        // x_earth = 150000475 - 4671 = 149995804
        assert!((earth.position_km.x - 149_995_804.0).abs() < 1e-3);
        // dx/dt = (1000 + 50 * 4 * 0.5) / 1000 = 1.1 km/s
        assert!((earth.velocity_km_s.unwrap().x - 1.1).abs() < 1e-6);

        // Moon relative to Earth: x = 380000 - (-4671) = 384671, y = 10000*0.5 = 5000, vy = 10 km/s
        let moon = spk.lunar_geocentric(jde).unwrap();
        assert!((moon.position_km.x - 384_671.0).abs() < 1e-3);
        assert!((moon.position_km.y - 5_000.0).abs() < 1e-3);
        assert!((moon.velocity_km_s.unwrap().y - 10.0).abs() < 1e-6);

        // Sun relative to Earth = -Earth
        let sun = spk.solar_geocentric(jde).unwrap();
        assert!((sun.position_km.x + earth.position_km.x).abs() < 1e-6);
    }
}
