import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Telescope, Sun } from 'lucide-react';
import {
  fetchLunarEclipse,
  fetchSolarEclipse,
  fetchTelescopeCrescent,
} from '../services/zijBridge';
import type {
  ExplainableResult,
  Locale,
  LunarEclipseResponse,
  ObserverConfig,
  SolarEclipseResponse,
  TelescopePointing,
  TelescopePreferences,
} from '../types/zij';
import { Num } from '../components/Num';
import { ExplainTerm } from '../components/ExplainTerm';
import { TraceDrawer } from '../components/TraceDrawer';

interface EclipseTelescopeViewProps {
  locale: Locale;
  observer: ObserverConfig;
  telescopePrefs: TelescopePreferences;
  onChangeTelescopePrefs: (patch: Partial<TelescopePreferences>) => void;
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

export function EclipseTelescopeView({
  locale,
  observer,
  telescopePrefs,
  onChangeTelescopePrefs,
}: EclipseTelescopeViewProps) {
  const isEn = locale === 'en';
  // Telescope state
  const [teleDate, setTeleDate] = useState(localTodayIso);
  const [teleHourUtc, setTeleHourUtc] = useState(16.0);
  const { flipH, flipV, epoch, refraction, eclipseKind } = telescopePrefs;
  const [teleRes, setTeleRes] = useState<ExplainableResult<TelescopePointing> | null>(null);

  // Eclipse state (defaults to Aug 2, 2027 Great Egypt/Luxor Total Solar Eclipse)
  const [eclDate, setEclDate] = useState('2027-08-02');
  const [eclHourUtc, setEclHourUtc] = useState(10.0);
  const [solarRes, setSolarRes] = useState<ExplainableResult<SolarEclipseResponse> | null>(null);
  const [lunarRes, setLunarRes] = useState<ExplainableResult<LunarEclipseResponse> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const teleSeqRef = useRef(0);
  const eclSeqRef = useRef(0);

  const loadTelescope = async () => {
    const parsed = parseStrictIsoDate(teleDate);
    if (!parsed) {
      setError(isEn ? 'Please enter a valid telescope date (YYYY-MM-DD).' : 'يرجى إدخال تاريخ تلسكوب صحيح.');
      return;
    }
    const [y, m, d] = parsed;
    const seq = ++teleSeqRef.current;
    try {
      const res = await fetchTelescopeCrescent({
        year: y,
        month: m,
        day: d,
        hourUtc: teleHourUtc,
        epochMode: epoch,
        refractionMode: refraction,
        observer,
      });
      if (seq === teleSeqRef.current) setTeleRes(res);
    } catch (e) {
      if (seq === teleSeqRef.current) setError(String(e));
    }
  };

  const loadEclipse = async () => {
    const parsed = parseStrictIsoDate(eclDate);
    if (!parsed) {
      setError(isEn ? 'Please enter a valid eclipse date (YYYY-MM-DD).' : 'يرجى إدخال تاريخ كسوف/خسوف صحيح.');
      return;
    }
    const [y, m, d] = parsed;
    const seq = ++eclSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      if (eclipseKind === 'solar') {
        const res = await fetchSolarEclipse({
          year: y,
          month: m,
          day: d,
          approxHourUtc: eclHourUtc,
          observer,
        });
        if (seq === eclSeqRef.current) setSolarRes(res);
      } else {
        const res = await fetchLunarEclipse({
          year: y,
          month: m,
          day: d,
          approxHourUtc: eclHourUtc,
          observer,
        });
        if (seq === eclSeqRef.current) setLunarRes(res);
      }
    } catch (e) {
      if (seq === eclSeqRef.current) setError(String(e));
    } finally {
      if (seq === eclSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    void loadTelescope();
  }, [teleDate, teleHourUtc, epoch, refraction, observer]);

  useEffect(() => {
    void loadEclipse();
  }, [eclDate, eclHourUtc, eclipseKind, observer]);

  const gammaDeg = teleRes ? (teleRes.value.zenith_limb_angle * 180) / Math.PI : 0;
  const scaleX = flipH ? -1 : 1;
  const scaleY = flipV ? -1 : 1;
  const activeTrace = eclipseKind === 'solar' ? solarRes : lunarRes;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
          {locale === 'en' ? 'Eclipses & Telescope Crescent Pointing' : 'الكسوف وتوجيه التلسكوب نحو الهلال'}
        </h2>
        <p className="text-sm text-slate-400 mt-0.5">{observer.name}</p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Telescope Eyepiece Crescent Orientation Preview */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Telescope className="w-4 h-4 text-amber-400" />
              <ExplainTerm id="bright_limb" locale={locale}>
                {isEn ? 'Crescent Limb Pointing' : 'توجيه التلسكوب نحو حافة الهلال'}
              </ExplainTerm>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={epoch}
                onChange={(e) => onChangeTelescopePrefs({ epoch: e.target.value as 'JNow' | 'J2000' })}
                className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
              >
                <option value="JNow">{isEn ? 'JNow (Date)' : 'تاريخ اللحظة (JNow)'}</option>
                <option value="J2000">J2000.0</option>
              </select>
              <select
                value={refraction}
                onChange={(e) =>
                  onChangeTelescopePrefs({ refraction: e.target.value as 'Refracted' | 'Airless' })
                }
                className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
              >
                <option value="Refracted">{isEn ? 'Refracted' : 'مع الانكسار'}</option>
                <option value="Airless">{isEn ? 'Airless' : 'هندسي (بلا انكسار)'}</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              dir="ltr"
              value={teleDate}
              onChange={(e) => setTeleDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 tabular-nums"
            />
            <input
              type="number"
              dir="ltr"
              step={0.25}
              value={teleHourUtc}
              onChange={(e) => setTeleHourUtc(Number(e.target.value))}
              className="w-20 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 tabular-nums"
            />
            <span className="text-slate-400">UTC h</span>
          </div>

          <div className="flex items-center justify-center py-2">
            <svg viewBox="0 0 180 180" className="w-40 h-40">
              <circle cx="90" cy="90" r="82" fill="#020617" stroke="rgba(148,163,184,0.25)" strokeWidth="1.5" />
              <line x1="90" y1="12" x2="90" y2="168" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
              <line x1="12" y1="90" x2="168" y2="90" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
              <g transform={`translate(90 90) scale(${scaleX} ${scaleY}) rotate(${gammaDeg}) translate(-90 -90)`}>
                <path
                  d="M 90 36 A 54 54 0 1 1 90 144 A 46 54 0 1 0 90 36 Z"
                  fill="#fbbf24"
                  opacity="0.92"
                />
              </g>
            </svg>
          </div>

          {teleRes && (
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                <div className="text-slate-500">{isEn ? 'Zenith Limb Angle γ' : 'زاوية الحافة بالنسبة للسمت γ'}</div>
                <div className="text-amber-300 mt-0.5"><Num>{gammaDeg.toFixed(2)}°</Num></div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                <div className="text-slate-500">{isEn ? 'Crescent Alt / Az' : 'ارتفاع وسمت الحافة'}</div>
                <div className="text-slate-100 mt-0.5">
                  <Num>
                    {((teleRes.value.crescent_limb.horizontal.altitude * 180) / Math.PI).toFixed(2)}° /{' '}
                    {((teleRes.value.crescent_limb.horizontal.azimuth * 180) / Math.PI).toFixed(2)}°
                  </Num>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-4 text-xs text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={flipH}
                onChange={(e) => onChangeTelescopePrefs({ flipH: e.target.checked })}
                className="accent-amber-400"
              />
              {isEn ? 'Horizontal Flip' : 'قلب أفقي'}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={flipV}
                onChange={(e) => onChangeTelescopePrefs({ flipV: e.target.checked })}
                className="accent-amber-400"
              />
              {isEn ? 'Vertical Flip' : 'قلب رأسي'}
            </label>
          </div>
        </div>

        {/* Solar & Lunar Eclipse Circumstances */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Sun className="w-4 h-4 text-amber-400" />
              <ExplainTerm id="besselian_elements" locale={locale}>
                {isEn ? 'Solar & Lunar Eclipse Circumstances' : 'ظروف الكسوف الشمسي والخسوف القمري'}
              </ExplainTerm>
            </h3>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ExplainTerm id="j2000_jnow" locale={locale}>J2000</ExplainTerm>
              <ExplainTerm id="refraction" locale={locale}>{isEn ? 'Refraction' : 'الانكسار'}</ExplainTerm>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={eclipseKind}
              onChange={(e) => onChangeTelescopePrefs({ eclipseKind: e.target.value as 'solar' | 'lunar' })}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              <option value="solar">{isEn ? 'Solar Eclipse (Local)' : 'كسوف الشمس (محلي)'}</option>
              <option value="lunar">{isEn ? 'Lunar Eclipse (Global)' : 'خسوف القمر (عالمي)'}</option>
            </select>
            <input
              type="date"
              dir="ltr"
              value={eclDate}
              onChange={(e) => setEclDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 tabular-nums"
            />
            <input
              type="number"
              dir="ltr"
              step={0.5}
              value={eclHourUtc}
              onChange={(e) => setEclHourUtc(Number(e.target.value))}
              className="w-16 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 tabular-nums"
            />
            <button
              onClick={() => {
                onChangeTelescopePrefs({ eclipseKind: 'solar' });
                setEclDate('2027-08-02');
                setEclHourUtc(10.0);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 cursor-pointer"
            >
              {isEn ? 'Aug 2, 2027 Preset' : 'كسوف 2 أغسطس 2027'}
            </button>
            <button
              onClick={() => void loadEclipse()}
              className="p-1.5 rounded-lg bg-slate-800 text-amber-300 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {eclipseKind === 'solar' && solarRes && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs">
                <span className="font-semibold text-amber-200">
                  {isEn ? 'Type:' : 'النوع:'} {solarRes.value.raw.eclipse_type}
                </span>
                <Num className="font-mono text-slate-200">
                  Mag: {solarRes.value.raw.magnitude.toFixed(3)} · Obsc:{' '}
                  {(solarRes.value.raw.obscuration * 100).toFixed(1)}% · Central:{' '}
                  {solarRes.value.raw.central_duration_sec.toFixed(0)} s
                </Num>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
                {(
                  [
                    [
                      isEn ? 'C1 Partial Begin' : 'C1 بداية الجزئي',
                      solarRes.value.c1Utc,
                      solarRes.value.raw.c1_partial_begin,
                    ],
                    [
                      isEn ? 'C2 Central Begin' : 'C2 بداية الكلي',
                      solarRes.value.c2Utc,
                      solarRes.value.raw.c2_central_begin,
                    ],
                    [
                      isEn ? 'Maximum Eclipse' : 'ذروة الكسوف',
                      solarRes.value.maxUtc,
                      solarRes.value.raw.maximum,
                    ],
                    [
                      isEn ? 'C3 Central End' : 'C3 نهاية الكلي',
                      solarRes.value.c3Utc,
                      solarRes.value.raw.c3_central_end,
                    ],
                    [
                      isEn ? 'C4 Partial End' : 'C4 نهاية الجزئي',
                      solarRes.value.c4Utc,
                      solarRes.value.raw.c4_partial_end,
                    ],
                  ] as const
                ).map(([lbl, val, contact]) => (
                  <div key={String(lbl)} className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                    <div className="flex items-center justify-between gap-2 text-slate-500">
                      <span>{lbl}</span>
                      {contact && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded ${
                            contact.is_above_horizon
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {contact.sun_altitude_deg >= 0 ? '+' : ''}
                          {contact.sun_altitude_deg.toFixed(1)}°{' '}
                          {contact.is_above_horizon
                            ? ''
                            : isEn
                              ? '(Below)'
                              : '(تحت الأفق)'}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-slate-200">
                      <Num>{val ?? '----'}</Num>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {eclipseKind === 'lunar' && lunarRes && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs">
                <span className="font-semibold text-indigo-200">
                  {isEn ? 'Type:' : 'النوع:'} {lunarRes.value.raw.eclipse_type}
                </span>
                <Num className="font-mono text-slate-200">
                  Penumbral: {lunarRes.value.raw.penumbral_magnitude.toFixed(3)} · Umbral:{' '}
                  {lunarRes.value.raw.umbral_magnitude.toFixed(3)}
                </Num>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
                {[
                  [isEn ? 'P1 Penumbral Begin' : 'P1 بداية شبه الظل', lunarRes.value.p1Utc],
                  [isEn ? 'U1 Umbral Begin' : 'U1 بداية الظل', lunarRes.value.u1Utc],
                  [isEn ? 'U2 Totality Begin' : 'U2 بداية الكلي', lunarRes.value.u2Utc],
                  [isEn ? 'Maximum Eclipse' : 'ذروة الخسوف', lunarRes.value.maxUtc],
                  [isEn ? 'U3 Totality End' : 'U3 نهاية الكلي', lunarRes.value.u3Utc],
                  [isEn ? 'U4 Umbral End' : 'U4 نهاية الظل', lunarRes.value.u4Utc],
                  [isEn ? 'P4 Penumbral End' : 'P4 نهاية شبه الظل', lunarRes.value.p4Utc],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                    <div className="text-slate-500">{lbl}</div>
                    <div className="mt-1 text-slate-200">
                      <Num>{val ?? '----'}</Num>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {activeTrace && (
        <TraceDrawer provenance={activeTrace.provenance} trace={activeTrace.trace} locale={locale} />
      )}
    </div>
  );
}
