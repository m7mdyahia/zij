import { useEffect, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './views/DashboardView';
import { SalatView } from './views/SalatView';
import { HilalView } from './views/HilalView';
import { QiblahView } from './views/QiblahView';
import { SunPath3DView } from './views/SunPath3DView';
import { EclipseTelescopeView } from './views/EclipseTelescopeView';
import { SettingsView } from './views/SettingsView';
import {
  fetchWindowsLocation,
  isTauriRuntime,
  openWindowsLocationSettings,
} from './services/zijBridge';
import type {
  Locale,
  NavSection,
  ObserverConfig,
  SystemLocationResponse,
} from './types/zij';

const DEFAULT_OBSERVER: ObserverConfig = {
  name: 'Cairo, Egypt',
  latitudeDeg: 30.0569,
  longitudeDeg: 31.2228,
  elevationM: 50,
  utcOffsetHours: 2,
  cityDiameterKm: 0,
  cityShiftMode: 'CenterSymmetric',
  pressureMbar: 1010,
  temperatureC: 10,
  humidityPct: 60,
  lapseRateKPerM: 0.0065,
  wavelengthUm: 0.574,
  deltaTModel: 'iers',
};

export function App() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [locale, setLocale] = useState<Locale>('en');
  const [observer, setObserver] = useState<ObserverConfig>(DEFAULT_OBSERVER);
  const [locating, setLocating] = useState(false);
  const [locationMeta, setLocationMeta] = useState<SystemLocationResponse | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const liveRust = isTauriRuntime();

  useEffect(() => {
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [locale]);

  const handleDetectLocation = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const res = await fetchWindowsLocation();
      const tzOffsetHours = Math.round((-new Date().getTimezoneOffset() / 60) * 4) / 4;
      setLocationMeta(res);
      setObserver((prev) => ({
        ...prev,
        name:
          res.label ??
          (locale === 'en' ? 'My Location (Windows)' : 'موقعي الحالي (ويندوز)'),
        latitudeDeg: res.latitudeDeg,
        longitudeDeg: res.longitudeDeg,
        elevationM: res.elevationM !== null ? Math.max(0, Math.round(res.elevationM)) : prev.elevationM,
        utcOffsetHours: tzOffsetHours,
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

  return (
    <div className="h-screen w-screen flex overflow-hidden text-slate-100">
      <Sidebar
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
      />

      <main className="flex-1 overflow-y-auto px-8 py-7">
        <div className="max-w-6xl mx-auto">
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
        </div>
      </main>
    </div>
  );
}

export default App;
