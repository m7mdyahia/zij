export type Locale = 'en' | 'ar';

export type NavSection =
  | 'dashboard'
  | 'salat'
  | 'hilal'
  | 'qiblah'
  | 'sun_path_3d'
  | 'eclipse_telescope'
  | 'settings';

export type DeltaTModel = 'iers' | 'espenak_meeus';

export type CityShiftMode = 'CenterSymmetric' | 'WestEdgeLegacy';

export interface ModelProvenance {
  ephemeris: string;
  delta_t: string;
  frame: string;
  refraction: string;
}

export interface TraceStep {
  key: string;
  label: string;
  value: number;
  unit: string;
  citation?: string;
}

export interface ExplainableResult<T> {
  value: T;
  provenance: ModelProvenance;
  trace: TraceStep[];
}

export interface ObserverConfig {
  name: string;
  latitudeDeg: number;
  longitudeDeg: number;
  elevationM: number;
  utcOffsetHours: number;
  cityDiameterKm: number;
  cityShiftMode: CityShiftMode;
  pressureMbar: number;
  temperatureC: number;
  humidityPct: number;
  lapseRateKPerM: number;
  wavelengthUm: number;
  deltaTModel: DeltaTModel;
}

export interface BodySummary {
  lonDeg: number;
  latDeg: number;
  raHours: number;
  decDeg: number;
  altDeg: number;
  altApparentDeg: number;
  azDeg: number;
  refractionArcmin: number;
  distanceKm: number;
  distanceAu: number;
}

export interface LunarMansionDto {
  index: number;
  arabicName: string;
  transliteration: string;
  fiducialStar: string;
}

export interface EphemerisSnapshot {
  jdUtc: number;
  jdTai: number;
  jdTt: number;
  jdUt1: number;
  deltaTSec: number;
  deltaTLegacySec: number;
  taiMinusUtcSec: number;
  sun: BodySummary;
  moon: BodySummary;
  elongationDeg: number;
  lunarMansion: LunarMansionDto;
}

export interface EphemerisRequest {
  year: number;
  month: number;
  day: number;
  hourUtc: number;
  observer: ObserverConfig;
}

export interface PrayerTimeEntry {
  status: string;
  localHours: number | null;
  hhMm: string;
  hhMmSs: string;
}

export interface PrayerTimesResponse {
  fajr: PrayerTimeEntry;
  shurooq: PrayerTimeEntry;
  dhuhr: PrayerTimeEntry;
  asr: PrayerTimeEntry;
  maghrib: PrayerTimeEntry;
  isha: PrayerTimeEntry;
  highLatitudeFallbackApplied: boolean;
}

export interface PrayerTimesRequest {
  year: number;
  month: number;
  day: number;
  convention: string;
  asrMadhab: string;
  highLatitude: string;
  observer: ObserverConfig;
}

export type VisibilityCategory =
  | 'Impossible'
  | 'NotVisible'
  | 'OpticalAidOnly'
  | 'OpticalOrNakedEye'
  | 'NakedEyePerfect'
  | 'EasilyNakedEye'
  | 'Unknown';

export interface CriterionVerdict {
  criterion: string;
  category: VisibilityCategory;
  metric: number;
}

export interface CrescentVisibility {
  kind: string;
  geocentric_conjunction_jd_ut: number;
  topocentric_conjunction_jd_ut: number;
  sun_event_local_hours: number | null;
  moon_event_local_hours: number | null;
  best_time_local_hours: number | null;
  moon_age_hours: number | null;
  lag_minutes: number | null;
  best_time_arcv_deg: number;
  best_time_daz_deg: number;
  best_time_arcl_deg: number;
  best_time_width_arcmin: number;
  best_time_moon_alt_deg: number;
  best_time_illumination_pct: number;
  best_time_magnitude: number;
  moon_sd_arcmin: number;
  moon_hp_arcmin: number;
  moon_distance_km: number;
  odeh: CriterionVerdict;
  yallop: CriterionVerdict;
  saao: CriterionVerdict;
  mabims: CriterionVerdict;
  umm_al_qura: CriterionVerdict;
}

export interface FastWorldMapResponse {
  width: number;
  height: number;
  criterion: string;
  kind: string;
  /** Encoded VisibilityCategory codes: 0=Impossible, 1=NotVisible, 2=OpticalAidOnly, 3=OpticalOrNakedEye, 4=NakedEyePerfect, 5=EasilyNakedEye, 6=Unknown */
  zones: number[];
  /** Continuous criterion metric (V for Odeh, q for Yallop, etc.); -999.0 means N/A */
  metrics: number[];
  computeMs: number;
}

export interface QiblahResponse {
  bearingDeg: number;
  sunAtQiblah: string | null;
  shadowAtQiblah: string | null;
}

