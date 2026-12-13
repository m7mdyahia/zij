import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  ExternalLink,
  Moon,
  RefreshCw,
} from 'lucide-react';
import {
  convertGregorianToHijriAll,
  convertHijriToGregorianAll,
  fetchDualMonthGrid,
  openExternalUrl,
} from '../services/zijBridge';
import type {
  DualMonthGrid,
  HijriCalendarMethod,
  HijriMethodResult,
  HijriPreferences,
  Locale,
  ObserverConfig,
} from '../types/zij';
import { Num } from '../components/Num';
import { ExplainTerm } from '../components/ExplainTerm';

interface HijriConverterViewProps {
  locale: Locale;
  observer: ObserverConfig;
  hijriPrefs: HijriPreferences;
  onChangeHijriPrefs: (patch: Partial<HijriPreferences>) => void;
}

const HIJRI_MONTHS_EN = [
  'Muharram',
  'Safar',
  "Rabi' al-Awwal",
  "Rabi' al-Thani",
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhu al-Qi'dah",
  'Dhu al-Hijjah',
];

const HIJRI_MONTHS_AR = [
  'محرم',
  'صفر',
  'ربيع الأول',
  'ربيع الآخر',
  'جمادى الأولى',
  'جمادى الآخرة',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة',
];

const GREG_MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const GREG_MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

const WD_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WD_SHORT_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

interface MethodMeta {
  method: HijriCalendarMethod;
  badge: string;
  titleEn: string;
  titleAr: string;
  subEn: string;
  subAr: string;
  accent: string;
  refUrl?: string;
  refLabelEn?: string;
  refLabelAr?: string;
}

