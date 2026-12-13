import { useEffect, useRef, useState } from 'react';
import { Database, X } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { DashboardView } from './views/DashboardView';
import { SalatView } from './views/SalatView';
import { HilalView } from './views/HilalView';
import { HijriConverterView } from './views/HijriConverterView';
import { QiblahView } from './views/QiblahView';
import { SunPath3DView } from './views/SunPath3DView';
import { EclipseTelescopeView } from './views/EclipseTelescopeView';
import { SettingsView } from './views/SettingsView';
import {
  DEFAULT_PREFERENCES,
  loadInitialPreferences,
  persistPreferencesLocal,
  sanitizePreferences,
  upsertSavedLocation,
} from './services/preferences';
import {
  fetchDataStatus,
  fetchWindowsLocation,
  isTauriRuntime,
  loadDiskPreferences,
  openWindowsLocationSettings,
  saveDiskPreferences,
} from './services/zijBridge';
import type {
  DataStatusResponse,
  Locale,
  NavSection,
  ObserverConfig,
  SalatPreferences,
  SavedLocationEntry,
  SystemLocationResponse,
  UserPreferences,
} from './types/zij';

export function App() {
  const [prefs, setPrefs] = useState<UserPreferences>(loadInitialPreferences);
  const [locating, setLocating] = useState(false);
  const [locationMeta, setLocationMeta] = useState<SystemLocationResponse | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [dataStatus, setDataStatus] = useState<DataStatusResponse | null>(null);
  const [prefsDiskPath, setPrefsDiskPath] = useState<string | null>(null);
  const liveRust = isTauriRuntime();
  const hydratedFromDiskRef = useRef(false);

  const { activeSection: section, locale, observer, ephemPromptDismissed } = prefs;

  // Hydrate authoritative disk preferences from `<app_data_dir>/preferences.json` on launch
  useEffect(() => {
    if (!liveRust) return;
    let cancelled = false;
    loadDiskPreferences()
      .then((diskRaw) => {
        if (cancelled) return;
        hydratedFromDiskRef.current = true;
        if (diskRaw !== null && diskRaw !== undefined) {
          const clean = sanitizePreferences(diskRaw);
          setPrefs(clean);
          persistPreferencesLocal(clean);
        } else {
          void saveDiskPreferences(prefs).then((p) => {
            if (!cancelled && p) setPrefsDiskPath(p);
          });
        }
      })
      .catch(() => {
        hydratedFromDiskRef.current = true;
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveRust]);

  // Apply RTL/LTR + lang attributes and keep localStorage + Tauri preferences.json synchronized
  useEffect(() => {
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    persistPreferencesLocal(prefs);
    if (!liveRust) return;
    const timer = window.setTimeout(() => {
      if (!hydratedFromDiskRef.current) return;
      void saveDiskPreferences(prefs)
        .then((p) => {
          if (p) setPrefsDiskPath(p);
        })
        .catch(() => {});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [prefs, liveRust]);

  useEffect(() => {
    if (!liveRust) return;
    fetchDataStatus()
      .then(setDataStatus)
      .catch(() => {});
  }, [liveRust, section]);

  const setSection = (next: NavSection) =>
    setPrefs((prev) => ({ ...prev, activeSection: next }));

  const setLocale = (updater: Locale | ((prev: Locale) => Locale)) =>
    setPrefs((prev) => ({
      ...prev,
      locale: typeof updater === 'function' ? updater(prev.locale) : updater,
    }));

  const setObserver = (
    updater: ObserverConfig | ((prev: ObserverConfig) => ObserverConfig),
  ) =>
    setPrefs((prev) => ({
      ...prev,
      observer: typeof updater === 'function' ? updater(prev.observer) : updater,
    }));

  const updateSalatPrefs = (patch: Partial<SalatPreferences>) =>
    setPrefs((prev) => ({
      ...prev,
      salat: { ...prev.salat, ...patch },
    }));

  const handleDetectLocation = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const res = await fetchWindowsLocation(observer.reverseGeocodeLocation ?? false);
      const tzOffsetHours = Math.round((-new Date().getTimezoneOffset() / 60) * 4) / 4;
      const sysTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setLocationMeta(res);
      setPrefs((prev) => {
        const nextObs: ObserverConfig = {
          ...prev.observer,
          name:
            res.label ??
            (prev.locale === 'en' ? 'My Location (Device)' : 'موقعي الحالي'),
          latitudeDeg: res.latitudeDeg,
          longitudeDeg: res.longitudeDeg,
          elevationM:
            res.elevationM !== null ? Math.max(0, Math.round(res.elevationM)) : prev.observer.elevationM,
          utcOffsetHours: tzOffsetHours,
          timezoneIana: sysTz || prev.observer.timezoneIana,
        };
        return {
          ...prev,
          observer: nextObs,
          savedLocations: upsertSavedLocation(prev.savedLocations, nextObs),
        };
      });
    } catch (e) {
      setLocationError(String(e));
    } finally {
      setLocating(false);
    }
  };

  const handleOpenLocationSettings = async () => {
    try {
      await openWindowsLocationSettings();
    } catch (e) {
      setLocationError(String(e));
    }
  };

  const handleSaveCurrentLocation = () => {
    setPrefs((prev) => ({
      ...prev,
      savedLocations: upsertSavedLocation(prev.savedLocations, prev.observer),
    }));
  };

  const handleSelectSavedLocation = (entry: SavedLocationEntry) => {
    setPrefs((prev) => ({
      ...prev,
      observer: entry.observer,
    }));
  };

  const handleDeleteSavedLocation = (id: string) => {
    setPrefs((prev) => ({
      ...prev,
      savedLocations: prev.savedLocations.filter((x) => x.id !== id),
    }));
  };

  const handleResetPreferences = () => {
    const fresh: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      activeSection: 'settings',
      locale: prefs.locale,
    };
    setPrefs(fresh);
    persistPreferencesLocal(fresh);
    if (liveRust) {
      void saveDiskPreferences(fresh)
        .then((p) => {
          if (p) setPrefsDiskPath(p);
        })
        .catch(() => {});
    }
  };

  const showAnalyticBanner =
    liveRust &&
    dataStatus !== null &&
    !dataStatus.de440s.installed &&
    !ephemPromptDismissed &&
    dataStatus.activeEphemeris.toLowerCase().includes('analytic') &&
    section !== 'settings';

  return (
    <AppShell
      active={section}
      onSelect={setSection}
      locale={locale}
      onToggleLocale={() => setLocale((l) => (l === 'en' ? 'ar' : 'en'))}
      observer={observer}
      isLiveRust={liveRust}
      locating={locating}
      locationMeta={locationMeta}
      locationError={locationError}
      onDetectLocation={() => void handleDetectLocation()}
      onOpenLocationSettings={() => void handleOpenLocationSettings()}
    >
      {showAnalyticBanner && (
        <div className="mb-5 px-4 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {locale === 'en'
                ? 'Running on built-in Analytic ephemeris (~3–18″ accuracy). Download NASA JPL DE440s (~31 MB) in Settings for sub-arcsecond fundamental precision.'
                : 'المحرك يعمل حالياً بالأزياج التحليلية المدمجة (دقة ~3–18″). نزّل ملف NASA JPL DE440s (~31 ميجابايت) من الإعدادات لدقة فلكية عالية.'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSection('settings')}
              className="px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/40 font-medium cursor-pointer"
            >
              {locale === 'en' ? 'Open Settings' : 'فتح الإعدادات'}
            </button>
            <button
              type="button"
              onClick={() => setPrefs((prev) => ({ ...prev, ephemPromptDismissed: true }))}
              className="p-1 rounded-lg text-amber-300/70 hover:text-amber-100 cursor-pointer"
              title={locale === 'en' ? 'Dismiss' : 'إخفاء'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {section === 'dashboard' && (
        <DashboardView
          locale={locale}
          observer={observer}
          onChangeDeltaTModel={(deltaTModel) =>
            setObserver((o) => ({ ...o, deltaTModel }))
          }
        />
      )}
      {section === 'salat' && (
        <SalatView
          locale={locale}
          observer={observer}
          onChangeObserver={setObserver}
          salatPrefs={prefs.salat}
          onChangeSalatPrefs={updateSalatPrefs}
        />
      )}
      {section === 'hilal' && (
        <HilalView
          locale={locale}
          observer={observer}
          hilalPrefs={prefs.hilal}
          onChangeHilalPrefs={(patch) =>
            setPrefs((prev) => ({ ...prev, hilal: { ...prev.hilal, ...patch } }))
          }
        />
      )}
      {section === 'hijri' && (
        <HijriConverterView
          locale={locale}
          observer={observer}
          hijriPrefs={prefs.hijri}
          onChangeHijriPrefs={(patch) =>
            setPrefs((prev) => ({ ...prev, hijri: { ...prev.hijri, ...patch } }))
          }
        />
      )}
      {section === 'qiblah' && <QiblahView locale={locale} observer={observer} />}
      {section === 'sun_path_3d' && (
        <SunPath3DView
          locale={locale}
          observer={observer}
          salatPrefs={prefs.salat}
          onChangeSalatPrefs={updateSalatPrefs}
          sunPathPrefs={prefs.sunPath}
          onChangeSunPathPrefs={(patch) =>
            setPrefs((prev) => ({
              ...prev,
              sunPath: { ...prev.sunPath, ...patch },
            }))
          }
        />
      )}
      {section === 'eclipse_telescope' && (
        <EclipseTelescopeView
          locale={locale}
          observer={observer}
          telescopePrefs={prefs.telescope}
          onChangeTelescopePrefs={(patch) =>
            setPrefs((prev) => ({
              ...prev,
              telescope: { ...prev.telescope, ...patch },
            }))
          }
        />
      )}
      {section === 'settings' && (
        <SettingsView
          locale={locale}
          observer={observer}
          onChangeObserver={setObserver}
          savedLocations={prefs.savedLocations}
          onSelectSavedLocation={handleSelectSavedLocation}
          onSaveCurrentLocation={handleSaveCurrentLocation}
          onDeleteSavedLocation={handleDeleteSavedLocation}
          salatPrefs={prefs.salat}
          onChangeSalatPrefs={updateSalatPrefs}
          prefsDiskPath={prefsDiskPath}
          onResetPreferences={handleResetPreferences}
          locating={locating}
          locationMeta={locationMeta}
          locationError={locationError}
          onDetectLocation={() => void handleDetectLocation()}
          onOpenLocationSettings={() => void handleOpenLocationSettings()}
        />
      )}
    </AppShell>
  );
}

export default App;
