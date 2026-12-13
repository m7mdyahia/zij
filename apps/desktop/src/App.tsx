import { useEffect, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './views/DashboardView';
import { SalatView } from './views/SalatView';
import { HilalView } from './views/HilalView';
import { QiblahView } from './views/QiblahView';
import { EclipseTelescopeView } from './views/EclipseTelescopeView';
import { SettingsView } from './views/SettingsView';
import { isTauriRuntime } from './services/zijBridge';
import type { Locale, NavSection, ObserverConfig } from './types/zij';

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
  const liveRust = isTauriRuntime();

  useEffect(() => {
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <div className="h-screen w-screen flex overflow-hidden text-slate-100">
      <Sidebar
        active={section}
        onSelect={setSection}
        locale={locale}
        onToggleLocale={() => setLocale((l) => (l === 'en' ? 'ar' : 'en'))}
        observer={observer}
        isLiveRust={liveRust}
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
          {section === 'eclipse_telescope' && (
            <EclipseTelescopeView locale={locale} observer={observer} />
          )}
          {section === 'settings' && (
            <SettingsView
              locale={locale}
              observer={observer}
              onChangeObserver={setObserver}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
