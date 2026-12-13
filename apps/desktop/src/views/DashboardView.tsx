import { useEffect, useRef, useState } from 'react';
import { Sun, Moon, Clock, RefreshCw, Sparkles, Star, ShieldCheck, ExternalLink } from 'lucide-react';
import { fetchEphemerisSnapshot, openExternalUrl, verifyVsNasaHorizons } from '../services/zijBridge';
import type {
  DeltaTModel,
  EphemerisSnapshot,
  ExplainableResult,
  Locale,
  NasaVerificationResult,
  ObserverConfig,
} from '../types/zij';
import { TraceDrawer } from '../components/TraceDrawer';
import { Num } from '../components/Num';
import { ExplainTerm } from '../components/ExplainTerm';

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

function fmtRa(hours: number): string {
  const h = Math.floor(hours);
  const mFull = (hours - h) * 60;
  const m = Math.floor(mFull);
  const s = (mFull - m) * 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${s.toFixed(1).padStart(4, '0')}s`;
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

export function DashboardView({
  locale,
  observer,
  onChangeDeltaTModel,
}: DashboardViewProps) {
  const [dateStr, setDateStr] = useState(localTodayIso);
  const [hourUtc, setHourUtc] = useState(12.0);
  const [result, setResult] = useState<ExplainableResult<EphemerisSnapshot> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [nasaRes, setNasaRes] = useState<NasaVerificationResult | null>(null);
  const [nasaLoading, setNasaLoading] = useState<'sun' | 'moon' | null>(null);
  const [nasaError, setNasaError] = useState<string | null>(null);
  const reqSeqRef = useRef(0);

  const runNasaVerify = async (body: 'sun' | 'moon') => {
    const parsed = parseStrictIsoDate(dateStr);
    if (!parsed) {
      setNasaError(locale === 'en' ? 'Please enter a valid date (YYYY-MM-DD).' : 'يرجى إدخال تاريخ صحيح.');
      return;
    }
    const [y, m, d] = parsed;
    setNasaLoading(body);
    setNasaError(null);
    try {
      const res = await verifyVsNasaHorizons({
        year: y,
        month: m,
        day: d,
        hourUtc,
        body,
        refracted: false, // Airless topocentric comparison for exact astrometric parity
        observer,
      });
      setNasaRes(res);
    } catch (e) {
      setNasaError(String(e));
    } finally {
      setNasaLoading(null);
    }
  };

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
      const res = await fetchEphemerisSnapshot({
        year: y,
        month: m,
        day: d,
        hourUtc,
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
  }, [dateStr, hourUtc, observer]);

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
              ? 'Live topocentric ephemeris, Hohenkerk–Sinclair refraction & Lunar Mansion from Rust zij-core'
              : 'حساب فلكي سطحي مباشر مع انكسار هوهنكيرك ومنازل القمر عبر محرك zij-core'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            dir="ltr"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-amber-400"
          />
          <div
            dir="ltr"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm"
          >
            <span className="text-xs text-slate-400">UTC</span>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={23.99}
              step={0.5}
              value={hourUtc}
              onChange={(e) => setHourUtc(Number(e.target.value))}
              className="w-16 bg-transparent text-slate-100 tabular-nums focus:outline-none text-right"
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
                <ExplainTerm id="jd_utc" locale={locale}>JD (UTC)</ExplainTerm>
                <Clock className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <div className="mt-2 text-xl font-semibold text-slate-50 font-mono">
                <Num>{snap.jdUtc.toFixed(5)}</Num>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                <ExplainTerm id="tai_minus_utc" locale={locale}>
                  <Num>TAI − UTC = {snap.taiMinusUtcSec.toFixed(0)} s</Num>
                </ExplainTerm>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <ExplainTerm id="jde_tt" locale={locale}>JDE (TT)</ExplainTerm>
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="mt-2 text-xl font-semibold text-amber-300 font-mono">
                <Num>{snap.jdTt.toFixed(5)}</Num>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                <Num>TT − TAI = 32.184 s</Num>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md">
              <div className="text-xs text-slate-400">
                <ExplainTerm id="delta_t" locale={locale}>ΔT (TT − UT1)</ExplainTerm>
              </div>
              <div className="mt-2 text-xl font-semibold text-emerald-300 font-mono">
                <Num>{snap.deltaTSec.toFixed(3)} s</Num>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Legacy AT 5.7:{' '}
                <Num>
                  {snap.deltaTLegacySec.toFixed(2)} s (Δ {(snap.deltaTSec - snap.deltaTLegacySec).toFixed(2)} s)
                </Num>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{locale === 'en' ? 'Lunar Mansion (Manzil)' : 'منزلة القمر'}</span>
                <Star className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="mt-2 text-lg font-semibold text-amber-200">
                {locale === 'en'
                  ? `${snap.lunarMansion.transliteration} (${snap.lunarMansion.arabicName})`
                  : `${snap.lunarMansion.arabicName} (${snap.lunarMansion.transliteration})`}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                <Num>#{snap.lunarMansion.index}</Num> · {snap.lunarMansion.fiducialStar} ·{' '}
                <ExplainTerm id="elongation" locale={locale}>
                  <Num>ψ = {snap.elongationDeg.toFixed(2)}°</Num>
                </ExplainTerm>
              </div>
            </div>
          </div>

          {/* Sun & Moon Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[
              {
                title: locale === 'en' ? 'Sun — Topocentric & Apparent' : 'الشمس — الإحداثيات السطحية والظاهرية',
                body: snap.sun,
                icon: Sun,
                accent: 'from-amber-500/10 border-amber-500/25',
                badgeColor: 'text-amber-300',
              },
              {
                title: locale === 'en' ? 'Moon — Topocentric & Apparent' : 'القمر — الإحداثيات السطحية والظاهرية',
                body: snap.moon,
                icon: Moon,
                accent: 'from-indigo-500/10 border-indigo-500/25',
                badgeColor: 'text-indigo-300',
              },
            ].map(({ title, body, icon: Icon, accent, badgeColor }) => (
              <div
                key={title}
                className={`p-5 rounded-2xl bg-gradient-to-br ${accent} via-slate-900/70 to-slate-900/80 border`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-950/60 border border-slate-700/60 flex items-center justify-center">
                      <Icon className={`w-5 h-5 ${badgeColor}`} />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-slate-50">{title}</h3>
                      <p className="text-xs text-slate-400">
                        <ExplainTerm id="refraction" locale={locale}>
                          Refraction: <Num>{body.refractionArcmin.toFixed(2)}′</Num>
                        </ExplainTerm>
                      </p>
                    </div>
                  </div>
                  <ExplainTerm id="astronomical_unit" locale={locale}>
                    <Num className={`text-xs font-mono ${badgeColor}`}>
                      {body.distanceKm > 1_000_000
                        ? `${body.distanceAu.toFixed(6)} AU`
                        : `${body.distanceKm.toLocaleString(undefined, { maximumFractionDigits: 1 })} km`}
                    </Num>
                  </ExplainTerm>
                </div>

                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                    <div className="text-slate-400">Apparent Alt / Az</div>
                    <div className="mt-1 font-mono text-slate-100">
                      <Num>{body.altApparentDeg.toFixed(2)}° / {body.azDeg.toFixed(2)}°</Num>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                    <div className="text-slate-400">RA (Apparent)</div>
                    <div className="mt-1 font-mono text-slate-100">
                      <Num>{fmtRa(body.raHours)}</Num>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                    <div className="text-slate-400">Dec (Apparent)</div>
                    <div className="mt-1 font-mono text-slate-100">
                      <Num>{fmtDeg(body.decDeg)}</Num>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                    <div className="text-slate-400">
                      <ExplainTerm id="ecliptic_longitude" locale={locale}>Longitude λ</ExplainTerm>
                    </div>
                    <div className="mt-1 font-mono text-slate-100">
                      <Num>{fmtDeg(body.lonDeg)}</Num>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                    <div className="text-slate-400">
                      <ExplainTerm id="ecliptic_latitude" locale={locale}>Latitude β</ExplainTerm>
                    </div>
                    <div className="mt-1 font-mono text-slate-100">
                      <Num>{fmtDeg(body.latDeg)}</Num>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                    <div className="text-slate-400">Distance</div>
                    <div className="mt-1 font-mono text-slate-100">
                      <Num>{body.distanceKm.toLocaleString(undefined, { maximumFractionDigits: 1 })} km</Num>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Verify vs. NASA JPL Horizons Action Bar & Diff Card */}
          <section className="rounded-2xl border border-emerald-500/25 bg-slate-900/60 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {locale === 'en'
                    ? 'Live Verification vs. NASA JPL Horizons'
                    : 'التحقق المباشر مقابل خادم NASA JPL Horizons'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  onClick={() => void runNasaVerify('sun')}
                  disabled={nasaLoading !== null}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 font-medium cursor-pointer disabled:opacity-50"
                >
                  {nasaLoading === 'sun' ? 'Querying NASA...' : 'Verify Sun vs. NASA'}
                </button>
                <button
                  onClick={() => void runNasaVerify('moon')}
                  disabled={nasaLoading !== null}
                  className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/35 text-indigo-200 font-medium cursor-pointer disabled:opacity-50"
                >
                  {nasaLoading === 'moon' ? 'Querying NASA...' : 'Verify Moon vs. NASA'}
                </button>
              </div>
            </div>

            {nasaError && (
              <div className="p-4 text-xs text-rose-300 bg-rose-500/10">{nasaError}</div>
            )}

            {nasaRes && (
              <div className="p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400">
                  <span>
                    Target: <strong className="text-slate-100">{nasaRes.body}</strong> · Engine:{' '}
                    <span className="font-mono text-amber-300">{nasaRes.zijEphemeris}</span> · Mode:{' '}
                    {nasaRes.refracted ? 'Refracted' : 'Airless Topocentric'}
                  </span>
                  <a
                    href={nasaRes.horizonsUrl}
                    onClick={(e) => {
                      e.preventDefault();
                      void openExternalUrl(nasaRes.horizonsUrl);
                    }}
                    className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                  >
                    <span>Raw NASA Horizons Query</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-800/80">
                  <table className="w-full text-start border-collapse">
                    <thead className="bg-slate-950/70 text-slate-400 text-[11px]">
                      <tr>
                        <th className="px-3.5 py-2 text-start">Quantity</th>
                        <th className="px-3.5 py-2 text-start">Zij (`zij-core`)</th>
                        <th className="px-3.5 py-2 text-start">NASA JPL Horizons</th>
                        <th className="px-3.5 py-2 text-start">Delta (Zij − NASA)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-slate-300">Apparent RA</td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.zij.raDeg.toFixed(5)}°</Num></td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.nasa.raDeg.toFixed(5)}°</Num></td>
                        <td className="px-3.5 py-2 text-emerald-300"><Num>{nasaRes.deltas.dRaArcsec.toFixed(2)}″</Num></td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-slate-300">Apparent Dec</td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.zij.decDeg.toFixed(5)}°</Num></td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.nasa.decDeg.toFixed(5)}°</Num></td>
                        <td className="px-3.5 py-2 text-emerald-300"><Num>{nasaRes.deltas.dDecArcsec.toFixed(2)}″</Num></td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-slate-300">Topocentric Alt</td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.zij.altDeg.toFixed(5)}°</Num></td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.nasa.altDeg.toFixed(5)}°</Num></td>
                        <td className="px-3.5 py-2 text-emerald-300"><Num>{nasaRes.deltas.dAltArcsec.toFixed(2)}″</Num></td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-slate-300">Topocentric Az</td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.zij.azDeg.toFixed(5)}°</Num></td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.nasa.azDeg.toFixed(5)}°</Num></td>
                        <td className="px-3.5 py-2 text-emerald-300"><Num>{nasaRes.deltas.dAzArcsec.toFixed(2)}″</Num></td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-slate-300">Observer Distance</td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.zij.distanceKm.toFixed(1)} km</Num></td>
                        <td className="px-3.5 py-2 text-slate-100"><Num>{nasaRes.nasa.distanceKm.toFixed(1)} km</Num></td>
                        <td className="px-3.5 py-2 text-emerald-300"><Num>{nasaRes.deltas.dDistKm.toFixed(2)} km</Num></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {locale === 'en'
                    ? 'Note: Sub-arcsecond or small second-level differences can arise from ΔT updates (Bulletin A vs. built-in anchors), aberration/light-time conventions, or atmospheric refraction models when Refracted mode is enabled.'
                    : 'ملاحظة: قد تنتج فروق طفيفة بأجزاء من الثانية القوسية عن تحديثات قيمة ΔT (نشرة IERS Bulletin A) أو اختلاف نماذج الانكسار الجوي عند تفعيل وضع الانكسار.'}
                </p>
              </div>
            )}
          </section>

          <TraceDrawer provenance={result.provenance} trace={result.trace} locale={locale} />
        </>
      )}
    </div>
  );
}
