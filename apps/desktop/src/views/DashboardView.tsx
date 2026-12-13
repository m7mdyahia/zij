import { useEffect, useState } from 'react';
import { Sun, Moon, Clock, RefreshCw, Sparkles } from 'lucide-react';
import { fetchEphemerisSnapshot } from '../services/zijBridge';
import type {
  DeltaTModel,
  EphemerisSnapshot,
  ExplainableResult,
  Locale,
  ObserverConfig,
} from '../types/zij';
import { TraceDrawer } from '../components/TraceDrawer';

interface DashboardViewProps {
  locale: Locale;
  observer: ObserverConfig;
  onChangeDeltaTModel: (m: DeltaTModel) => void;
}

function fmtDeg(deg: number): string {
  const sign = deg < 0 ? '-' : '';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const mFull = (abs - d) * 60;
  const m = Math.floor(mFull);
  const s = (mFull - m) * 60;
  return `${sign}${d}° ${String(m).padStart(2, '0')}′ ${s.toFixed(1).padStart(4, '0')}″`;
}

export function DashboardView({
  locale,
  observer,
  onChangeDeltaTModel,
}: DashboardViewProps) {
  const [dateStr, setDateStr] = useState('2026-12-13');
  const [hourUtc, setHourUtc] = useState(12.0);
  const [result, setResult] = useState<ExplainableResult<EphemerisSnapshot> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const res = await fetchEphemerisSnapshot({
        year: y || 2026,
        month: m || 12,
        day: d || 13,
        hourUtc,
        deltaTModel: observer.deltaTModel,
      });
      setResult(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [dateStr, hourUtc, observer.deltaTModel]);

  const snap = result?.value;

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            {locale === 'en' ? 'Ephemeris & Time Scales' : 'الأزياج والمقاييس الزمنية'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            {locale === 'en'
              ? 'Live fundamental astronomy snapshot computed directly by Rust zij-core'
              : 'حساب فلكي مباشر عبر محرك zij-core المكتوب بلغة Rust'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-amber-400"
          />
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm">
            <span className="text-xs text-slate-400">UTC</span>
            <input
              type="number"
              min={0}
              max={23.99}
              step={0.5}
              value={hourUtc}
              onChange={(e) => setHourUtc(Number(e.target.value))}
              className="w-16 bg-transparent text-slate-100 tabular-nums focus:outline-none text-end"
            />
            <span className="text-xs text-slate-500">h</span>
          </div>
          <select
            value={observer.deltaTModel}
            onChange={(e) => onChangeDeltaTModel(e.target.value as DeltaTModel)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
          >
            <option value="iers">ΔT: IERS Bulletin A (Modern)</option>
            <option value="espenak_meeus">ΔT: Espenak-Meeus 2006 (Legacy)</option>
          </select>
          <button
            onClick={() => void load()}
            className="p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 transition-colors cursor-pointer"
            title="Recompute"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}

      {snap && (
        <>
          {/* Time Scales Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>JD (UTC)</span>
                <Clock className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <div className="mt-2 text-xl font-semibold text-slate-50 font-mono tabular-nums">
                {snap.jdUtc.toFixed(5)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                TAI − UTC = {snap.taiMinusUtcSec.toFixed(0)} s
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>JDE (TT)</span>
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="mt-2 text-xl font-semibold text-amber-300 font-mono tabular-nums">
                {snap.jdTt.toFixed(5)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                TT − TAI = 32.184 s (exact)
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md">
              <div className="text-xs text-slate-400">ΔT (TT − UT1)</div>
              <div className="mt-2 text-xl font-semibold text-emerald-300 font-mono tabular-nums">
                {snap.deltaTSec.toFixed(3)} s
              </div>
              <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                Legacy AT 5.7: {snap.deltaTLegacySec.toFixed(2)} s (Δ{' '}
                {(snap.deltaTSec - snap.deltaTLegacySec).toFixed(2)} s)
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md">
              <div className="text-xs text-slate-400">Sun–Moon Elongation</div>
              <div className="mt-2 text-xl font-semibold text-indigo-300 font-mono tabular-nums">
                {snap.elongationDeg.toFixed(3)}°
              </div>
              <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                {fmtDeg(snap.elongationDeg)}
              </div>
            </div>
          </div>

          {/* Sun & Moon Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/10 via-slate-900/70 to-slate-900/80 border border-amber-500/25">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center">
                    <Sun className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-50">
                      {locale === 'en' ? 'Sun — Geocentric Ecliptic' : 'الشمس — الإحداثيات البروجية'}
                    </h3>
                    <p className="text-xs text-slate-400">Apparent of Date</p>
                  </div>
                </div>
                <span className="text-xs font-mono text-amber-300 tabular-nums">
                  {snap.sun.distanceAu.toFixed(6)} AU
                </span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                  <div className="text-slate-400">Longitude λ</div>
                  <div className="mt-1 font-mono text-sm text-slate-100 tabular-nums">
                    {fmtDeg(snap.sun.lonDeg)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                  <div className="text-slate-400">Latitude β</div>
                  <div className="mt-1 font-mono text-sm text-slate-100 tabular-nums">
                    {fmtDeg(snap.sun.latDeg)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                  <div className="text-slate-400">Distance</div>
                  <div className="mt-1 font-mono text-sm text-slate-100 tabular-nums">
                    {snap.sun.distanceKm.toLocaleString(undefined, { maximumFractionDigits: 1 })} km
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-slate-900/70 to-slate-900/80 border border-indigo-500/25">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
                    <Moon className="w-5 h-5 text-indigo-300" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-50">
                      {locale === 'en' ? 'Moon — Geocentric Ecliptic' : 'القمر — الإحداثيات البروجية'}
                    </h3>
                    <p className="text-xs text-slate-400">Apparent of Date</p>
                  </div>
                </div>
                <span className="text-xs font-mono text-indigo-300 tabular-nums">
                  {snap.moon.distanceKm.toLocaleString(undefined, { maximumFractionDigits: 2 })} km
                </span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                  <div className="text-slate-400">Longitude λ</div>
                  <div className="mt-1 font-mono text-sm text-slate-100 tabular-nums">
                    {fmtDeg(snap.moon.lonDeg)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                  <div className="text-slate-400">Latitude β</div>
                  <div className="mt-1 font-mono text-sm text-slate-100 tabular-nums">
                    {fmtDeg(snap.moon.latDeg)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                  <div className="text-slate-400">Distance</div>
                  <div className="mt-1 font-mono text-sm text-slate-100 tabular-nums">
                    {snap.moon.distanceAu.toFixed(6)} AU
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Explainable Calculation Trace */}
          <TraceDrawer provenance={result.provenance} trace={result.trace} locale={locale} />
        </>
      )}
    </div>
  );
}
