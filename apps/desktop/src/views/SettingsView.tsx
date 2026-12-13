import { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import {
  CheckCircle2,
  CloudDownload,
  Database,
  ExternalLink,
  Loader2,
  LocateFixed,
  RefreshCw,
} from 'lucide-react';
import type {
  CityShiftMode,
  DataStatusResponse,
  DeltaTModel,
  DownloadProgressEvent,
  Locale,
  ObserverConfig,
  SystemLocationResponse,
} from '../types/zij';
import { downloadDataset, fetchDataStatus, isTauriRuntime } from '../services/zijBridge';
import { ExplainTerm } from '../components/ExplainTerm';
import { Num } from '../components/Num';

interface SettingsViewProps {
  locale: Locale;
  observer: ObserverConfig;
  onChangeObserver: (next: ObserverConfig) => void;
  locating: boolean;
  locationMeta: SystemLocationResponse | null;
  locationError: string | null;
  onDetectLocation: () => void;
  onOpenLocationSettings: () => void;
}

function fmtSize(bytes: number | null): string {
  if (bytes === null) return '—';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtDate(unixSec: number | null): string {
  if (unixSec === null) return '—';
  return new Date(unixSec * 1000).toISOString().slice(0, 10);
}

export function SettingsView({
  locale,
  observer,
  onChangeObserver,
  locating,
  locationMeta,
  locationError,
  onDetectLocation,
  onOpenLocationSettings,
}: SettingsViewProps) {
  const [dataStatus, setDataStatus] = useState<DataStatusResponse | null>(null);
  const [busyKind, setBusyKind] = useState<'de440s' | 'iers_finals' | null>(null);
  const [progress, setProgress] = useState<DownloadProgressEvent | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  const update = <K extends keyof ObserverConfig>(key: K, value: ObserverConfig[K]) => {
    onChangeObserver({ ...observer, [key]: value });
  };

  const refreshStatus = async () => {
    if (!isTauriRuntime()) return;
    try {
      const s = await fetchDataStatus();
      setDataStatus(s);
    } catch (e) {
      setDataError(String(e));
    }
  };

  useEffect(() => {
    void refreshStatus();
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;
    void listen<DownloadProgressEvent>('dataset-download-progress', (ev) => {
      setProgress(ev.payload);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const handleDownload = async (kind: 'de440s' | 'iers_finals') => {
    setBusyKind(kind);
    setProgress(null);
    setDataError(null);
    try {
      const updated = await downloadDataset(kind);
      setDataStatus(updated);
    } catch (e) {
      setDataError(String(e));
    } finally {
      setBusyKind(null);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
          {locale === 'en'
            ? 'Observer, Atmosphere & Official Data'
            : 'إعدادات الراصد والغلاف الجوي والبيانات الرسمية'}
        </h2>
        <p className="text-sm text-slate-400 mt-0.5">
          All parameters map directly to `zij_core::ObserverLocation`, `AtmosphereParams`, and hot-swappable `AppState`
        </p>
      </div>

      {/* Official Astronomical Data Manager */}
      <section className="p-5 rounded-2xl bg-slate-900/60 border border-amber-500/25 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
            <Database className="w-4 h-4" />
            <span>
              {locale === 'en'
                ? 'Official Astronomical Data (NASA JPL & IERS)'
                : 'البيانات الفلكية الرسمية (ناسا JPL و IERS)'}
            </span>
          </h3>
          <button
            onClick={() => void refreshStatus()}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            title="Refresh status"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {dataError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {dataError}
          </div>
        )}

        {dataStatus && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* DE440s Card */}
            <div className="p-4 rounded-xl bg-slate-950/65 border border-slate-800/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-100">NASA JPL DE440s (.bsp)</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                    dataStatus.de440s.installed
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {dataStatus.de440s.installed && <CheckCircle2 className="w-3 h-3" />}
                  {dataStatus.de440s.installed ? 'Active (DE440s)' : `Fallback: ${dataStatus.activeEphemeris}`}
                </span>
              </div>
              <div className="text-slate-400">
                1550–2650 CE planetary &amp; lunar Chebyshev kernel (~31 MB)
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Size: <Num>{fmtSize(dataStatus.de440s.sizeBytes)}</Num></span>
                <span>Updated: <Num>{fmtDate(dataStatus.de440s.updatedUnixSec)}</Num></span>
              </div>
              {busyKind === 'de440s' && progress && (
                <div className="space-y-1">
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{
                        width: progress.totalBytes
                          ? `${Math.min(100, (progress.downloadedBytes / progress.totalBytes) * 100)}%`
                          : '40%',
                      }}
                    />
                  </div>
                  <div className="text-[10px] text-amber-300 font-mono">
                    <Num>{fmtSize(progress.downloadedBytes)}</Num>
                    {progress.totalBytes ? (
                      <> / <Num>{fmtSize(progress.totalBytes)}</Num></>
                    ) : null}
                  </div>
                </div>
              )}
              <button
                onClick={() => void handleDownload('de440s')}
                disabled={busyKind !== null}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 font-medium cursor-pointer disabled:opacity-50"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>
                  {busyKind === 'de440s'
                    ? 'Downloading & Validating...'
                    : dataStatus.de440s.installed
                      ? 'Re-download / Update DE440s'
                      : 'Download DE440s (~31 MB)'}
                </span>
              </button>
            </div>

            {/* IERS Bulletin A Card */}
            <div className="p-4 rounded-xl bg-slate-950/65 border border-slate-800/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-100">IERS Bulletin A (finals2000A.all)</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                    dataStatus.iersFinals.installed
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {dataStatus.iersFinals.installed && <CheckCircle2 className="w-3 h-3" />}
                  {dataStatus.iersFinals.installed ? 'Live Bulletin A' : 'Built-in Anchors'}
                </span>
              </div>
              <div className="text-slate-400">
                Daily observed &amp; predicted UT1 − UTC / ΔT table (~3.5 MB)
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Size: <Num>{fmtSize(dataStatus.iersFinals.sizeBytes)}</Num></span>
                <span>Updated: <Num>{fmtDate(dataStatus.iersFinals.updatedUnixSec)}</Num></span>
              </div>
              {busyKind === 'iers_finals' && progress && (
                <div className="text-[10px] text-amber-300 font-mono">
                  Downloaded <Num>{fmtSize(progress.downloadedBytes)}</Num>
                </div>
              )}
              <button
                onClick={() => void handleDownload('iers_finals')}
                disabled={busyKind !== null}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 font-medium cursor-pointer disabled:opacity-50"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>
                  {busyKind === 'iers_finals'
                    ? 'Downloading & Validating...'
                    : dataStatus.iersFinals.installed
                      ? 'Update IERS Bulletin A'
                      : 'Download IERS Bulletin A (~3.5 MB)'}
                </span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Location */}
      <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-amber-300">
            <ExplainTerm id="wgs84" locale={locale}>Observer Location (WGS84)</ExplainTerm>
          </h3>
          <div className="flex items-center gap-2">
            {locationMeta && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <CheckCircle2 className="w-3 h-3" />
                <span>{locationMeta.source}</span>
                <span>·</span>
                <Num>±{locationMeta.accuracyM} m</Num>
              </span>
            )}
            <button
              onClick={onDetectLocation}
              disabled={locating}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
              <span>
                {locating
                  ? locale === 'en'
                    ? 'Requesting Windows Location...'
                    : 'جارٍ طلب الموقع من ويندوز...'
                  : locale === 'en'
                    ? 'Use Accurate Windows Location'
                    : 'استخدام الموقع الدقيق من ويندوز'}
              </span>
            </button>
          </div>
        </div>

        {locationError && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>{locationError.replace('LOCATION_DENIED: ', '')}</span>
            {locationError.includes('LOCATION_DENIED') && isTauriRuntime() && (
              <button
                onClick={onOpenLocationSettings}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-medium cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>
                  {locale === 'en'
                    ? 'Open Windows Location Settings'
                    : 'فتح إعدادات الموقع في ويندوز'}
                </span>
              </button>
            )}
          </div>
        )}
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
              dir="ltr"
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
              dir="ltr"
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
              dir="ltr"
              value={observer.elevationM}
              onChange={(e) => update('elevationM', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">City Diameter (km)</span>
            <input
              type="number"
              dir="ltr"
              min={0}
              value={observer.cityDiameterKm}
              onChange={(e) => update('cityDiameterKm', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              <ExplainTerm id="city_shift" locale={locale}>City Shift Mode</ExplainTerm>
            </span>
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
          <ExplainTerm id="hohenkerk_sinclair" locale={locale}>
            Atmosphere (Hohenkerk &amp; Sinclair)
          </ExplainTerm>{' '}
          &amp; Time Scale
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Pressure (mbar)</span>
            <input
              type="number"
              dir="ltr"
              value={observer.pressureMbar}
              onChange={(e) => update('pressureMbar', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Temperature (°C)</span>
            <input
              type="number"
              dir="ltr"
              value={observer.temperatureC}
              onChange={(e) => update('temperatureC', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Relative Humidity (%)</span>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={100}
              value={observer.humidityPct}
              onChange={(e) => update('humidityPct', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              <ExplainTerm id="lapse_rate" locale={locale}>Lapse Rate (K/m)</ExplainTerm>
            </span>
            <input
              type="number"
              dir="ltr"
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
              dir="ltr"
              step="0.001"
              value={observer.wavelengthUm}
              onChange={(e) => update('wavelengthUm', Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              <ExplainTerm id="delta_t" locale={locale}>ΔT Provider</ExplainTerm>
            </span>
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
