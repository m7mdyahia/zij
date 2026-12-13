import { invoke } from '@tauri-apps/api/core';
import type {
  EphemerisRequest,
  EphemerisSnapshot,
  ExplainableResult,
} from '../types/zij';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Calls the Rust `zij-core` IPC bridge in Tauri.
 * Falls back cleanly to a deterministic preview estimate when running in standalone browser dev mode.
 */
export async function fetchEphemerisSnapshot(
  req: EphemerisRequest,
): Promise<ExplainableResult<EphemerisSnapshot>> {
  if (isTauriRuntime()) {
    return invoke<ExplainableResult<EphemerisSnapshot>>('get_ephemeris_snapshot', { req });
  }

  // Browser preview fallback (when running `npm run dev` outside Tauri)
  const y = req.month <= 2 ? req.year - 1 : req.year;
  const m = req.month <= 2 ? req.month + 12 : req.month;
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  const jdUtc =
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    req.day +
    req.hourUtc / 24.0 +
    b -
    1524.5;
  const decY = (jdUtc - 1721057.0) / 365.2425;
  const t2k = decY - 2000.0;
  const legacyDt = 62.92 + 0.32217 * t2k + 0.005589 * t2k * t2k;
  const iersDt = 69.15;
  const dt = req.deltaTModel === 'espenak_meeus' ? legacyDt : iersDt;
  const jdTai = jdUtc + 37.0 / 86400.0;
  const jdTt = jdTai + 32.184 / 86400.0;
  const jdUt1 = jdTt - dt / 86400.0;

  return {
    value: {
      jdUtc,
      jdTai,
      jdTt,
      jdUt1,
      deltaTSec: dt,
      deltaTLegacySec: legacyDt,
      taiMinusUtcSec: 37.0,
      sun: { lonDeg: 261.48554, latDeg: 0.0, distanceKm: 147274878.1, distanceAu: 0.98447 },
      moon: { lonDeg: 309.79949, latDeg: -1.09589, distanceKm: 404327.93, distanceAu: 0.002703 },
      elongationDeg: 48.31395,
    },
    provenance: {
      ephemeris: 'Browser Preview Mock (launch via `npm run tauri dev` for live zij-core)',
      delta_t: req.deltaTModel === 'espenak_meeus' ? 'Espenak-Meeus-2006' : 'IERS-Builtin-1973-2027',
      frame: 'ApparentEclipticOfDate',
      refraction: 'Hohenkerk-Sinclair (Milestone 2)',
    },
    trace: [
      { key: 'jd_utc', label: 'Julian Day (UTC)', value: jdUtc, unit: 'd', citation: 'Meeus-Ch7' },
      { key: 'delta_t', label: 'Delta T (TT - UT1)', value: dt, unit: 's', citation: 'IERS-Bulletin-A' },
      { key: 'jd_tt', label: 'Julian Ephemeris Day (TT/JDE)', value: jdTt, unit: 'd', citation: 'IAU-TT' },
    ],
  };
}
