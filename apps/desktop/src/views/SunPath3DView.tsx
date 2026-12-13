import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  Pause,
  Play,
  Sun,
  Calendar,
  Compass,
  Moon,
  AlertCircle,
} from 'lucide-react';
import type {
  AnnualSunMesh,
  ExplainableResult,
  Locale,
  ObserverConfig,
  SalatConventionId,
  SalatPreferences,
  SceneToggles,
  SkyPoint,
  SunPath3DData,
  SunPathPreferences,
} from '../types/zij';
import { fetchSunPath3D } from '../services/zijBridge';
import {
  buildSalatConventionPatch,
  getEffectiveSalatAngles,
} from '../services/preferences';
import {
  SunPathDomeCanvas,
  type CameraPreset,
} from '../components/sunpath/SunPathDomeCanvas';
import { SunPath2DCharts } from '../components/sunpath/SunPath2DCharts';
import { TraceDrawer } from '../components/TraceDrawer';
import { ExplainTerm } from '../components/ExplainTerm';
import { Num } from '../components/Num';

interface SunPath3DViewProps {
  locale: Locale;
  observer: ObserverConfig;
  salatPrefs: SalatPreferences;
  onChangeSalatPrefs: (patch: Partial<SalatPreferences>) => void;
  sunPathPrefs: SunPathPreferences;
  onChangeSunPathPrefs: (patch: Partial<SunPathPreferences>) => void;
}

/** Smoothly interpolates (alt, az) along a sampled SkyPoint curve with 0°/360° azimuth wrap handling. */
function interpolateSkyPoint(curve: SkyPoint[], minute: number): SkyPoint {
  if (curve.length === 0) {
    return { minuteOfDay: minute, altDeg: 0, azDeg: 180, isAboveHorizon: false };
  }
  const m = Math.max(0, Math.min(1440, minute));
  if (m <= curve[0].minuteOfDay) return curve[0];
  const last = curve[curve.length - 1];
  if (m >= last.minuteOfDay) return last;

  // Binary search bracket
  let lo = 0;
  let hi = curve.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (curve[mid].minuteOfDay <= m) lo = mid;
    else hi = mid;
  }
  const p0 = curve[lo];
  const p1 = curve[hi];
  const span = Math.max(p1.minuteOfDay - p0.minuteOfDay, 1e-6);
  const t = (m - p0.minuteOfDay) / span;

  const alt = p0.altDeg + t * (p1.altDeg - p0.altDeg);
  let daz = p1.azDeg - p0.azDeg;
  if (daz > 180) daz -= 360;
  if (daz < -180) daz += 360;
  const az = (p0.azDeg + t * daz + 360) % 360;

  return {
    minuteOfDay: m,
    altDeg: alt,
    azDeg: az,
    isAboveHorizon: alt >= 0,
  };
}

