import { invoke } from '@tauri-apps/api/core';
import type {
  CrescentVisibility,
  DataStatusResponse,
  EphemerisRequest,
  EphemerisSnapshot,
  ExplainableResult,
  FastWorldMapResponse,
  LunarEclipseResponse,
  NasaVerificationResult,
  ObserverConfig,
  PrayerTimesRequest,
  PrayerTimesResponse,
  QiblahResponse,
  SolarEclipseResponse,
  SunPath3DData,
  SunPath3DRequest,
  SystemLocationResponse,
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
}): Promise<FastWorldMapResponse> {
  requireTauri();
  return invoke<FastWorldMapResponse>('compute_hilal_world_map_cmd', { req });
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

export async function fetchSunPath3D(
  req: SunPath3DRequest,
): Promise<ExplainableResult<SunPath3DData>> {
  requireTauri();
  return invoke<ExplainableResult<SunPath3DData>>('compute_sun_path_3d_cmd', { req });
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

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke<void>('open_external_url', { url });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function fetchWindowsLocation(): Promise<SystemLocationResponse> {
  if (isTauriRuntime()) {
    return invoke<SystemLocationResponse>('get_windows_location_cmd');
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation is not supported in this environment.');
  }
  return new Promise<SystemLocationResponse>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitudeDeg: Math.round(pos.coords.latitude * 1_000_000) / 1_000_000,
          longitudeDeg: Math.round(pos.coords.longitude * 1_000_000) / 1_000_000,
          elevationM: pos.coords.altitude !== null ? Math.round(pos.coords.altitude * 10) / 10 : null,
          accuracyM: Math.round(pos.coords.accuracy),
          source: 'Browser Geolocation',
          label: null,
        });
      },
      (err) => reject(new Error(err.message || 'Location permission denied.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

export async function openWindowsLocationSettings(): Promise<void> {
  requireTauri();
  await invoke<void>('open_location_settings_cmd');
}
