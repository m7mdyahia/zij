import { useEffect, useRef, useState } from 'react';
import { Globe, RefreshCw } from 'lucide-react';
import { fetchHilal, fetchHilalWorldMap } from '../services/zijBridge';
import type {
  CrescentVisibility,
  CrescentWorldMap,
  ExplainableResult,
  Locale,
  ObserverConfig,
  VisibilityCategory,
} from '../types/zij';
import { Num } from '../components/Num';
import { ExplainTerm } from '../components/ExplainTerm';
import { TraceDrawer } from '../components/TraceDrawer';

interface HilalViewProps {
  locale: Locale;
  observer: ObserverConfig;
}

const CRITERIA = ['Odeh', 'Yallop', 'SAAO', 'MABIMS', 'UmmAlQura'];

const CATEGORY_COLOR: Record<VisibilityCategory, string> = {
  EasilyNakedEye: '#34d399',
  NakedEyePerfect: '#facc15',
  OpticalOrNakedEye: '#e879f9',
  OpticalAidOnly: '#38bdf8',
  NotVisible: '#1e293b',
  Impossible: '#e11d48',
  Unknown: '#06b6d4',
};

function fmtLocalHours(h: number | null): string {
  if (h === null || !Number.isFinite(h)) return '----';
  const totalSec = Math.round(((h % 24) + 24) % 24 * 3600) % 86400;
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function HilalView({ locale, observer }: HilalViewProps) {
  const [dateStr, setDateStr] = useState('2027-03-08');
  const [criterion, setCriterion] = useState('Odeh');
  const [waxing, setWaxing] = useState(true);
  const [result, setResult] = useState<ExplainableResult<CrescentVisibility> | null>(null);
  const [mapData, setMapData] = useState<CrescentWorldMap | null>(null);
  const [loading, setLoading] = useState(false);
  const [mapLoading, setMapLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const loadLocal = async () => {
    setLoading(true);
    setError(null);
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const res = await fetchHilal({
        year: y || 2027,
        month: m || 3,
        day: d || 8,
        waxing,
        observer,
      });
      setResult(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const loadWorldMap = async () => {
    setMapLoading(true);
    setError(null);
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const grid = await fetchHilalWorldMap({
        year: y || 2027,
        month: m || 3,
        day: d || 8,
        waxing,
        criterion,
        width: 72,
        height: 36,
        deltaTModel: observer.deltaTModel,
      });
      setMapData(grid);
    } catch (e) {
      setError(String(e));
    } finally {
      setMapLoading(false);
    }
  };

  useEffect(() => {
    void loadLocal();
  }, [dateStr, waxing, observer]);

  useEffect(() => {
    if (!mapData || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    const cellW = cw / mapData.width;
    const cellH = ch / mapData.height;

    ctx.clearRect(0, 0, cw, ch);
    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        const cell = mapData.cells[y * mapData.width + x];
        ctx.fillStyle = CATEGORY_COLOR[cell.category] ?? '#0f172a';
        ctx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    // Subtle lat/lon graticule
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    for (let lon = -150; lon <= 150; lon += 30) {
      const px = ((lon + 180) / 360) * cw;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, ch);
      ctx.stroke();
    }
    for (let lat = -30; lat <= 30; lat += 30) {
      const py = ((60 - lat) / 120) * ch;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(cw, py);
      ctx.stroke();
    }

    // Observer marker
    const ox = ((observer.longitudeDeg + 180) / 360) * cw;
    const oy = ((60 - observer.latitudeDeg) / 120) * ch;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [mapData, observer.latitudeDeg, observer.longitudeDeg]);

  const v = result?.value;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            {locale === 'en' ? 'Crescent (Hilal) Visibility & World Map' : 'رؤية الهلال وخريطة العالم'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>Topocentric</span>
            <ExplainTerm id="arcv" locale={locale}>ARCV</ExplainTerm>,
            <ExplainTerm id="daz" locale={locale}>DAZ</ExplainTerm>,
            <ExplainTerm id="elongation" locale={locale}>ARCL</ExplainTerm>,
            <ExplainTerm id="crescent_width" locale={locale}>Crescent Width (W)</ExplainTerm>,
            <span>&amp;</span>
            <ExplainTerm id="odeh_criterion" locale={locale}>Odeh</ExplainTerm> /
            <ExplainTerm id="yallop_criterion" locale={locale}>Yallop</ExplainTerm>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            dir="ltr"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100 tabular-nums"
          />

          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-700/80 p-1 text-xs">
            <button
              onClick={() => setWaxing(true)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                waxing ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Waxing (New)
            </button>
            <button
              onClick={() => setWaxing(false)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                !waxing ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Waning (Old)
            </button>
          </div>

          <select
            value={criterion}
            onChange={(e) => setCriterion(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100"
          >
            {CRITERIA.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <button
            onClick={() => void loadLocal()}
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

      {v && (
        <>
          {/* Local Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <div className="text-slate-400">{waxing ? 'Sunset / Moonset' : 'Sunrise / Moonrise'}</div>
              <div className="mt-1 font-mono text-sm text-slate-100">
                <Num>{fmtLocalHours(v.sun_event_local_hours)} / {fmtLocalHours(v.moon_event_local_hours)}</Num>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <div className="text-slate-400">Lag Time / Moon Age</div>
              <div className="mt-1 font-mono text-sm text-amber-300">
                <Num>
                  {v.lag_minutes !== null ? `${v.lag_minutes.toFixed(1)} min` : '----'} ·{' '}
                  {v.moon_age_hours !== null ? `${v.moon_age_hours.toFixed(1)} h` : '----'}
                </Num>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <div className="text-slate-400">ARCV / DAZ / ARCL</div>
              <div className="mt-1 font-mono text-sm text-slate-100">
                <Num>
                  {v.best_time_arcv_deg.toFixed(2)}° / {v.best_time_daz_deg.toFixed(2)}° /{' '}
                  {v.best_time_arcl_deg.toFixed(2)}°
                </Num>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <div className="text-slate-400">Width W / Illum / Mag</div>
              <div className="mt-1 font-mono text-sm text-slate-100">
                <Num>
                  {v.best_time_width_arcmin.toFixed(2)}′ · {v.best_time_illumination_pct.toFixed(2)}% ·{' '}
                  {v.best_time_magnitude.toFixed(2)}
                </Num>
              </div>
            </div>
          </div>

          {/* 5 Criterion Verdicts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[v.odeh, v.yallop, v.saao, v.mabims, v.umm_al_qura].map((cv) => (
              <div
                key={cv.criterion}
                className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800/80"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">{cv.criterion}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: CATEGORY_COLOR[cv.category] }}
                  />
                </div>
                <div className="mt-1.5 text-xs font-medium text-amber-200">{cv.category}</div>
                <div className="mt-1 text-[11px] font-mono text-slate-400">
                  metric: <Num>{Number.isFinite(cv.metric) ? cv.metric.toFixed(2) : '—'}</Num>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Parallelized World Map Viewport */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-amber-400" />
            <span>
              Equirectangular Grid (<Num>−180°..+180°, −60°..+60°</Num>) · {criterion}
            </span>
          </span>
          <button
            onClick={() => void loadWorldMap()}
            disabled={mapLoading}
            className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-medium cursor-pointer disabled:opacity-50"
          >
            {mapLoading ? 'Computing 72×36 Grid (rayon)...' : 'Render World Map'}
          </button>
        </div>

        <div className="p-4 flex flex-col items-center justify-center bg-slate-950/80">
          {mapData ? (
            <canvas
              ref={canvasRef}
              width={720}
              height={300}
              className="w-full max-w-4xl rounded-xl border border-slate-800"
            />
          ) : (
            <div className="h-56 flex flex-col items-center justify-center text-xs text-slate-400">
              Click <span className="text-amber-300 font-medium mx-1">Render World Map</span> to run
              parallelized <span className="font-mono mx-1">zij_core::hilal::compute_crescent_world_map</span>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Easily Naked Eye
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" /> Naked Eye (Perfect)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-400" /> Optical / Possible Naked Eye
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Optical Aid Only
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Impossible
            </span>
          </div>
        </div>
      </div>

      {result && (
        <TraceDrawer provenance={result.provenance} trace={result.trace} locale={locale} />
      )}
    </div>
  );
}