function doyToDate(year: number, doy: number): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(year, 0, 1));
  d.setUTCDate(Math.max(1, Math.min(365, Math.round(doy))));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function formatMinute(min: number): string {
  const clamped = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export function SunPath3DView({
  locale,
  observer,
  salatPrefs,
  onChangeSalatPrefs,
  sunPathPrefs,
  onChangeSunPathPrefs,
}: SunPath3DViewProps) {
  const isAr = locale === 'ar';
  const now = useMemo(() => new Date(), []);

  const [year, setYear] = useState(now.getFullYear());
  const [dayOfYear, setDayOfYear] = useState(() => {
    const start = new Date(now.getFullYear(), 0, 0);
    const diff = now.getTime() - start.getTime();
    return Math.max(1, Math.min(365, Math.floor(diff / 86_400_000)));
  });
  const [minuteOfDay, setMinuteOfDay] = useState(12 * 60); // 12:00 local default
  const {
    convention: prayerPreset,
    asrMadhab: asrMethod,
    highLatitude,
    customFajrAngleDeg,
    customIshaAngleDeg,
    elevationAffectsRiseSet,
    offsets,
  } = salatPrefs;
  const effectiveAngles = getEffectiveSalatAngles(salatPrefs);
  const { toggles, daytimeOnly, speedMult } = sunPathPrefs;

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('perspective');
  const [cameraPresetSeq, setCameraPresetSeq] = useState(0);

  // Animation states
  const [animateTime, setAnimateTime] = useState(false);
  const [animateYear, setAnimateYear] = useState(false);

  // Backend data & annual mesh cache
  const [result, setResult] = useState<ExplainableResult<SunPath3DData> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const annualCacheRef = useRef<{ key: string; mesh: AnnualSunMesh } | null>(null);

  const dateObj = useMemo(() => doyToDate(year, dayOfYear), [year, dayOfYear]);

  const annualCacheKey = `${year}:${observer.latitudeDeg.toFixed(4)}:${observer.longitudeDeg.toFixed(4)}:${observer.elevationM}:${observer.utcOffsetHours}:${observer.deltaTModel}:${observer.atmosphereEnabled ?? true}`;

  // Fetch from zij-core via Tauri IPC (reusing cached annual mesh when only day changes!)
  useEffect(() => {
    let cancelled = false;
    const cachedMesh =
      annualCacheRef.current?.key === annualCacheKey ? annualCacheRef.current.mesh : null;
    const needAnnual = cachedMesh === null;

    fetchSunPath3D({
      year: dateObj.year,
      month: dateObj.month,
      day: dateObj.day,
      observer,
      prayerPreset,
      asrMethod,
      highLatitude,
      customFajrAngleDeg,
      customIshaAngleDeg,
      elevationAffectsRiseSet,
      offsets,
      includeAnnualMesh: needAnnual,
      includeMoonArc: toggles.moonArc,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.value.annualMesh) {
          annualCacheRef.current = { key: annualCacheKey, mesh: res.value.annualMesh };
        }
        setResult({
          ...res,
          value: {
            ...res.value,
            annualMesh: res.value.annualMesh ?? cachedMesh,
          },
        });
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      });

    return () => {
      cancelled = true;
    };
  }, [
    dateObj.year,
    dateObj.month,
    dateObj.day,
    observer,
    prayerPreset,
    asrMethod,
    highLatitude,
    customFajrAngleDeg,
    customIshaAngleDeg,
    elevationAffectsRiseSet,
    offsets,
    toggles.moonArc,
    annualCacheKey,
  ]);

  const data = result?.value ?? null;

  // 60 FPS interpolated live Sun & Moon positions (ZERO IPC calls during scrubbing!)
  const liveSun = useMemo(
    () =>
      data
        ? interpolateSkyPoint(data.dayCurve, minuteOfDay)
        : { minuteOfDay, altDeg: 45, azDeg: 180, isAboveHorizon: true },
    [data, minuteOfDay],
  );
  const liveMoon = useMemo(
    () => (data?.moonCurve ? interpolateSkyPoint(data.moonCurve, minuteOfDay) : null),
    [data, minuteOfDay],
  );

  // Sunrise / Sunset bounds for Daytime Only animation
  const sunriseMin = useMemo(
    () => data?.eventMarkers.find((m) => m.kind === 'Shurooq')?.minuteOfDay ?? 360,
    [data],
  );
  const sunsetMin = useMemo(
    () => data?.eventMarkers.find((m) => m.kind === 'Maghrib')?.minuteOfDay ?? 1080,
    [data],
  );

  // Smooth Time-of-Day Animation Loop
  useEffect(() => {
    if (!animateTime) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (ts: number) => {
      const dtSec = Math.min((ts - lastTs) / 1000, 0.1);
      lastTs = ts;
      setMinuteOfDay((prev) => {
        let next = prev + dtSec * 24 * speedMult;
        if (daytimeOnly && sunriseMin < sunsetMin) {
          if (next > sunsetMin + 15 || next < sunriseMin - 15) {
            next = sunriseMin - 10;
          }
        } else if (next >= 1440) {
          next -= 1440;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animateTime, daytimeOnly, speedMult, sunriseMin, sunsetMin]);

  // Day-of-Year Animation Loop (watch the Sun climb/drop along the analemma)
  useEffect(() => {
    if (!animateYear) return;
    const id = window.setInterval(() => {
      setDayOfYear((d) => (d >= 365 ? 1 : d + 3));
    }, 90);
    return () => window.clearInterval(id);
  }, [animateYear]);

  const jumpToEvent = useCallback(
    (kind: string) => {
      const found = data?.eventMarkers.find((m) => m.kind === kind);
      if (found) {
        setAnimateTime(false);
        setMinuteOfDay(found.minuteOfDay);
      }
    },
    [data],
  );

  const selectCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetSeq((s) => s + 1);
  };

  const liveShadowRatio =
    liveSun.altDeg > 0.3 ? 1.0 / Math.tan((liveSun.altDeg * Math.PI) / 180) : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50 flex items-center gap-2.5">
            <Sun className="w-6 h-6 text-amber-400" />
            <span>
              {isAr
                ? 'محاكي مسار الشمس ثلاثي الأبعاد والشاخص'
                : '3D Sun-Path, Celestial Dome & Gnomon Simulator'}
            </span>
          </h2>
          <p className="text-sm text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {isAr ? 'قبة سماوية تفاعلية مع' : 'Interactive 3D dome with'}
            </span>
            <ExplainTerm id="analemma" locale={locale}>
              {isAr ? 'الأناليما' : 'Analemmas'}
            </ExplainTerm>
            <span>·</span>
            <ExplainTerm id="solstice" locale={locale}>
              {isAr ? 'الانقلابين' : 'Solstices'}
            </ExplainTerm>
            <span>·</span>
            <ExplainTerm id="equinox" locale={locale}>
              {isAr ? 'الاعتدالين' : 'Equinox'}
            </ExplainTerm>
            <span>·</span>
            <ExplainTerm id="gnomon" locale={locale}>
              {isAr ? 'ظل الشاخص' : 'Gnomon Shadows'}
            </ExplainTerm>
          </p>
        </div>

        {/* Camera Presets */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Camera className="w-4 h-4 text-slate-500 me-1" />
          {(
            [
              ['perspective', isAr ? 'منظور' : 'Perspective'],
              ['top', isAr ? 'علوي' : 'Top / Plan'],
              ['south', isAr ? 'جنوب' : 'South'],
              ['west_hilal', isAr ? 'أفق الغرب (هلال)' : 'West / Hilal'],
              ['fit', isAr ? 'ملاءمة' : 'Fit View'],
            ] as [CameraPreset, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => selectCamera(id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                cameraPreset === id
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split: 3D Celestial Dome (Left/Center) + Controls & 2D Charts (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* 3D Viewport + Live Telemetry + Quick-Jump Bar */}
        <div className="xl:col-span-8 flex flex-col gap-3">
          <div className="relative h-[520px] w-full">
            <SunPathDomeCanvas
              locale={locale}
              dayCurve={data?.dayCurve ?? []}
              moonCurve={data?.moonCurve ?? null}
              eventMarkers={data?.eventMarkers ?? []}
              annualMesh={data?.annualMesh ?? null}
              liveSun={liveSun}
              liveMoon={liveMoon}
              qiblahBearingDeg={data?.qiblahBearingDeg ?? 136.1}
              asrShafiiShadowRatio={data?.asrShafiiShadowRatio ?? 1.5}
              asrHanafiShadowRatio={data?.asrHanafiShadowRatio ?? 2.5}
              activeAsrMethod={asrMethod}
              toggles={toggles}
              cameraPreset={cameraPreset}
              cameraPresetSeq={cameraPresetSeq}
              onSelectEventMinute={(m) => {
                setAnimateTime(false);
                setMinuteOfDay(m);
              }}
            />

            {/* Floating Live HUD Overlay */}
            <div className="absolute top-3 start-3 pointer-events-none flex flex-wrap gap-2">
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur border border-slate-800/90 text-xs">
                <span className="text-slate-400 me-1.5">{isAr ? 'الوقت' : 'Local'}:</span>
                <Num className="text-amber-300 font-semibold">{formatMinute(minuteOfDay)}</Num>
                <span className="text-slate-500 mx-1.5">·</span>
                <Num className="text-slate-200">
                  {dateObj.year}-{String(dateObj.month).padStart(2, '0')}-
                  {String(dateObj.day).padStart(2, '0')}
                </Num>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur border border-slate-800/90 text-xs">
                <span className="text-slate-400 me-1">{isAr ? 'الارتفاع' : 'Alt'}:</span>
                <Num className={liveSun.altDeg >= 0 ? 'text-amber-300 font-semibold' : 'text-indigo-300 font-semibold'}>
                  {liveSun.altDeg.toFixed(2)}°
                </Num>
                <span className="text-slate-500 mx-1.5">·</span>
                <span className="text-slate-400 me-1">{isAr ? 'السمت' : 'Az'}:</span>
                <Num className="text-slate-100 font-semibold">{liveSun.azDeg.toFixed(2)}°</Num>
                <span className="text-slate-500 mx-1.5">·</span>
                <span className="text-slate-400 me-1">{isAr ? 'الظل' : 's/h'}:</span>
                <Num className="text-emerald-300 font-semibold">
                  {liveShadowRatio !== null ? `${liveShadowRatio.toFixed(2)}×` : '—'}
                </Num>
              </div>
            </div>
          </div>

          {/* Interactive Scrubbers & Animation Controls */}
          <div className="rounded-2xl bg-slate-900/75 border border-slate-800/80 p-4 space-y-4">
            {/* Time of Day Scrubber */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200 flex items-center gap-2">
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  {isAr ? 'وقت اليوم (سلاسة 60 إطار/ث)' : 'Time of Day (60 FPS Interpolated)'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setAnimateTime((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer border ${
                      animateTime
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-slate-800 text-slate-200 border-slate-700'
                    }`}
                  >
                    {animateTime ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {animateTime ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'تحريك اليوم' : 'Animate Time')}
                  </button>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={daytimeOnly}
                      onChange={(e) => onChangeSunPathPrefs({ daytimeOnly: e.target.checked })}
                      className="accent-amber-400"
                    />
                    {isAr ? 'النهار فقط' : 'Daytime Only'}
                  </label>
                  <select
                    value={speedMult}
                    onChange={(e) =>
                      onChangeSunPathPrefs({ speedMult: Number(e.target.value) as 1 | 5 | 10 | 20 })
                    }
                    className="bg-slate-950 border border-slate-700 rounded-lg px-1.5 py-0.5 text-[11px] text-slate-200"
                  >
                    <option value={1}>1×</option>
                    <option value={5}>5×</option>
                    <option value={10}>10×</option>
                    <option value={20}>20×</option>
                  </select>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={1439}
                step={1}
                value={Math.round(minuteOfDay)}
                onChange={(e) => {
                  setAnimateTime(false);
                  setMinuteOfDay(Number(e.target.value));
                }}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            {/* Day of Year Scrubber */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200 flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-sky-400" />
                  {isAr ? 'يوم السنة' : 'Day of Year'}:{' '}
                  <Num className="text-sky-300 font-semibold">
                    #{dayOfYear} ({dateObj.year}-{String(dateObj.month).padStart(2, '0')}-
                    {String(dateObj.day).padStart(2, '0')})
                  </Num>
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value) || 2026)}
                    className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5 text-xs text-slate-200 font-mono"
                  />
                  <button
                    onClick={() => setAnimateYear((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer border ${
                      animateYear
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                        : 'bg-slate-800 text-slate-200 border-slate-700'
                    }`}
                  >
                    {animateYear ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {animateYear ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'تحريك السنة' : 'Animate Year')}
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={365}
                step={1}
                value={dayOfYear}
                onChange={(e) => {
                  setAnimateYear(false);
                  setDayOfYear(Number(e.target.value));
                }}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            {/* Quick-Jump Pills */}
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/80">
              <button
                onClick={() => setDayOfYear(172)}
                className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-[11px] text-amber-300 cursor-pointer"
              >
                {isAr ? 'انقلاب صيفي' : 'Summer Solstice'}
              </button>
              <button
                onClick={() => setDayOfYear(79)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-200 cursor-pointer"
              >
                {isAr ? 'اعتدال' : 'Equinox'}
              </button>
              <button
                onClick={() => setDayOfYear(355)}
                className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-[11px] text-sky-300 cursor-pointer"
              >
                {isAr ? 'انقلاب شتوي' : 'Winter Solstice'}
              </button>

              <span className="mx-1 border-e border-slate-800" />

              {(
                [
                  ['Fajr', isAr ? 'الفجر' : 'Fajr'],
                  ['Shurooq', isAr ? 'الشروق' : 'Sunrise'],
                  ['Dhuhr', isAr ? 'الظهر' : 'Solar Noon'],
                  [asrMethod === 'Hanafi' ? 'AsrHanafi' : 'AsrShafii', isAr ? 'العصر' : 'Asr'],
                  ['Maghrib', isAr ? 'المغرب' : 'Sunset'],
                  ['Isha', isAr ? 'العشاء' : 'Isha'],
                  ['QiblahSun', isAr ? 'وقت القبلة (شمس)' : 'Qiblah Sun'],
                  ['QiblahShadow', isAr ? 'وقت القبلة (ظل)' : 'Qiblah Shadow'],
                ] as [string, string][]
              ).map(([kind, label]) => {
                const ev = data?.eventMarkers.find((m) => m.kind === kind);
                if (!ev) return null;
                return (
                  <button
                    key={kind}
                    onClick={() => jumpToEvent(kind)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer transition-colors ${
                      kind.startsWith('Qiblah')
                        ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300'
                        : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700/80 text-slate-200'
                    }`}
                  >
                    {label} <Num className="opacity-75 ms-1">{ev.localTimeStr.slice(0, 5)}</Num>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Panel: Coupled 2D SVG Charts + Scene Display Toggles + Prayer Settings */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          <SunPath2DCharts
            locale={locale}
            dayCurve={data?.dayCurve ?? []}
            annualMesh={data?.annualMesh ?? null}
            liveSun={liveSun}
            liveMoon={liveMoon}
            showMoon={toggles.moonArc}
            qiblahBearingDeg={data?.qiblahBearingDeg ?? 136.1}
            dayOfYear={dayOfYear}
            daylightHours={data?.daylightHours ?? 12}
            declinationNoonDeg={data?.declinationNoonDeg ?? 0}
            eotNoonMinutes={data?.eotNoonMinutes ?? 0}
          />

          {/* Display Toggles & Asr/Preset Controls */}
          <div className="rounded-2xl bg-slate-900/75 border border-slate-800/80 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              <span>{isAr ? 'طبقات المشهد ثلاثي الأبعاد' : '3D Scene Layers'}</span>
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs">
              {(
                [
                  ['annualBand', isAr ? 'نطاق الانقلابين والاعتدالين' : 'Annual Solstice Band'],
                  ['analemmas', isAr ? 'منحنيات الأناليما (24 ساعة)' : '24 Hourly Analemmas'],
                  ['belowHorizon', isAr ? 'قوس الشفق تحت الأفق (الفجر/العشاء)' : 'Below-Horizon Twilight'],
                  ['prayerNodes', isAr ? 'عقد مواقيت الصلاة والقبلة' : 'Prayer & Qiblah Nodes'],
                  ['qiblahAndAsrRings', isAr ? 'شعاع القبلة وحلقات ظل العصر' : 'Qiblah Ray & Asr Shadow Rings'],
                  ['moonArc', isAr ? 'مسار القمر ثلاثي الأبعاد (هلال)' : 'Moon Arc (Hilal 3D Mode)'],
                  ['angleGuides', isAr ? 'أدلة زاوية الارتفاع والسمت' : 'Altitude & Azimuth Guides'],
                  ['massingBlock', isAr ? 'استبدال الشاخص بمجسم مسجد' : 'Mosque Massing Block (vs. Gnomon)'],
                ] as [keyof SceneToggles, string][]
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950/60 border border-slate-800/70 hover:border-slate-700 cursor-pointer"
                >
                  <span className="text-slate-200">{label}</span>
                  <input
                    type="checkbox"
                    checked={toggles[key]}
                    onChange={(e) =>
                      onChangeSunPathPrefs({
                        toggles: { ...toggles, [key]: e.target.checked },
                      })
                    }
                    className="accent-amber-400 cursor-pointer"
                  />
                </label>
              ))}
            </div>

            {/* Convention & Asr Madhab */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/70 text-xs">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  {isAr ? 'طريقة الحساب' : 'Convention'}
                </label>
                <select
                  value={prayerPreset}
                  onChange={(e) =>
                    onChangeSalatPrefs(
                      buildSalatConventionPatch(e.target.value as SalatConventionId, salatPrefs),
                    )
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                >
                  <option value="AccurateTimesDefault">Default (18°/18°)</option>
                  <option value="Egyptian">Egyptian (19.5°/17.5°)</option>
                  <option value="MWL">MWL (18°/17°)</option>
                  <option value="UmmAlQura">Umm al-Qura</option>
                  <option value="ISNA">ISNA (15°/15°)</option>
                  <option value="Karachi">Karachi (18°/18°)</option>
                  <option value="Diyanet">Diyanet (18°/17°)</option>
                  <option value="Tehran">Tehran (17.7°/4.5°/14°)</option>
                  <option value="Moonsighting">Moonsighting (18°/18°)</option>
                  <option value="Custom">
                    Custom ({effectiveAngles.fajrDeg}°/{effectiveAngles.ishaDeg}°)
                  </option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  {isAr ? 'مذهب العصر' : 'Asr Ring'}
                </label>
                <select
                  value={asrMethod}
                  onChange={(e) =>
                    onChangeSalatPrefs({ asrMadhab: e.target.value as 'Standard' | 'Hanafi' })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                >
                  <option value="Standard">{isAr ? 'الجمهور' : 'Shafiʿi'}</option>
                  <option value="Hanafi">{isAr ? 'الحنفي' : 'Hanafi'}</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  {isAr ? 'زاوية الفجر (°)' : 'Fajr Angle (°)'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  step={0.1}
                  min={1}
                  max={30}
                  value={effectiveAngles.fajrDeg}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1 && n <= 30) {
                      onChangeSalatPrefs({
                        convention: 'Custom',
                        customFajrAngleDeg: Math.round(n * 100) / 100,
                        customIshaAngleDeg: effectiveAngles.ishaDeg,
                      });
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  {isAr ? 'زاوية العشاء (°)' : 'Isha Angle (°)'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  step={0.1}
                  min={1}
                  max={30}
                  value={effectiveAngles.ishaDeg}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1 && n <= 30) {
                      onChangeSalatPrefs({
                        convention: 'Custom',
                        customFajrAngleDeg: effectiveAngles.fajrDeg,
                        customIshaAngleDeg: Math.round(n * 100) / 100,
                      });
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 tabular-nums"
                />
              </div>
            </div>

            {/* Key Islamic Astronomy Readouts */}
            {data && (
              <div className="pt-2 border-t border-slate-800/70 grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/70">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Compass className="w-3 h-3 text-emerald-400" />
                    {isAr ? 'اتجاه القبلة' : 'Qiblah Ray'}
                  </div>
                  <Num className="text-emerald-300 font-semibold text-xs">
                    {data.qiblahBearingDeg.toFixed(2)}°
                  </Num>
                </div>
                <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/70">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Moon className="w-3 h-3 text-amber-400" />
                    {isAr ? 'ظل العصر' : 'Asr Shadow'}
                  </div>
                  <Num className="text-amber-300 font-semibold text-xs">
                    {(asrMethod === 'Hanafi'
                      ? data.asrHanafiShadowRatio
                      : data.asrShafiiShadowRatio
                    ).toFixed(2)}
                    × h
                  </Num>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Explainable Calculation Trace Drawer */}
      {result && (
        <TraceDrawer provenance={result.provenance} trace={result.trace} locale={locale} />
      )}
    </div>
  );
}
