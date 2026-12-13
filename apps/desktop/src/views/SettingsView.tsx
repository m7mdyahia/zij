import type { CityShiftMode, DeltaTModel, Locale, ObserverConfig } from '../types/zij';

interface SettingsViewProps {
  locale: Locale;
  observer: ObserverConfig;
  onChangeObserver: (next: ObserverConfig) => void;
}

export function SettingsView({ locale, observer, onChangeObserver }: SettingsViewProps) {
  const update = <K extends keyof ObserverConfig>(key: K, value: ObserverConfig[K]) => {
    onChangeObserver({ ...observer, [key]: value });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
          {locale === 'en' ? 'Observer, Atmosphere & Engine Settings' : 'إعدادات الراصد والغلاف الجوي والمحرك'}
        </h2>
        <p className="text-sm text-slate-400 mt-0.5">
          All parameters map directly to `zij_core::ObserverLocation` and `AtmosphereParams`
        </p>
      </div>

      {/* Location */}
      <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
        <h3 className="text-sm font-semibold text-amber-300">Observer Location (WGS84)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Location Name</span>
            <input
              type="text"
              value={observer.name}
              onChange={(e) => update('name', e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Latitude (°N)</span>
            <input
              type="number"
              step="0.0001"
              value={observer.latitudeDeg}
              onChange={(e) => update('latitudeDeg', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Longitude (°E)</span>
            <input
              type="number"
              step="0.0001"
              value={observer.longitudeDeg}
              onChange={(e) => update('longitudeDeg', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Elevation (m)</span>
            <input
              type="number"
              value={observer.elevationM}
              onChange={(e) => update('elevationM', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">City Diameter (km)</span>
            <input
              type="number"
              min={0}
              value={observer.cityDiameterKm}
              onChange={(e) => update('cityDiameterKm', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">City Shift Mode</span>
            <select
              value={observer.cityShiftMode}
              onChange={(e) => update('cityShiftMode', e.target.value as CityShiftMode)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            >
              <option value="CenterSymmetric">CenterSymmetric (±D/2 — Modern Default)</option>
              <option value="WestEdgeLegacy">WestEdgeLegacy (+D Morning — AT Parity)</option>
            </select>
          </label>
        </div>
      </section>

      {/* Atmosphere & Delta T */}
      <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
        <h3 className="text-sm font-semibold text-amber-300">
          Atmosphere (Hohenkerk & Sinclair) & Time Scale
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Pressure (mbar)</span>
            <input
              type="number"
              value={observer.pressureMbar}
              onChange={(e) => update('pressureMbar', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Temperature (°C)</span>
            <input
              type="number"
              value={observer.temperatureC}
              onChange={(e) => update('temperatureC', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Relative Humidity (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={observer.humidityPct}
              onChange={(e) => update('humidityPct', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Lapse Rate (K/m)</span>
            <input
              type="number"
              step="0.0005"
              value={observer.lapseRateKPerM}
              onChange={(e) => update('lapseRateKPerM', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Wavelength (μm)</span>
            <input
              type="number"
              step="0.001"
              value={observer.wavelengthUm}
              onChange={(e) => update('wavelengthUm', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">ΔT Provider</span>
            <select
              value={observer.deltaTModel}
              onChange={(e) => update('deltaTModel', e.target.value as DeltaTModel)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            >
              <option value="iers">IERS Bulletin A (Modern)</option>
              <option value="espenak_meeus">Espenak-Meeus 2006 (Legacy Parity)</option>
            </select>
          </label>
        </div>
      </section>
    </div>
  );
}
