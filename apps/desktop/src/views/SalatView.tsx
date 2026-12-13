import { useEffect, useRef, useState } from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { fetchPrayerTimes } from '../services/zijBridge';
import type {
  ExplainableResult,
  Locale,
  ObserverConfig,
  PrayerTimesResponse,
} from '../types/zij';
import { Num } from '../components/Num';
import { ExplainTerm } from '../components/ExplainTerm';
import { TraceDrawer } from '../components/TraceDrawer';

interface SalatViewProps {
  locale: Locale;
  observer: ObserverConfig;
}

const PRAYERS: {
  key: keyof Omit<PrayerTimesResponse, 'highLatitudeFallbackApplied'>;
  en: string;
  ar: string;
}[] = [
  { key: 'fajr', en: 'Fajr', ar: 'الفجر' },
  { key: 'shurooq', en: 'Shurooq', ar: 'الشروق' },
  { key: 'dhuhr', en: 'Dhuhr', ar: 'الظهر' },
  { key: 'asr', en: 'Asr', ar: 'العصر' },
  { key: 'maghrib', en: 'Maghrib', ar: 'المغرب' },
  { key: 'isha', en: 'Isha', ar: 'العشاء' },
];

function localTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function parseStrictIsoDate(iso: string): [number, number, number] | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function SalatView({ locale, observer }: SalatViewProps) {
  const [dateStr, setDateStr] = useState(localTodayIso);
  const [preset, setPreset] = useState('AccurateTimesDefault');
  const [asrMethod, setAsrMethod] = useState<'Standard' | 'Hanafi'>('Standard');
  const [highLat, setHighLat] = useState('NearestLatitudeMWL2009');
  const [result, setResult] = useState<ExplainableResult<PrayerTimesResponse> | null>(null);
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
      const res = await fetchPrayerTimes({
        year: y,
        month: m,
        day: d,
        convention: preset,
        asrMadhab: asrMethod,
        highLatitude: highLat,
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
  }, [dateStr, preset, asrMethod, highLat, observer]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            {locale === 'en' ? 'Islamic Prayer Times (Salat)' : 'مواقيت الصلاة'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>{observer.name} ·</span>
            <ExplainTerm id="city_shift" locale={locale}>
              City Shift: <span className="text-amber-300">{observer.cityShiftMode}</span>
            </ExplainTerm>
            <span>(<Num>{observer.cityDiameterKm} km</Num>)</span>
            <span>·</span>
            <ExplainTerm id="twilight_angle" locale={locale}>Angles</ExplainTerm>
            <span>·</span>
            <ExplainTerm id="asr_shadow" locale={locale}>Asr</ExplainTerm>
            <span>·</span>
            <ExplainTerm id="high_latitude" locale={locale}>High-Lat</ExplainTerm>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <input
            type="date"
            dir="ltr"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100 tabular-nums"
          />
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100"
          >
            <option value="AccurateTimesDefault">
              {locale === 'en' ? 'Accurate Times Default (18° / 18°)' : 'الافتراضي (18° / 18°)'}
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
          </select>

          <select
            value={asrMethod}
            onChange={(e) => setAsrMethod(e.target.value as 'Standard' | 'Hanafi')}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100"
          >
            <option value="Standard">{locale === 'en' ? 'Asr: Standard (1×)' : 'العصر: الجمهور (مثل)'}</option>
            <option value="Hanafi">{locale === 'en' ? 'Asr: Hanafi (2×)' : 'العصر: الحنفي (مثلان)'}</option>
          </select>

          <select
            value={highLat}
            onChange={(e) => setHighLat(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100"
          >
            <option value="NearestLatitudeMWL2009">
              {locale === 'en' ? 'High-Lat: MWL 2009 (48°)' : 'خطوط العرض العليا: رابطة العالم (48°)'}
            </option>
            <option value="MiddleOfNight">
              {locale === 'en' ? 'High-Lat: Middle of Night' : 'خطوط العرض العليا: منتصف الليل'}
            </option>
            <option value="OneSeventh">
              {locale === 'en' ? 'High-Lat: One-Seventh' : 'خطوط العرض العليا: سُبع الليل'}
            </option>
            <option value="AngleBased">
              {locale === 'en' ? 'High-Lat: Angle-Based' : 'خطوط العرض العليا: التقدير النسبي للزاوية'}
            </option>
          </select>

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
          {result.value.highLatitudeFallbackApplied && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200">
              {locale === 'en'
                ? 'High-latitude fallback method was applied because astronomical twilight persisted or exceeded the night threshold.'
                : 'تم تطبيق قاعدة خطوط العرض العليا لأن الشفق الفلكي استمر أو تجاوز الحد الليلي المقدر.'}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PRAYERS.map((p) => {
              const entry = result.value[p.key];
              return (
                <div
                  key={p.key}
                  className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 hover:border-amber-500/35 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-300">
                      {locale === 'en' ? p.en : p.ar}
                    </span>
                    <Clock className="w-4 h-4 text-amber-400/70" />
                  </div>
                  <div className="mt-3 text-3xl font-semibold font-mono text-amber-200">
                    <Num>{entry.hhMmSs}</Num>
                  </div>
                  <div className="mt-2 text-xs text-slate-400">
                    {locale === 'en' ? 'Rounded:' : 'مقرّب:'}{' '}
                    <Num className="font-mono text-slate-200">{entry.hhMm}</Num>
                  </div>
                </div>
              );
            })}
          </div>

          <TraceDrawer provenance={result.provenance} trace={result.trace} locale={locale} />
        </>
      )}
    </div>
  );
}
