export type Locale = 'en' | 'ar';

export type NavSection =
  | 'dashboard'
  | 'salat'
  | 'hilal'
  | 'qiblah'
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

export interface BodySummary {
  lonDeg: number;
  latDeg: number;
  distanceKm: number;
  distanceAu: number;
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
}

export interface EphemerisRequest {
  year: number;
  month: number;
  day: number;
  hourUtc: number;
  deltaTModel: DeltaTModel;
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
