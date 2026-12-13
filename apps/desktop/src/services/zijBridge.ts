import { invoke } from '@tauri-apps/api/core';
import type {
  CrescentVisibility,
  DataStatusResponse,
  DualMonthGrid,
  EphemerisRequest,
  EphemerisSnapshot,
  ExplainableResult,
  FastWorldMapResponse,
  HijriCalendarMethod,
  HijriConversionComparison,
  HijriMethodResult,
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
  UserPreferences,
} from '../types/zij';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function isMobilePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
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
  atmosphereEnabled?: boolean;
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
  if (isTauriRuntime() && !isMobilePlatform()) {
    try {
      await invoke<void>('open_external_url', { url });
      return;
    } catch {
      // Fallback to browser open if OS command unavailable (e.g. Android)
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function fetchDeviceLocation(reverseGeocode = false): Promise<SystemLocationResponse> {
  // 1. Android / iOS native GPS via Tauri v2 Geolocation Plugin
  if (isTauriRuntime() && isMobilePlatform()) {
    const geo = await import('@tauri-apps/plugin-geolocation');
    let perms = await geo.checkPermissions();
    if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
      perms = await geo.requestPermissions(['location']);
    }
    if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
      throw new Error('LOCATION_DENIED: Android location permission was denied.');
    }
    const pos = await geo.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 60000,
    });
    return {
      latitudeDeg: Math.round(pos.coords.latitude * 1_000_000) / 1_000_000,
      longitudeDeg: Math.round(pos.coords.longitude * 1_000_000) / 1_000_000,
      elevationM: pos.coords.altitude !== null ? Math.round(pos.coords.altitude * 10) / 10 : null,
      accuracyM: Math.round(pos.coords.accuracy),
      source: 'Android GPS',
      label: null,
    };
  }

  // 2. Windows native WinRT Geolocator
  if (isTauriRuntime()) {
    return invoke<SystemLocationResponse>('get_windows_location_cmd', { reverseGeocode });
  }

  // 3. Browser preview fallback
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

export const fetchWindowsLocation = fetchDeviceLocation;

export async function openWindowsLocationSettings(): Promise<void> {
  requireTauri();
  await invoke<void>('open_location_settings_cmd');
}

export async function resolveTimezoneOffset(
  timezoneIana: string,
  year: number,
  month: number,
  day: number,
): Promise<number> {
  if (isTauriRuntime()) {
    return invoke<number>('resolve_timezone_offset_cmd', { timezoneIana, year, month, day });
  }
  const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezoneIana,
    timeZoneName: 'longOffset',
  }).formatToParts(d);
  const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = tzPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!m) return 0;
  const sign = m[1] === '-' ? -1 : 1;
  return sign * (Number(m[2]) + Number(m[3] ?? 0) / 60);
}

export async function convertGregorianToHijriAll(req: {
  year: number;
  month: number;
  day: number;
  observer: ObserverConfig;
}): Promise<HijriConversionComparison> {
  requireTauri();
  return invoke<HijriConversionComparison>('convert_gregorian_to_hijri_all_cmd', { req });
}

export async function convertHijriToGregorianAll(req: {
  hijriYear: number;
  hijriMonth: number;
  hijriDay: number;
  observer: ObserverConfig;
}): Promise<HijriMethodResult[]> {
  requireTauri();
  return invoke<HijriMethodResult[]>('convert_hijri_to_gregorian_all_cmd', { req });
}

export async function fetchDualMonthGrid(req: {
  year: number;
  month: number;
  method: HijriCalendarMethod;
  observer: ObserverConfig;
}): Promise<DualMonthGrid> {
  requireTauri();
  return invoke<DualMonthGrid>('get_dual_month_grid_cmd', { req });
}

export async function loadDiskPreferences(): Promise<unknown | null> {
  if (!isTauriRuntime()) return null;
  return invoke<unknown | null>('load_preferences_cmd');
}

export async function saveDiskPreferences(prefs: UserPreferences): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string>('save_preferences_cmd', { prefs });
}
