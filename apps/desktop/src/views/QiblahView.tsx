import { useEffect, useRef, useState } from 'react';
import { Compass, RefreshCw } from 'lucide-react';
import { fetchQiblah } from '../services/zijBridge';
import type { ExplainableResult, Locale, ObserverConfig, QiblahResponse } from '../types/zij';
import { Num } from '../components/Num';
import { ExplainTerm } from '../components/ExplainTerm';
import { TraceDrawer } from '../components/TraceDrawer';

interface QiblahViewProps {
  locale: Locale;
  observer: ObserverConfig;
}

function localTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function parseStrictIsoDate(iso: string): [number, number, number] | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function QiblahView({ locale, observer }: QiblahViewProps) {
  const [dateStr, setDateStr] = useState(localTodayIso);
  const [result, setResult] = useState<ExplainableResult<QiblahResponse> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const reqSeqRef = useRef(0);

  const load = async () => {
    const parsed = parseStrictIsoDate(dateStr);
    if (!parsed) {
      setError(locale === 'en' ? 'Please enter a valid date (YYYY-MM-DD).' : 'يرجى إدخال تاريخ صحيح.');
      return;
    }
    const [y, m, d] = parsed;
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchQiblah({
        year: y,
        month: m,
        day: d,
        observer,
      });
      if (seq === reqSeqRef.current) setResult(res);
    } catch (e) {
      if (seq === reqSeqRef.current) setError(String(e));
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [dateStr, observer]);

  const bearing = result?.value.bearingDeg ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            {locale === 'en' ? 'Qiblah Direction & Solar Alignment' : 'اتجاه القبلة ووقت تعامد الشمس'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">{observer.name}</p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            dir="ltr"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100 tabular-nums"
          />
          <button
            onClick={() => void load()}
            className="p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 cursor-pointer"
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

      {result && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 flex flex-col items-center justify-center">
              <svg viewBox="0 0 240 240" className="w-60 h-60">
                <circle cx="120" cy="120" r="106" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="1.5" />
                <circle cx="120" cy="120" r="84" fill="none" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 5" />
                <text x="120" y="26" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="600">N</text>
                <text x="218" y="124" textAnchor="middle" fill="#94a3b8" fontSize="11">E</text>
                <text x="120" y="224" textAnchor="middle" fill="#94a3b8" fontSize="11">S</text>
                <text x="22" y="124" textAnchor="middle" fill="#94a3b8" fontSize="11">W</text>
                <g transform={`rotate(${bearing} 120 120)`}>
                  <line x1="120" y1="120" x2="120" y2="38" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
                  <polygon points="120,28 113,44 127,44" fill="#fbbf24" />
                </g>
                <circle cx="120" cy="120" r="5" fill="#fbbf24" />
              </svg>
              <div className="mt-2 text-xs text-slate-400">
                Live Compass · {observer.name}
              </div>
            </div>

            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Compass className="w-4 h-4 text-amber-400" />
                  <ExplainTerm id="qiblah_bearing" locale={locale}>
                    Great-Circle / WGS84 Bearing to Ka&apos;bah
                  </ExplainTerm>
                </div>
                <div className="mt-2 text-3xl font-semibold font-mono text-amber-300">
                  <Num>{bearing.toFixed(2)}°</Num>
                </div>
                <div className="mt-1 text-xs text-slate-500">Clockwise from True North</div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-2.5">
                <div className="text-xs font-medium text-slate-300">
                  <ExplainTerm id="qiblah_time" locale={locale}>Qiblah Alignment Times (Local)</ExplainTerm>
                </div>
                <div className="flex justify-between text-sm text-slate-400 font-mono">
                  <span>Sun at Qiblah Azimuth:</span>
                  <Num className="text-amber-200">{result.value.sunAtQiblah ?? 'No daylight alignment'}</Num>
                </div>
                <div className="flex justify-between text-sm text-slate-400 font-mono">
                  <span>Shadow toward Qiblah:</span>
                  <Num className="text-amber-200">{result.value.shadowAtQiblah ?? 'No daylight alignment'}</Num>
                </div>
              </div>
            </div>
          </div>

          <TraceDrawer provenance={result.provenance} trace={result.trace} locale={locale} />
        </>
      )}
    </div>
  );
}
