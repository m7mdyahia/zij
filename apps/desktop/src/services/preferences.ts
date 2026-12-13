import type {
  HijriCalendarMethod,
  HighLatMethodId,
  NavSection,
  ObserverConfig,
  PrayerOffsetsConfig,
  SalatConventionId,
  SalatPreferences,
  SavedLocationEntry,
  UserPreferences,
} from '../types/zij';

export const PREFERENCES_STORAGE_KEY = 'zij.preferences.v1';
const LEGACY_OBSERVER_STORAGE_KEY = 'zij.observer.v1';
const LEGACY_LOCALE_STORAGE_KEY = 'zij.locale.v1';
const MAX_SAVED_LOCATIONS = 12;

export const DEFAULT_OBSERVER: ObserverConfig = {
  name: 'Cairo, Egypt',
  latitudeDeg: 30.0569,
  longitudeDeg: 31.2228,
  elevationM: 50,
  utcOffsetHours: 2,
  timezoneIana: 'Africa/Cairo',
  reverseGeocodeLocation: false,
  cityDiameterKm: 0,
  cityShiftMode: 'CenterSymmetric',
  pressureMbar: 1010,
  temperatureC: 10,
  humidityPct: 60,
  lapseRateKPerM: 0.0065,
  wavelengthUm: 0.574,
  deltaTModel: 'iers',
  atmosphereEnabled: true,
};

const MAKKAH_OBSERVER: ObserverConfig = {
  ...DEFAULT_OBSERVER,
  name: 'Makkah, Saudi Arabia',
  latitudeDeg: 21.4225,
  longitudeDeg: 39.8262,
  elevationM: 277,
  utcOffsetHours: 3,
  timezoneIana: 'Asia/Riyadh',
};

export const DEFAULT_OFFSETS: PrayerOffsetsConfig = {
  fajrMin: 0,
  shurooqMin: 0,
  dhuhrMin: 0,
  asrMin: 0,
  maghribMin: 0,
  ishaMin: 0,
};

const VALID_SECTIONS: NavSection[] = [
  'dashboard',
  'salat',
  'hilal',
  'hijri',
  'qiblah',
  'sun_path_3d',
  'eclipse_telescope',
  'settings',
];

const VALID_CONVENTIONS: SalatConventionId[] = [
  'AccurateTimesDefault',
  'MWL',
  'Egyptian',
  'UmmAlQura',
  'ISNA',
  'Karachi',
  'Diyanet',
  'Tehran',
  'Moonsighting',
  'Custom',
];

const VALID_HIGH_LAT: HighLatMethodId[] = [
  'NearestLatitudeMWL2009',
  'MiddleOfNight',
  'OneSeventh',
  'AngleBased',
  'None',
];

const VALID_HIJRI_METHODS: HijriCalendarMethod[] = [
  'TabularApproximate',
  'CrescentVisibility',
  'UnifiedHijriEastern',
  'UnifiedHijriWestern',
  'UmmAlQura',
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  version: 1,
  locale: 'en',
  activeSection: 'dashboard',
  ephemPromptDismissed: false,
  observer: DEFAULT_OBSERVER,
  savedLocations: [
    {
      id: 'cairo-default',
      observer: DEFAULT_OBSERVER,
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'makkah-default',
      observer: MAKKAH_OBSERVER,
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    },
  ],
  salat: {
    convention: 'AccurateTimesDefault',
    asrMadhab: 'Standard',
    highLatitude: 'NearestLatitudeMWL2009',
    customFajrAngleDeg: 18,
    customIshaAngleDeg: 18,
    elevationAffectsRiseSet: false,
    offsets: { ...DEFAULT_OFFSETS },
  },
  hilal: {
    criterion: 'Odeh',
    waxing: true,
    frame: 'topocentric',
  },
  hijri: {
    calendarMethod: 'UmmAlQura',
  },
  sunPath: {
    toggles: {
      annualBand: true,
      analemmas: true,
      belowHorizon: true,
      prayerNodes: true,
      qiblahAndAsrRings: true,
      moonArc: false,
      angleGuides: true,
      massingBlock: false,
    },
    daytimeOnly: true,
    speedMult: 5,
  },
  telescope: {
    epoch: 'JNow',
    refraction: 'Refracted',
    flipH: false,
    flipV: false,
    eclipseKind: 'solar',
  },
};