export interface SkyTargetCoords {
  equatorial: { ra: number; dec: number; distance_km: number };
  horizontal: { altitude: number; azimuth: number };
}

export interface TelescopePointing {
  sun: SkyTargetCoords;
  moon_center: SkyTargetCoords;
  crescent_limb: SkyTargetCoords;
  bright_limb_pa: number;
  parallactic_angle: number;
  zenith_limb_angle: number;
  moon_semi_diameter: number;
  moon_above_horizon: boolean;
}

export interface LocalContact {
  jd_ut: number;
  sun_altitude_deg: number;
  sun_azimuth_deg: number;
}

export interface LocalSolarEclipse {
  eclipse_type: 'None' | 'Partial' | 'Annular' | 'Total';
  c1_partial_begin: LocalContact | null;
  c2_central_begin: LocalContact | null;
  maximum: LocalContact | null;
  c3_central_end: LocalContact | null;
  c4_partial_end: LocalContact | null;
  magnitude: number;
  obscuration: number;
  central_duration_sec: number;
}

export interface SolarEclipseResponse {
  raw: LocalSolarEclipse;
  c1Utc: string | null;
  c2Utc: string | null;
  maxUtc: string | null;
  c3Utc: string | null;
  c4Utc: string | null;
}

export interface LunarEclipse {
  eclipse_type: 'None' | 'Penumbral' | 'Partial' | 'Total';
  penumbral_magnitude: number;
  umbral_magnitude: number;
}

export interface LunarEclipseResponse {
  raw: LunarEclipse;
  p1Utc: string | null;
  u1Utc: string | null;
  u2Utc: string | null;
  maxUtc: string | null;
  u3Utc: string | null;
  u4Utc: string | null;
  p4Utc: string | null;
}

export interface DatasetFileStatus {
  installed: boolean;
  path: string;
  sizeBytes: number | null;
  updatedUnixSec: number | null;
}

export interface DataStatusResponse {
  activeEphemeris: string;
  activeDeltaT: string;
  de440s: DatasetFileStatus;
  iersFinals: DatasetFileStatus;
}

export interface DownloadProgressEvent {
  kind: string;
  downloadedBytes: number;
  totalBytes: number | null;
}

export interface PositionReadout {
  raDeg: number;
  decDeg: number;
  altDeg: number;
  azDeg: number;
  distanceKm: number;
}

export interface NasaVerificationDeltas {
  dRaArcsec: number;
  dDecArcsec: number;
  dAltArcsec: number;
  dAzArcsec: number;
  dDistKm: number;
}

export interface NasaVerificationResult {
  body: string;
  refracted: boolean;
  jdUtc: number;
  zijEphemeris: string;
  zijDeltaT: string;
  zij: PositionReadout;
  nasa: PositionReadout;
  deltas: NasaVerificationDeltas;
  horizonsUrl: string;
}

export interface SkyPoint {
  minuteOfDay: number;
  altDeg: number;
  azDeg: number;
  isAboveHorizon: boolean;
}

export interface SkyEventMarker {
  kind: string;
  altDeg: number;
  azDeg: number;
  localTimeStr: string;
  minuteOfDay: number;
}

export interface AnalemmaCurve {
  hour: number;
  points: SkyPoint[];
}

export interface AnnualMetricPoint {
  dayOfYear: number;
  daylightHours: number;
  declinationDeg: number;
  eotMinutes: number;
}

export interface AnnualSunMesh {
  year: number;
  summerSolstice: SkyPoint[];
  equinox: SkyPoint[];
  winterSolstice: SkyPoint[];
  analemmas: AnalemmaCurve[];
  annualMetrics: AnnualMetricPoint[];
}

export interface SunPath3DData {
  dayOfYear: number;
  dayCurve: SkyPoint[];
  moonCurve: SkyPoint[] | null;
  eventMarkers: SkyEventMarker[];
  annualMesh: AnnualSunMesh | null;
  qiblahBearingDeg: number;
  daylightHours: number;
  noonShadowRatio: number;
  asrShafiiShadowRatio: number;
  asrHanafiShadowRatio: number;
  declinationNoonDeg: number;
  eotNoonMinutes: number;
}

export interface SunPath3DRequest {
  year: number;
  month: number;
  day: number;
  observer: ObserverConfig;
  prayerPreset?: string;
  asrMethod?: 'Standard' | 'Hanafi';
  includeAnnualMesh: boolean;
  includeMoonArc: boolean;
}

export interface SystemLocationResponse {
  latitudeDeg: number;
  longitudeDeg: number;
  elevationM: number | null;
  accuracyM: number;
  source: string;
  label: string | null;
}
