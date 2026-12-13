import { useEffect, useState } from 'react';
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
  fetchDataStatus,
  fetchWindowsLocation,
  isTauriRuntime,
  openWindowsLocationSettings,
} from './services/zijBridge';
import type {
  DataStatusResponse,
  Locale,
  NavSection,
  ObserverConfig,
  SystemLocationResponse,
} from './types/zij';

const OBSERVER_STORAGE_KEY = 'zij.observer.v1';
const LOCALE_STORAGE_KEY = 'zij.locale.v1';

const DEFAULT_OBSERVER: ObserverConfig = {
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
};

function loadSavedObserver(): ObserverConfig {
  try {
    const raw = localStorage.getItem(OBSERVER_STORAGE_KEY);
    if (!raw) return DEFAULT_OBSERVER;
    const parsed = JSON.parse(raw) as Partial<ObserverConfig>;
    return {
      ...DEFAULT_OBSERVER,
      ...parsed,
      latitudeDeg: Number.isFinite(parsed.latitudeDeg) ? parsed.latitudeDeg! : DEFAULT_OBSERVER.latitudeDeg,
      longitudeDeg: Number.isFinite(parsed.longitudeDeg) ? parsed.longitudeDeg! : DEFAULT_OBSERVER.longitudeDeg,
      elevationM: Number.isFinite(parsed.elevationM) ? parsed.elevationM! : DEFAULT_OBSERVER.elevationM,
      utcOffsetHours: Number.isFinite(parsed.utcOffsetHours) ? parsed.utcOffsetHours! : DEFAULT_OBSERVER.utcOffsetHours,
    };
  } catch {
    return DEFAULT_OBSERVER;
  }
}

function loadSavedLocale(): Locale {
  try {
    const raw = localStorage.getItem(LOCALE_STORAGE_KEY);
    return raw === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

export function App() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [locale, setLocale] = useState<Locale>(loadSavedLocale);
  const [observer, setObserver] = useState<ObserverConfig>(loadSavedObserver);
  const [locating, setLocating] = useState(false);
  const [locationMeta, setLocationMeta] = useState<SystemLocationResponse | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [dataStatus, setDataStatus] = useState<DataStatusResponse | null>(null);
  const [ephemPromptDismissed, setEphemPromptDismissed] = useState(false);
  const liveRust = isTauriRuntime();

  useEffect(() => {
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore storage errors
    }
  }, [locale]);

  useEffect(() => {
    try {
      localStorage.setItem(OBSERVER_STORAGE_KEY, JSON.stringify(observer));
    } catch {
      // ignore storage errors
    }
  }, [observer]);

  useEffect(() => {
    if (!liveRust) return;
    fetchDataStatus()
      .then(setDataStatus)
      .catch(() => {});
  }, [liveRust, section]);

  const handleDetectLocation = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const res = await fetchWindowsLocation(observer.reverseGeocodeLocation ?? false);
      const tzOffsetHours = Math.round((-new Date().getTimezoneOffset() / 60) * 4) / 4;
      const sysTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setLocationMeta(res);
      setObserver((prev) => ({
        ...prev,
        name:
          res.label ??
          (locale === 'en' ? 'My Location (Device)' : 'موقعي الحالي'),
        latitudeDeg: res.latitudeDeg,
        longitudeDeg: res.longitudeDeg,
        elevationM: res.elevationM !== null ? Math.max(0, Math.round(res.elevationM)) : prev.elevationM,
        utcOffsetHours: tzOffsetHours,
        timezoneIana: sysTz || prev.timezoneIana,
      }));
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
              onClick={() => setEphemPromptDismissed(true)}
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
      {section === 'salat' && <SalatView locale={locale} observer={observer} />}
      {section === 'hilal' && <HilalView locale={locale} observer={observer} />}
      {section === 'hijri' && <HijriConverterView locale={locale} observer={observer} />}
      {section === 'qiblah' && <QiblahView locale={locale} observer={observer} />}
      {section === 'sun_path_3d' && (
        <SunPath3DView locale={locale} observer={observer} />
      )}
      {section === 'eclipse_telescope' && (
        <EclipseTelescopeView locale={locale} observer={observer} />
      )}
      {section === 'settings' && (
        <SettingsView
          locale={locale}
          observer={observer}
          onChangeObserver={setObserver}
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