function num(v: unknown, fallback: number, min = -1e9, max = 1e9): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, v))
    : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function getEffectiveSalatAngles(
  prefs: Pick<SalatPreferences, 'convention' | 'customFajrAngleDeg' | 'customIshaAngleDeg'>,
): { fajrDeg: number; ishaDeg: number; usesFixedIshaInterval: boolean } {
  switch (prefs.convention) {
    case 'MWL':
    case 'Diyanet':
      return { fajrDeg: 18, ishaDeg: 17, usesFixedIshaInterval: false };
    case 'Egyptian':
      return { fajrDeg: 19.5, ishaDeg: 17.5, usesFixedIshaInterval: false };
    case 'UmmAlQura':
      return { fajrDeg: 18.5, ishaDeg: 18, usesFixedIshaInterval: true };
    case 'ISNA':
      return { fajrDeg: 15, ishaDeg: 15, usesFixedIshaInterval: false };
    case 'Tehran':
      return { fajrDeg: 17.7, ishaDeg: 14, usesFixedIshaInterval: false };
    case 'Custom':
      return {
        fajrDeg: prefs.customFajrAngleDeg,
        ishaDeg: prefs.customIshaAngleDeg,
        usesFixedIshaInterval: false,
      };
    case 'Karachi':
    case 'Moonsighting':
    case 'AccurateTimesDefault':
    default:
      return { fajrDeg: 18, ishaDeg: 18, usesFixedIshaInterval: false };
  }
}

export function buildSalatConventionPatch(
  convention: SalatConventionId,
  current: Pick<SalatPreferences, 'customFajrAngleDeg' | 'customIshaAngleDeg'>,
): Partial<SalatPreferences> {
  if (convention === 'Custom') {
    return { convention };
  }
  const presetAngles = getEffectiveSalatAngles({
    convention,
    customFajrAngleDeg: current.customFajrAngleDeg,
    customIshaAngleDeg: current.customIshaAngleDeg,
  });
  return {
    convention,
    customFajrAngleDeg: presetAngles.fajrDeg,
    customIshaAngleDeg: presetAngles.ishaDeg,
  };
}

export function normalizeConventionId(v: unknown): SalatConventionId {
  if (v === 'Mwl') return 'MWL';
  if (v === 'Isna') return 'ISNA';
  if (v === 'AccurateTimes') return 'AccurateTimesDefault';
  return VALID_CONVENTIONS.includes(v as SalatConventionId)
    ? (v as SalatConventionId)
    : DEFAULT_PREFERENCES.salat.convention;
}

export function sanitizeObserver(raw: unknown): ObserverConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ObserverConfig>;
  return {
    name: typeof r.name === 'string' && r.name.trim() ? r.name : DEFAULT_OBSERVER.name,
    latitudeDeg: num(r.latitudeDeg, DEFAULT_OBSERVER.latitudeDeg, -90, 90),
    longitudeDeg: num(r.longitudeDeg, DEFAULT_OBSERVER.longitudeDeg, -180, 180),
    elevationM: num(r.elevationM, DEFAULT_OBSERVER.elevationM, -500, 9000),
    utcOffsetHours: num(r.utcOffsetHours, DEFAULT_OBSERVER.utcOffsetHours, -14, 14),
    timezoneIana:
      typeof r.timezoneIana === 'string' && r.timezoneIana.trim()
        ? r.timezoneIana
        : DEFAULT_OBSERVER.timezoneIana,
    reverseGeocodeLocation: bool(r.reverseGeocodeLocation, false),
    cityDiameterKm: num(r.cityDiameterKm, DEFAULT_OBSERVER.cityDiameterKm, 0, 500),
    cityShiftMode:
      r.cityShiftMode === 'WestEdgeLegacy' ? 'WestEdgeLegacy' : 'CenterSymmetric',
    pressureMbar: num(r.pressureMbar, DEFAULT_OBSERVER.pressureMbar, 300, 1100),
    temperatureC: num(r.temperatureC, DEFAULT_OBSERVER.temperatureC, -60, 60),
    humidityPct: num(r.humidityPct, DEFAULT_OBSERVER.humidityPct, 0, 100),
    lapseRateKPerM: num(r.lapseRateKPerM, DEFAULT_OBSERVER.lapseRateKPerM, 0.001, 0.015),
    wavelengthUm: num(r.wavelengthUm, DEFAULT_OBSERVER.wavelengthUm, 0.3, 2.0),
    deltaTModel: r.deltaTModel === 'espenak_meeus' ? 'espenak_meeus' : 'iers',
    atmosphereEnabled: bool(r.atmosphereEnabled, true),
  };
}