const METHOD_META: Record<HijriCalendarMethod, MethodMeta> = {
  TabularApproximate: {
    method: 'TabularApproximate',
    badge: '1',
    titleEn: 'Approximate (Tabular / Kuwaiti)',
    titleAr: 'الطريقة التقريبية (الحساب الجدولي)',
    subEn: '30-year arithmetic leap cycle (no crescent evaluation)',
    subAr: 'دورة حسابية ثابتة من 30 سنة (بدون رصد أو حساب فلكي للهلال)',
    accent: 'border-slate-700/80',
  },
  CrescentVisibility: {
    method: 'CrescentVisibility',
    badge: '2',
    titleEn: 'Crescent Visibility (Local Odeh 2004)',
    titleAr: 'طريقة رؤية الهلال (معيار عودة محلياً)',
    subEn: 'Month begins after first evening crescent is visible at your location',
    subAr: 'يبدأ الشهر بعد أول مساء تمكن فيه رؤية الهلال من موقع الراصد',
    accent: 'border-amber-500/40',
    refUrl: 'https://astronomycenter.net/pdf/2006_cri.pdf',
    refLabelEn: 'Odeh (2004)',
    refLabelAr: 'معيار عودة',
  },
  UnifiedHijriEastern: {
    method: 'UnifiedHijriEastern',
    badge: '3A',
    titleEn: 'Universal Hejric Calendar — Eastern Zone (UHC)',
    titleAr: 'التقويم الهجري العالمي — المنطقة الشرقية (UHC)',
    subEn: 'IAC UHC v2.5: Mecca/Cairo + Old World western coastline (Odeh V ≥ −0.96)',
    subAr: 'معيار مركز الفلك الدولي UHC v2.5: مكة/القاهرة + الساحل الغربي للعالم القديم',
    accent: 'border-emerald-500/40',
    refUrl: 'https://astronomycenter.net/uhc.html',
    refLabelEn: 'IAC UHC',
    refLabelAr: 'صفحة UHC',
  },
  UnifiedHijriWestern: {
    method: 'UnifiedHijriWestern',
    badge: '3B',
    titleEn: 'Universal Hejric Calendar — Western Zone (UHC)',
    titleAr: 'التقويم الهجري العالمي — المنطقة الغربية (UHC)',
    subEn: 'IAC UHC v2.5: Manta/San Francisco + Americas Pacific coastline (Odeh V ≥ −0.96)',
    subAr: 'معيار مركز الفلك الدولي UHC v2.5: مانتا/سان فرانسيسكو + الساحل الغربي للأمريكتين',
    accent: 'border-teal-500/40',
    refUrl: 'https://astronomycenter.net/uhc_v25.html',
    refLabelEn: 'UHC v2.5',
    refLabelAr: 'حاسبة UHC',
  },
  UmmAlQura: {
    method: 'UmmAlQura',
    badge: '4',
    titleEn: 'Official Umm al-Qura (Makkah)',
    titleAr: 'تقويم أم القرى الرسمي (مكة المكرمة)',
    subEn: 'Conjunction before Makkah sunset & Moonset after Makkah sunset',
    subAr: 'حدوث الاقتران قبل غروب الشمس في مكة وغروب القمر بعد الشمس',
    accent: 'border-sky-500/40',
  },
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function localTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function parseStrictIsoDate(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function HijriConverterView({
  locale,
  observer,
  hijriPrefs,
  onChangeHijriPrefs,
}: HijriConverterViewProps) {
  const isEn = locale === 'en';
  const now = new Date();

  const [mode, setMode] = useState<'g2h' | 'h2g'>('g2h');
  const [gregStr, setGregStr] = useState(() => localTodayIso());
  const [hijriYear, setHijriYear] = useState(1448);
  const [hijriMonth, setHijriMonth] = useState(10); // Shawwal
  const [hijriDay, setHijriDay] = useState(1);

  const [results, setResults] = useState<HijriMethodResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dual Monthly Calendar Grid state
  const calMethod = hijriPrefs.calendarMethod;
  const [calYear, setCalYear] = useState(() => now.getFullYear());
  const [calMonth, setCalMonth] = useState(() => now.getMonth() + 1);
  const [grid, setGrid] = useState<DualMonthGrid | null>(null);
  const [gridLoading, setGridLoading] = useState(false);

  const convReqSeqRef = useRef(0);
  const gridReqSeqRef = useRef(0);

  const runConversion = useCallback(async () => {
    const seq = ++convReqSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      if (mode === 'g2h') {
        const parsed = parseStrictIsoDate(gregStr);
        if (!parsed) {
          if (seq === convReqSeqRef.current) {
            setError(isEn ? 'Enter a valid YYYY-MM-DD Gregorian date.' : 'أدخل تاريخاً ميلادياً صحيحاً بصيغة YYYY-MM-DD.');
          }
          return;
        }
        const cmp = await convertGregorianToHijriAll({
          year: parsed.year,
          month: parsed.month,
          day: parsed.day,
          observer,
        });
        if (seq === convReqSeqRef.current) {
          setResults(cmp.results);
        }
      } else {
        const res = await convertHijriToGregorianAll({
          hijriYear,
          hijriMonth,
          hijriDay,
          observer,
        });
        if (seq === convReqSeqRef.current) {
          setResults(res);
        }
      }
    } catch (e) {
      if (seq === convReqSeqRef.current) {
        setError(String(e));
      }
    } finally {
      if (seq === convReqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [mode, gregStr, hijriYear, hijriMonth, hijriDay, observer, isEn]);

  useEffect(() => {
    void runConversion();
  }, [runConversion]);

  useEffect(() => {
    const seq = ++gridReqSeqRef.current;
    setGridLoading(true);
    fetchDualMonthGrid({
      year: calYear,
      month: calMonth,
      method: calMethod,
      observer,
    })
      .then((g) => {
        if (seq === gridReqSeqRef.current) setGrid(g);
      })
      .catch(() => {
        if (seq === gridReqSeqRef.current) setGrid(null);
      })
      .finally(() => {
        if (seq === gridReqSeqRef.current) setGridLoading(false);
      });
  }, [calYear, calMonth, calMethod, observer]);

  // Primary Hijri heading from Umm al-Qura result (or first result)
  const primary = results.find((r) => r.method === 'UmmAlQura') ?? results[0] ?? null;

  const stepCalMonth = (delta: number) => {
    let m = calMonth + delta;
    let y = calYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setCalYear(y);
    setCalMonth(m);
  };

  const leadingBlanks = grid?.days[0]?.weekdayIndex ?? 0;

  return (
    <div className="space-y-6">
      {/* Header with prominent Hijri Month Name */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
              {isEn ? 'Hijri / Gregorian Calendar & Converter' : 'التقويم الهجري والميلادي والتحويل'}
            </h2>
            {primary && (
              <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-xs font-semibold text-amber-300">
                {primary.hijri.day}{' '}
                {isEn ? primary.hijri.monthNameEn : primary.hijri.monthNameAr}{' '}
                <Num>{primary.hijri.year}</Num> {isEn ? 'AH' : 'هـ'}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400 mt-1 flex flex-wrap items-center gap-2">
            <span>
              {isEn
                ? 'Compare all 4 Hijri calendar systems powered by zij-core astronomical ephemerides'
                : 'مقارنة شاملة بين أنظمة التقويم الهجري الأربعة بحسابات الأزياج الفلكية الدقيقة'}
            </span>
            <ExplainTerm id="umm_al_qura_criterion" locale={locale}>
              {isEn ? 'Umm al-Qura' : 'أم القرى'}
            </ExplainTerm>
            <ExplainTerm id="odeh_criterion" locale={locale}>
              {isEn ? 'Odeh / UHC' : 'عودة / UHC'}
            </ExplainTerm>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void openExternalUrl('https://astronomycenter.net/uhc.html')}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-200 cursor-pointer"
        >
          <span>{isEn ? 'IAC Universal Hijri Calendar (UHC)' : 'التقويم الهجري العالمي (IAC)'}</span>
          <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
        </button>
      </div>

      {/* Conversion Controls Bar */}
      <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/80 flex flex-wrap items-end justify-between gap-4">
        {/* Direction Switch */}
        <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode('g2h')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium cursor-pointer transition-colors ${
              mode === 'g2h'
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{isEn ? 'Gregorian → Hijri' : 'ميلادي ← هجري'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('h2g')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium cursor-pointer transition-colors ${
              mode === 'h2g'
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{isEn ? 'Hijri → Gregorian' : 'هجري ← ميلادي'}</span>
          </button>
        </div>

        {/* Date Inputs */}
        {mode === 'g2h' ? (
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">
              {isEn ? 'Gregorian Date:' : 'التاريخ الميلادي:'}
            </label>
            <input
              type="date"
              dir="ltr"
              value={gregStr}
              onChange={(e) => {
                setGregStr(e.target.value);
                const [y, m] = e.target.value.split('-').map(Number);
                if (y && m) {
                  setCalYear(y);
                  setCalMonth(m);
                }
              }}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-sm text-slate-100 tabular-nums"
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400 block">{isEn ? 'Day' : 'اليوم'}</span>
              <input
                type="number"
                dir="ltr"
                min={1}
                max={30}
                value={hijriDay}
                onChange={(e) => setHijriDay(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                className="w-16 px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">{isEn ? 'Hijri Month' : 'الشهر الهجري'}</span>
              <select
                value={hijriMonth}
                onChange={(e) => setHijriMonth(Number(e.target.value))}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100"
              >
                {HIJRI_MONTHS_EN.map((en, i) => (
                  <option key={en} value={i + 1}>
                    {i + 1} — {isEn ? en : HIJRI_MONTHS_AR[i]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">{isEn ? 'Hijri Year (AH)' : 'السنة الهجرية'}</span>
              <input
                type="number"
                dir="ltr"
                min={1300}
                max={1600}
                value={hijriYear}
                onChange={(e) => setHijriYear(Number(e.target.value) || 1448)}
                className="w-24 px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-100 tabular-nums"
              />
            </label>
          </div>
        )}

        <button
          type="button"
          onClick={() => void runConversion()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 text-xs font-medium cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isEn ? 'Convert' : 'تحويل'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Side-by-Side Comparison Cards for All 4 Systems (UHC split into Eastern & Western Zones) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {results.map((r) => {
          const meta = METHOD_META[r.method];
          const gregIso = `${r.gregorian.year}-${pad2(r.gregorian.month)}-${pad2(r.gregorian.day)}`;
          return (
            <div
              key={r.method}
              className={`p-4 rounded-2xl bg-slate-900/70 border ${meta.accent} space-y-3 flex flex-col justify-between`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-mono font-bold text-amber-300">
                      {meta.badge}
                    </span>
                    <h3 className="text-xs font-semibold text-slate-100">
                      {isEn ? meta.titleEn : meta.titleAr}
                    </h3>
                  </div>
                  {meta.refUrl && (
                    <button
                      type="button"
                      onClick={() => void openExternalUrl(meta.refUrl!)}
                      className="inline-flex items-center gap-1 text-[10px] text-amber-300/90 hover:text-amber-200 shrink-0 cursor-pointer"
                    >
                      <span>{isEn ? meta.refLabelEn : meta.refLabelAr}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-slate-400">
                  {isEn ? meta.subEn : meta.subAr}
                </p>

                {/* Primary Converted Date */}
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/90 space-y-1">
                  <div className="text-base font-semibold text-amber-200">
                    {isEn ? r.hijri.weekdayEn : r.hijri.weekdayAr},{' '}
                    <Num>{r.hijri.day}</Num>{' '}
                    {isEn ? r.hijri.monthNameEn : r.hijri.monthNameAr}{' '}
                    <Num>{r.hijri.year}</Num> {isEn ? 'AH' : 'هـ'}
                  </div>
                  <div className="text-xs text-slate-300 flex items-center justify-between">
                    <Num className="font-mono">{gregIso}</Num>
                    <span className="text-[11px] text-slate-400">
                      {isEn ? `${r.hijri.monthLength} days` : `${r.hijri.monthLength} يوماً`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px] pt-1 border-t border-slate-800/70">
                <div className="flex items-center justify-between text-slate-400">
                  <span>{isEn ? '1st of Month (Gregorian):' : 'بداية الشهر (ميلادي):'}</span>
                  <Num className="font-mono text-slate-200">{r.monthStartGregorian}</Num>
                </div>
                {r.conjunctionUtc && (
                  <div className="flex items-center justify-between text-slate-400">
                    <span>{isEn ? 'New Moon Conjunction:' : 'لحظة الاقتران المركزي:'}</span>
                    <Num className="font-mono text-sky-300">{r.conjunctionUtc}</Num>
                  </div>
                )}
                <p className="text-[10px] leading-relaxed text-slate-400 pt-1">
                  {isEn ? r.noteEn : r.noteAr}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Dual Gregorian + Hijri Monthly Calendar Grid */}
      <div className="rounded-2xl bg-slate-900/70 border border-slate-800/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-4 h-4 text-amber-400" />
            <div>
              <div className="text-sm font-semibold text-slate-100">
                {isEn ? GREG_MONTHS_EN[calMonth - 1] : GREG_MONTHS_AR[calMonth - 1]}{' '}
                <Num>{calYear}</Num>
                {grid && (
                  <span className="text-amber-300 font-medium">
                    {' '}· {isEn ? `${grid.hijriHeaderEn} AH` : `${grid.hijriHeaderAr} هـ`}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400">
                {isEn
                  ? 'Click any date to inspect all 4 conversion methods above'
                  : 'انقر على أي يوم لمقارنة طرق التحويل الأربعة أعلاه'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={calMethod}
              onChange={(e) => onChangeHijriPrefs({ calendarMethod: e.target.value as HijriCalendarMethod })}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700/80 text-slate-200"
            >
              <option value="UmmAlQura">{isEn ? '4. Official Umm al-Qura' : '4. أم القرى الرسمي'}</option>
              <option value="UnifiedHijriEastern">{isEn ? '3A. UHC Eastern Zone' : '3A. التقويم العالمي (شرق)'}</option>
              <option value="UnifiedHijriWestern">{isEn ? '3B. UHC Western Zone' : '3B. التقويم العالمي (غرب)'}</option>
              <option value="CrescentVisibility">{isEn ? '2. Local Crescent Visibility' : '2. رؤية الهلال محلياً'}</option>
              <option value="TabularApproximate">{isEn ? '1. Approximate Tabular' : '1. التقريبي الجدولي'}</option>
            </select>

            <button
              type="button"
              onClick={() => stepCalMonth(-1)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
            >
              {isEn ? 'Prev' : 'السابق'}
            </button>
            <button
              type="button"
              onClick={() => stepCalMonth(1)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
            >
              {isEn ? 'Next' : 'التالي'}
            </button>
          </div>
        </div>

        <div className="p-4">
          <div className="grid grid-cols-7 gap-2 mb-2 text-center text-xs font-semibold text-slate-400">
            {(isEn ? WD_SHORT_EN : WD_SHORT_AR).map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>

          <div className={`grid grid-cols-7 gap-2 ${gridLoading ? 'opacity-60' : ''}`}>
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`b-${i}`} />
            ))}
            {(grid?.days ?? []).map((d) => {
              const iso = `${d.gregorianYear}-${pad2(d.gregorianMonth)}-${pad2(d.gregorianDay)}`;
              const isSelected = mode === 'g2h' && iso === gregStr;
              const isFirst = d.hijriDay === 1;
              const is29 = d.hijriDay === 29;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setMode('g2h');
                    setGregStr(iso);
                  }}
                  className={`p-2.5 rounded-xl border text-start transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500/20 border-amber-400 shadow-sm shadow-amber-500/15'
                      : isFirst
                        ? 'bg-emerald-500/10 border-emerald-500/35 hover:bg-emerald-500/20'
                        : is29
                          ? 'bg-sky-500/10 border-sky-500/30 hover:bg-sky-500/20'
                          : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-sm font-semibold text-slate-100 tabular-nums">
                      {d.gregorianDay}
                    </span>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isFirst ? 'text-emerald-300' : is29 ? 'text-sky-300' : 'text-amber-300'
                      }`}
                    >
                      {d.hijriDay}
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] truncate text-slate-400 flex items-center gap-1">
                    {is29 && <Moon className="w-2.5 h-2.5 text-sky-300 shrink-0" />}
                    <span>{isEn ? d.hijriMonthNameEn : d.hijriMonthNameAr}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
