import { useEffect, useState, type ReactNode } from 'react';
import { listen } from '@tauri-apps/api/event';
import {
  BookmarkPlus,
  CheckCircle2,
  CloudDownload,
  Database,
  ExternalLink,
  HardDrive,
  Loader2,
  LocateFixed,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  CityShiftMode,
  DataStatusResponse,
  DeltaTModel,
  DownloadProgressEvent,
  HighLatMethodId,
  Locale,
  ObserverConfig,
  SalatConventionId,
  SalatPreferences,
  SavedLocationEntry,
  SystemLocationResponse,
} from '../types/zij';
import { downloadDataset, fetchDataStatus, isTauriRuntime } from '../services/zijBridge';
import {
  buildSalatConventionPatch,
  getEffectiveSalatAngles,
} from '../services/preferences';
import { ExplainTerm } from '../components/ExplainTerm';
import { Num } from '../components/Num';

interface SettingsViewProps {
  locale: Locale;
  observer: ObserverConfig;
  onChangeObserver: (next: ObserverConfig) => void;
  savedLocations: SavedLocationEntry[];
  onSelectSavedLocation: (entry: SavedLocationEntry) => void;
  onSaveCurrentLocation: () => void;
  onDeleteSavedLocation: (id: string) => void;
  salatPrefs: SalatPreferences;
  onChangeSalatPrefs: (patch: Partial<SalatPreferences>) => void;
  prefsDiskPath: string | null;
  onResetPreferences: () => void;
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

const COMMON_TIMEZONES = [
  'Fixed',
  'Africa/Cairo',
  'Asia/Riyadh',
  'Asia/Amman',
  'Asia/Dubai',
  'Asia/Baghdad',
  'Asia/Jakarta',
  'Asia/Kuala_Lumpur',
  'Asia/Karachi',
  'Asia/Tehran',
  'Europe/Istanbul',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'UTC',
];

function NumericField({
  label,
  value,
  onCommit,
  step,
  min,
  max,
}: {
  label: ReactNode;
  value: number;
  onCommit: (next: number) => void;
  step?: string | number;
  min?: number;
  max?: number;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  return (
    <label className="space-y-1">
      <span className="text-xs text-slate-400">{label}</span>
      <input
        type="number"
        dir="ltr"
        step={step}
        min={min}
        max={max}
        value={focused ? draft : String(value)}
        onFocus={() => {
          setFocused(true);
          setDraft(String(value));
        }}
        onBlur={() => {
          setFocused(false);
          const n = Number(draft);
          if (draft.trim() === '' || !Number.isFinite(n)) {
            setDraft(String(value));
          }
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (raw.trim() === '' || raw === '-' || raw === '.') return;
          const n = Number(raw);
          if (!Number.isFinite(n)) return;
          if (min !== undefined && n < min) return;
          if (max !== undefined && n > max) return;
          onCommit(n);
        }}
        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
      />
    </label>
  );
}

export function SettingsView({
  locale,
  observer,
  onChangeObserver,
  savedLocations,
  onSelectSavedLocation,
  onSaveCurrentLocation,
  onDeleteSavedLocation,
  salatPrefs,
  onChangeSalatPrefs,
  prefsDiskPath,
  onResetPreferences,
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
  const [confirmReset, setConfirmReset] = useState(false);

  const effectiveAngles = getEffectiveSalatAngles(salatPrefs);

  const updateOffset = (key: keyof SalatPreferences['offsets'], val: number) => {
    onChangeSalatPrefs({
      offsets: { ...salatPrefs.offsets, [key]: val },
    });
  };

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
          {locale === 'en'
            ? 'All parameters map directly to `zij_core::ObserverLocation`, `AtmosphereParams`, IANA DST timezone resolution, and persisted local preferences.'
            : 'ترتبط جميع الإعدادات مباشرة بموقع الراصد ومعاملات الغلاف الجوي والمنطقة الزمنية مع حفظ تلقائي محلي.'}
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
                {locale === 'en'
                  ? '1849–2150 CE planetary & lunar Chebyshev kernel (~31 MB)'
                  : 'أزياج الكواكب والقمر للفترة 1849–2150 م (~31 ميجابايت)'}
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
            <ExplainTerm id="wgs84" locale={locale}>
              {locale === 'en' ? 'Observer Location (WGS84) & Timezone' : 'موقع الراصد (WGS84) والمنطقة الزمنية'}
            </ExplainTerm>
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
        {/* Saved / Recent Locations Bar */}
        <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">
              {locale === 'en' ? 'Saved & Recent Locations' : 'المواقع المحفوظة والأخيرة'}
            </span>
            <button
              type="button"
              onClick={onSaveCurrentLocation}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-amber-200 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>{locale === 'en' ? 'Save Current Location' : 'حفظ الموقع الحالي'}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {savedLocations.map((entry) => {
              const isActive =
                Math.abs(entry.observer.latitudeDeg - observer.latitudeDeg) < 0.005 &&
                Math.abs(entry.observer.longitudeDeg - observer.longitudeDeg) < 0.005;
              return (
                <div
                  key={entry.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                    isActive
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSavedLocation(entry)}
                    className="cursor-pointer text-start"
                    title={`${entry.observer.latitudeDeg.toFixed(3)}, ${entry.observer.longitudeDeg.toFixed(3)}`}
                  >
                    {entry.observer.name}
                  </button>
                  {savedLocations.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteSavedLocation(entry.id)}
                      className="text-slate-500 hover:text-rose-300 cursor-pointer"
                      aria-label={locale === 'en' ? `Remove ${entry.observer.name}` : `حذف ${entry.observer.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              {locale === 'en' ? 'Location Name' : 'اسم الموقع'}
            </span>
            <input
              type="text"
              value={observer.name}
              onChange={(e) => update('name', e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            />
          </label>
          <NumericField
            label={locale === 'en' ? 'Latitude (°N)' : 'خط العرض (° شمالاً)'}
            value={observer.latitudeDeg}
            step="0.0001"
            min={-90}
            max={90}
            onCommit={(n) => update('latitudeDeg', n)}
          />
          <NumericField
            label={locale === 'en' ? 'Longitude (°E)' : 'خط الطول (° شرقاً)'}
            value={observer.longitudeDeg}
            step="0.0001"
            min={-180}
            max={180}
            onCommit={(n) => update('longitudeDeg', n)}
          />
          <NumericField
            label={locale === 'en' ? 'Elevation (m)' : 'الارتفاع عن سطح البحر (متر)'}
            value={observer.elevationM}
            min={-500}
            max={9000}
            onCommit={(n) => update('elevationM', n)}
          />
          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              {locale === 'en' ? 'Time Zone (IANA · Auto DST)' : 'المنطقة الزمنية (توقيت صيفي تلقائي)'}
            </span>
            <select
              value={
                COMMON_TIMEZONES.includes(observer.timezoneIana ?? 'Fixed')
                  ? (observer.timezoneIana ?? 'Fixed')
                  : '__custom__'
              }
              onChange={(e) => {
                const v = e.target.value;
                if (v !== '__custom__') update('timezoneIana', v);
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            >
              <option value="Fixed">
                {locale === 'en' ? 'Fixed UTC Offset (No DST)' : 'فرق توقيت ثابت (بدون توقيت صيفي)'}
              </option>
              {COMMON_TIMEZONES.filter((z) => z !== 'Fixed').map((z) => (
                <option key={z} value={z}>{z}</option>
              ))}
              {observer.timezoneIana && !COMMON_TIMEZONES.includes(observer.timezoneIana) && (
                <option value="__custom__">{observer.timezoneIana}</option>
              )}
            </select>
          </label>
          <NumericField
            label={
              observer.timezoneIana && observer.timezoneIana !== 'Fixed'
                ? locale === 'en'
                  ? 'Fallback UTC Offset (h)'
                  : 'فرق التوقيت الاحتياطي (ساعة)'
                : locale === 'en'
                  ? 'UTC Offset (Hours)'
                  : 'فرق التوقيت عن غرينتش (ساعة)'
            }
            value={observer.utcOffsetHours}
            step="0.25"
            min={-12}
            max={14}
            onCommit={(n) => update('utcOffsetHours', n)}
          />
          <NumericField
            label={locale === 'en' ? 'City Diameter (km)' : 'قطر المدينة (كم)'}
            value={observer.cityDiameterKm}
            min={0}
            max={200}
            onCommit={(n) => update('cityDiameterKm', n)}
          />
          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              <ExplainTerm id="city_shift" locale={locale}>
                {locale === 'en' ? 'City Shift Mode' : 'نمط إزاحة قطر المدينة'}
              </ExplainTerm>
            </span>
            <select
              value={observer.cityShiftMode}
              onChange={(e) => update('cityShiftMode', e.target.value as CityShiftMode)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            >
              <option value="CenterSymmetric">
                {locale === 'en'
                  ? 'CenterSymmetric (±D/2 — Modern Default)'
                  : 'متناظر حول المركز (±D/2 — الافتراضي)'}
              </option>
              <option value="WestEdgeLegacy">
                {locale === 'en'
                  ? 'WestEdgeLegacy (+D Morning)'
                  : 'الحافة الغربية (+D للصباح)'}
              </option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-300 pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={observer.reverseGeocodeLocation ?? false}
              onChange={(e) => update('reverseGeocodeLocation', e.target.checked)}
              className="accent-amber-400"
            />
            <span>
              {locale === 'en'
                ? 'Look up city name online via OpenStreetMap when locating'
                : 'جلب اسم المدينة عبر OpenStreetMap عند تحديد الموقع'}
            </span>
          </label>
        </div>
      </section>

      {/* Atmosphere & Delta T */}
      <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-amber-300">
            <ExplainTerm id="hohenkerk_sinclair" locale={locale}>
              {locale === 'en' ? 'Atmosphere (Hohenkerk & Sinclair)' : 'الغلاف الجوي (هوهنكيرك وسينكلير)'}
            </ExplainTerm>{' '}
            &amp; {locale === 'en' ? 'Time Scale' : 'المقياس الزمني'}
          </h3>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={observer.atmosphereEnabled ?? true}
              onChange={(e) => update('atmosphereEnabled', e.target.checked)}
              className="accent-amber-400"
            />
            <span>
              {locale === 'en'
                ? 'Include Atmospheric Refraction Effect'
                : 'تفعيل الأثر الجوي والانكسار'}
            </span>
          </label>
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm transition-opacity ${
            observer.atmosphereEnabled === false ? 'opacity-50' : ''
          }`}
        >
          <NumericField
            label={locale === 'en' ? 'Pressure (mbar)' : 'الضغط الجوي (مليبار)'}
            value={observer.pressureMbar}
            min={300}
            max={1100}
            onCommit={(n) => update('pressureMbar', n)}
          />
          <NumericField
            label={locale === 'en' ? 'Temperature (°C)' : 'درجة الحرارة (°م)'}
            value={observer.temperatureC}
            min={-60}
            max={60}
            onCommit={(n) => update('temperatureC', n)}
          />
          <NumericField
            label={locale === 'en' ? 'Relative Humidity (%)' : 'الرطوبة النسبية (%)'}
            value={observer.humidityPct}
            min={0}
            max={100}
            onCommit={(n) => update('humidityPct', n)}
          />
          <NumericField
            label={
              <ExplainTerm id="lapse_rate" locale={locale}>
                {locale === 'en' ? 'Lapse Rate (K/m)' : 'معدل التناقص الحراري (K/m)'}
              </ExplainTerm>
            }
            value={observer.lapseRateKPerM}
            step="0.0005"
            min={0.001}
            max={0.015}
            onCommit={(n) => update('lapseRateKPerM', n)}
          />
          <NumericField
            label={locale === 'en' ? 'Wavelength (μm)' : 'الطول الموجي (ميكرومتر)'}
            value={observer.wavelengthUm}
            step="0.001"
            min={0.3}
            max={2.0}
            onCommit={(n) => update('wavelengthUm', n)}
          />
          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              <ExplainTerm id="delta_t" locale={locale}>
                {locale === 'en' ? 'ΔT Provider' : 'مزود فرق التوقيت ΔT'}
              </ExplainTerm>
            </span>
            <select
              value={observer.deltaTModel}
              onChange={(e) => update('deltaTModel', e.target.value as DeltaTModel)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            >
              <option value="iers">
                {locale === 'en' ? 'IERS Bulletin A (Modern)' : 'نشرة IERS A (حديث)'}
              </option>
              <option value="espenak_meeus">
                {locale === 'en' ? 'Espenak-Meeus 2006 (Legacy Parity)' : 'إسبيناك-ميوس 2006 (توافقي)'}
              </option>
            </select>
          </label>
        </div>
      </section>

      {/* Default Prayer Calculation Preferences & Offsets */}
      <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-amber-300">
            {locale === 'en' ? 'Prayer Calculation Method & Precaution Offsets' : 'طريقة حساب مواقيت الصلاة والاحتياط'}
          </h3>
          <span className="text-[11px] text-slate-400">
            {locale === 'en' ? 'Shared & auto-saved across Salat and 3D Sun-Path' : 'تُحفظ تلقائياً وتُستخدم في المواقيت ومسار الشمس'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              {locale === 'en' ? 'Prayer Convention' : 'طريقة الحساب (الهيئة)'}
            </span>
            <select
              value={salatPrefs.convention}
              onChange={(e) =>
                onChangeSalatPrefs(
                  buildSalatConventionPatch(e.target.value as SalatConventionId, salatPrefs),
                )
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            >
              <option value="AccurateTimesDefault">
                {locale === 'en' ? 'Default (18° / 18°)' : 'الافتراضي (18° / 18°)'}
              </option>
              <option value="MWL">
                {locale === 'en' ? 'Muslim World League (18° / 17°)' : 'رابطة العالم الإسلامي (18° / 17°)'}
              </option>
              <option value="Egyptian">
                {locale === 'en' ? 'Egyptian General Authority (19.5° / 17.5°)' : 'الهيئة المصرية للمساحة (19.5° / 17.5°)'}
              </option>
              <option value="UmmAlQura">
                {locale === 'en' ? 'Umm al-Qura (18.5° / +90m, +120m Ramadan)' : 'أم القرى (18.5° / +90د، +120د رمضان)'}
              </option>
              <option value="ISNA">ISNA (15° / 15°)</option>
              <option value="Karachi">{locale === 'en' ? 'Karachi (18° / 18°)' : 'كراتشي (18° / 18°)'}</option>
              <option value="Diyanet">{locale === 'en' ? 'Diyanet (18° / 17°)' : 'ديانت تركيا (18° / 17°)'}</option>
              <option value="Tehran">{locale === 'en' ? 'Tehran (17.7° / 4.5° / 14°)' : 'طهران (17.7° / 4.5° / 14°)'}</option>
              <option value="Moonsighting">{locale === 'en' ? 'Moonsighting (18° / 18°)' : 'لجنة تحري الهلال (18° / 18°)'}</option>
              <option value="Custom">
                {locale === 'en'
                  ? `Custom (${effectiveAngles.fajrDeg}° / ${effectiveAngles.ishaDeg}°)`
                  : `زوايا مخصصة (${effectiveAngles.fajrDeg}° / ${effectiveAngles.ishaDeg}°)`}
              </option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              {locale === 'en' ? 'Asr Jurisprudence (Madhab)' : 'مذهب العصر'}
            </span>
            <select
              value={salatPrefs.asrMadhab}
              onChange={(e) =>
                onChangeSalatPrefs({ asrMadhab: e.target.value as 'Standard' | 'Hanafi' })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            >
              <option value="Standard">{locale === 'en' ? 'Standard (Shafiʿi / Maliki / Hanbali)' : 'الجمهور'}</option>
              <option value="Hanafi">{locale === 'en' ? 'Hanafi' : 'الحنفي'}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs text-slate-400">
              {locale === 'en' ? 'High-Latitude Fallback' : 'قاعدة خطوط العرض العليا'}
            </span>
            <select
              value={salatPrefs.highLatitude}
              onChange={(e) =>
                onChangeSalatPrefs({ highLatitude: e.target.value as HighLatMethodId })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
            >
              <option value="NearestLatitudeMWL2009">{locale === 'en' ? 'MWL 2009 (48°)' : 'رابطة العالم 2009 (48°)'}</option>
              <option value="MiddleOfNight">{locale === 'en' ? 'Middle of Night (1/2)' : 'منتصف الليل'}</option>
              <option value="OneSeventh">{locale === 'en' ? 'One-Seventh of Night (1/7)' : 'سُبع الليل'}</option>
              <option value="AngleBased">{locale === 'en' ? 'Angle-Based' : 'التقدير النسبي للزاوية'}</option>
              <option value="None">{locale === 'en' ? 'None (Raw Astronomical)' : 'بدون تقدير'}</option>
            </select>
          </label>

          <NumericField
            label={locale === 'en' ? 'Fajr Depression Angle (°)' : 'زاوية الفجر (°)'}
            value={effectiveAngles.fajrDeg}
            step="0.1"
            min={1}
            max={30}
            onCommit={(n) =>
              onChangeSalatPrefs({
                convention: 'Custom',
                customFajrAngleDeg: n,
                customIshaAngleDeg: effectiveAngles.ishaDeg,
              })
            }
          />
          <NumericField
            label={
              effectiveAngles.usesFixedIshaInterval
                ? locale === 'en'
                  ? 'Isha Angle (°) — overrides +90/+120m'
                  : 'زاوية العشاء (°) — يلغي +90/+120 د'
                : locale === 'en'
                  ? 'Isha Depression Angle (°)'
                  : 'زاوية العشاء (°)'
            }
            value={effectiveAngles.ishaDeg}
            step="0.1"
            min={1}
            max={30}
            onCommit={(n) =>
              onChangeSalatPrefs({
                convention: 'Custom',
                customFajrAngleDeg: effectiveAngles.fajrDeg,
                customIshaAngleDeg: n,
              })
            }
          />

          <label className="flex items-center gap-2 text-xs text-slate-300 pt-5 cursor-pointer sm:col-span-2 lg:col-span-3">
            <input
              type="checkbox"
              checked={salatPrefs.elevationAffectsRiseSet}
              onChange={(e) => onChangeSalatPrefs({ elevationAffectsRiseSet: e.target.checked })}
              className="accent-amber-400"
            />
            <span>
              {locale === 'en'
                ? 'Apply observer elevation horizon dip to Shurooq & Maghrib (leave off for flat city-wide timetables)'
                : 'تطبيق انخفاض الأفق الناتج عن الارتفاع على الشروق والمغرب (اتركه معطلاً لتقويمات المدن المسطحة)'}
            </span>
          </label>
        </div>

        <div className="pt-3 border-t border-slate-800/80 space-y-2">
          <div className="text-xs text-slate-400">
            {locale === 'en' ? 'Manual Precaution Offsets (minutes)' : 'إزاحات الاحتياط اليدوية (بالدقائق)'}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <NumericField
              label={locale === 'en' ? 'Fajr' : 'الفجر'}
              value={salatPrefs.offsets.fajrMin}
              step="0.5"
              min={-60}
              max={60}
              onCommit={(n) => updateOffset('fajrMin', n)}
            />
            <NumericField
              label={locale === 'en' ? 'Shurooq' : 'الشروق'}
              value={salatPrefs.offsets.shurooqMin}
              step="0.5"
              min={-60}
              max={60}
              onCommit={(n) => updateOffset('shurooqMin', n)}
            />
            <NumericField
              label={locale === 'en' ? 'Dhuhr' : 'الظهر'}
              value={salatPrefs.offsets.dhuhrMin}
              step="0.5"
              min={-60}
              max={60}
              onCommit={(n) => updateOffset('dhuhrMin', n)}
            />
            <NumericField
              label={locale === 'en' ? 'Asr' : 'العصر'}
              value={salatPrefs.offsets.asrMin}
              step="0.5"
              min={-60}
              max={60}
              onCommit={(n) => updateOffset('asrMin', n)}
            />
            <NumericField
              label={locale === 'en' ? 'Maghrib' : 'المغرب'}
              value={salatPrefs.offsets.maghribMin}
              step="0.5"
              min={-60}
              max={60}
              onCommit={(n) => updateOffset('maghribMin', n)}
            />
            <NumericField
              label={locale === 'en' ? 'Isha' : 'العشاء'}
              value={salatPrefs.offsets.ishaMin}
              step="0.5"
              min={-60}
              max={60}
              onCommit={(n) => updateOffset('ishaMin', n)}
            />
          </div>
        </div>
      </section>

      {/* Preferences Auto-Save & Reset */}
      <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
            <HardDrive className="w-4 h-4" />
            <span>{locale === 'en' ? 'Preferences Persistence' : 'حفظ التفضيلات والاستعادة'}</span>
          </h3>
          <p className="text-xs text-slate-400">
            {locale === 'en'
              ? 'Language, active tab, saved locations, prayer method, and view options are saved automatically.'
              : 'تُحفظ اللغة، التبويب النشط، المواقع، طريقة حساب الصلاة، وخيارات العرض تلقائياً.'}
          </p>
          <p className="text-[11px] font-mono text-slate-500 break-all" dir="ltr">
            {prefsDiskPath
              ? `Disk: ${prefsDiskPath}`
              : isTauriRuntime()
                ? 'Storage: AppData preferences.json + localStorage'
                : 'Storage: Browser localStorage'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {confirmReset ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onResetPreferences();
                  setConfirmReset(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-medium text-rose-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{locale === 'en' ? 'Confirm Reset' : 'تأكيد الاستعادة'}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                {locale === 'en' ? 'Cancel' : 'إلغاء'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{locale === 'en' ? 'Reset All Preferences' : 'إعادة ضبط التفضيلات'}</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