export function sanitizePreferences(raw: unknown): UserPreferences {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserPreferences>;
  const rawSalat = (r.salat && typeof r.salat === 'object'
    ? r.salat
    : {}) as Partial<UserPreferences['salat']>;
  const rawOffsets = (rawSalat.offsets && typeof rawSalat.offsets === 'object'
    ? rawSalat.offsets
    : {}) as Partial<PrayerOffsetsConfig>;
  const rawHilal = (r.hilal && typeof r.hilal === 'object'
    ? r.hilal
    : {}) as Partial<UserPreferences['hilal']>;
  const rawHijri = (r.hijri && typeof r.hijri === 'object'
    ? r.hijri
    : {}) as Partial<UserPreferences['hijri']>;
  const rawSun = (r.sunPath && typeof r.sunPath === 'object'
    ? r.sunPath
    : {}) as Partial<UserPreferences['sunPath']>;
  const rawToggles = (rawSun.toggles && typeof rawSun.toggles === 'object'
    ? rawSun.toggles
    : {}) as Partial<UserPreferences['sunPath']['toggles']>;
  const rawTele = (r.telescope && typeof r.telescope === 'object'
    ? r.telescope
    : {}) as Partial<UserPreferences['telescope']>;

  const savedLocations: SavedLocationEntry[] = Array.isArray(r.savedLocations)
    ? r.savedLocations
        .filter((item): item is SavedLocationEntry => Boolean(item && typeof item === 'object'))
        .slice(0, MAX_SAVED_LOCATIONS)
        .map((item, i) => ({
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id
              : `loc-${i}-${Date.now()}`,
          observer: sanitizeObserver(item.observer),
          updatedAtIso:
            typeof item.updatedAtIso === 'string'
              ? item.updatedAtIso
              : new Date().toISOString(),
        }))
    : DEFAULT_PREFERENCES.savedLocations;

  const speed = rawSun.speedMult;
  const speedMult: 1 | 5 | 10 | 20 =
    speed === 1 || speed === 5 || speed === 10 || speed === 20 ? speed : 5;

  return {
    version: 1,
    locale: r.locale === 'ar' ? 'ar' : 'en',
    activeSection: VALID_SECTIONS.includes(r.activeSection as NavSection)
      ? (r.activeSection as NavSection)
      : 'dashboard',
    ephemPromptDismissed: bool(r.ephemPromptDismissed, false),
    observer: sanitizeObserver(r.observer),
    savedLocations:
      savedLocations.length > 0 ? savedLocations : DEFAULT_PREFERENCES.savedLocations,
    salat: {
      convention: normalizeConventionId(rawSalat.convention),
      asrMadhab: rawSalat.asrMadhab === 'Hanafi' ? 'Hanafi' : 'Standard',
      highLatitude: VALID_HIGH_LAT.includes(rawSalat.highLatitude as HighLatMethodId)
        ? (rawSalat.highLatitude as HighLatMethodId)
        : 'NearestLatitudeMWL2009',
      customFajrAngleDeg: num(rawSalat.customFajrAngleDeg, 18, 1, 30),
      customIshaAngleDeg: num(rawSalat.customIshaAngleDeg, 18, 1, 30),
      elevationAffectsRiseSet: bool(rawSalat.elevationAffectsRiseSet, false),
      offsets: {
        fajrMin: num(rawOffsets.fajrMin, 0, -60, 60),
        shurooqMin: num(rawOffsets.shurooqMin, 0, -60, 60),
        dhuhrMin: num(rawOffsets.dhuhrMin, 0, -60, 60),
        asrMin: num(rawOffsets.asrMin, 0, -60, 60),
        maghribMin: num(rawOffsets.maghribMin, 0, -60, 60),
        ishaMin: num(rawOffsets.ishaMin, 0, -60, 60),
      },
    },
    hilal: {
      criterion:
        typeof rawHilal.criterion === 'string' && rawHilal.criterion.trim()
          ? rawHilal.criterion
          : 'Odeh',
      waxing: bool(rawHilal.waxing, true),
      frame: rawHilal.frame === 'geocentric' ? 'geocentric' : 'topocentric',
    },
    hijri: {
      calendarMethod: VALID_HIJRI_METHODS.includes(
        rawHijri.calendarMethod as HijriCalendarMethod,
      )
        ? (rawHijri.calendarMethod as HijriCalendarMethod)
        : 'UmmAlQura',
    },
    sunPath: {
      toggles: {
        annualBand: bool(rawToggles.annualBand, true),
        analemmas: bool(rawToggles.analemmas, true),
        belowHorizon: bool(rawToggles.belowHorizon, true),
        prayerNodes: bool(rawToggles.prayerNodes, true),
        qiblahAndAsrRings: bool(rawToggles.qiblahAndAsrRings, true),
        moonArc: bool(rawToggles.moonArc, false),
        angleGuides: bool(rawToggles.angleGuides, true),
        massingBlock: bool(rawToggles.massingBlock, false),
      },
      daytimeOnly: bool(rawSun.daytimeOnly, true),
      speedMult,
    },
    telescope: {
      epoch: rawTele.epoch === 'J2000' ? 'J2000' : 'JNow',
      refraction: rawTele.refraction === 'Airless' ? 'Airless' : 'Refracted',
      flipH: bool(rawTele.flipH, false),
      flipV: bool(rawTele.flipV, false),
      eclipseKind: rawTele.eclipseKind === 'lunar' ? 'lunar' : 'solar',
    },
  };
}

