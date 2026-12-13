import { invoke } from '@tauri-apps/api/core';
import type {
  CrescentVisibility,
  CrescentWorldMap,
  DataStatusResponse,
  EphemerisRequest,
  EphemerisSnapshot,
  ExplainableResult,
  LunarEclipseResponse,
  NasaVerificationResult,
  ObserverConfig,
  PrayerTimesRequest,
  PrayerTimesResponse,
  QiblahResponse,
  SolarEclipseResponse,
  TelescopePointing,
} from '../types/zij';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function requireTauri(): void {
  if (!isTauriRuntime()) {
    throw new Error('Launch via `npm run tauri dev` to connect to the live Rust zij-core engine.');
  }
}

export async function fetchEphemerisSnapshot(
  req: EphemerisRequest,
): Promise<ExplainableResult<EphemerisSnapshot>> {
  requireTauri();
  return invoke<ExplainableResult<EphemerisSnapshot>>('get_ephemeris_snapshot', { req });
}

export async function fetchPrayerTimes(
  req: PrayerTimesRequest,
): Promise<ExplainableResult<PrayerTimesResponse>> {
  requireTauri();
  return invoke<ExplainableResult<PrayerTimesResponse>>('compute_prayer_times_cmd', { req });
}

export async function fetchHilal(req: {
  year: number;
  month: number;
  day: number;
  waxing: boolean;
  observer: ObserverConfig;
}): Promise<ExplainableResult<CrescentVisibility>> {
  requireTauri();
  return invoke<ExplainableResult<CrescentVisibility>>('compute_hilal_cmd', { req });
}

export async function fetchHilalWorldMap(req: {
  year: number;
  month: number;
  day: number;
  waxing: boolean;
  criterion: string;
  width: number;
  height: number;
  deltaTModel: string;
}): Promise<CrescentWorldMap> {
  requireTauri();
  return invoke<CrescentWorldMap>('compute_hilal_world_map_cmd', { req });
}

export async function fetchQiblah(req: {
  year: number;
  month: number;
  day: number;
  observer: ObserverConfig;
}): Promise<ExplainableResult<QiblahResponse>> {
  requireTauri();
  return invoke<ExplainableResult<QiblahResponse>>('compute_qiblah_cmd', { req });
}

export async function fetchTelescopeCrescent(req: {
  year: number;
  month: number;
  day: number;
  hourUtc: number;
  epochMode: 'JNow' | 'J2000';
  refractionMode: 'Refracted' | 'Airless';
  observer: ObserverConfig;
}): Promise<ExplainableResult<TelescopePointing>> {
  requireTauri();
  return invoke<ExplainableResult<TelescopePointing>>('compute_telescope_crescent_cmd', { req });
}

export async function fetchSolarEclipse(req: {
  year: number;
  month: number;
  day: number;
  approxHourUtc: number;
  observer: ObserverConfig;
}): Promise<ExplainableResult<SolarEclipseResponse>> {
  requireTauri();
  return invoke<ExplainableResult<SolarEclipseResponse>>('compute_solar_eclipse_cmd', { req });
}

export async function fetchLunarEclipse(req: {
  year: number;
  month: number;
  day: number;
  approxHourUtc: number;
  observer: ObserverConfig;
}): Promise<ExplainableResult<LunarEclipseResponse>> {
  requireTauri();
  return invoke<ExplainableResult<LunarEclipseResponse>>('compute_lunar_eclipse_cmd', { req });
}

export async function fetchDataStatus(): Promise<DataStatusResponse> {
  requireTauri();
  return invoke<DataStatusResponse>('get_data_status');
}

export async function downloadDataset(kind: 'de440s' | 'iers_finals'): Promise<DataStatusResponse> {
  requireTauri();
  return invoke<DataStatusResponse>('download_dataset', { kind });
}

export async function verifyVsNasaHorizons(req: {
  year: number;
  month: number;
  day: number;
  hourUtc: number;
  body: 'sun' | 'moon';
  refracted: boolean;
  observer: ObserverConfig;
}): Promise<NasaVerificationResult> {
  requireTauri();
  return invoke<NasaVerificationResult>('verify_vs_nasa_horizons', { req });
}