export function loadInitialPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (raw) {
      return sanitizePreferences(JSON.parse(raw));
    }

    // One-time migration from v0 legacy observer + locale keys
    const legObsRaw = localStorage.getItem(LEGACY_OBSERVER_STORAGE_KEY);
    const legLocale = localStorage.getItem(LEGACY_LOCALE_STORAGE_KEY);
    if (legObsRaw || legLocale) {
      const migratedObs = legObsRaw ? sanitizeObserver(JSON.parse(legObsRaw)) : DEFAULT_OBSERVER;
      return sanitizePreferences({
        ...DEFAULT_PREFERENCES,
        locale: legLocale === 'ar' ? 'ar' : 'en',
        observer: migratedObs,
        savedLocations: upsertSavedLocation(DEFAULT_PREFERENCES.savedLocations, migratedObs),
      });
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PREFERENCES;
}

export function persistPreferencesLocal(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function upsertSavedLocation(
  list: SavedLocationEntry[],
  obs: ObserverConfig,
): SavedLocationEntry[] {
  const cleanObs = sanitizeObserver(obs);
  const normName = cleanObs.name.trim().toLowerCase();
  const filtered = list.filter((item) => {
    const sameCoords =
      Math.abs(item.observer.latitudeDeg - cleanObs.latitudeDeg) < 0.005 &&
      Math.abs(item.observer.longitudeDeg - cleanObs.longitudeDeg) < 0.005;
    const sameName = item.observer.name.trim().toLowerCase() === normName;
    return !sameCoords && !sameName;
  });
  const id = `loc-${Math.round(cleanObs.latitudeDeg * 1000)}-${Math.round(cleanObs.longitudeDeg * 1000)}`;
  return [
    {
      id,
      observer: cleanObs,
      updatedAtIso: new Date().toISOString(),
    },
    ...filtered,
  ].slice(0, MAX_SAVED_LOCATIONS);
}
