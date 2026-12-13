import { useEffect, useRef, useState } from 'react';
import { Clock, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { fetchPrayerTimes } from '../services/zijBridge';
import {
  buildSalatConventionPatch,
  getEffectiveSalatAngles,
} from '../services/preferences';
import type { GlossaryId } from '../data/glossary';
import type {
  ExplainableResult,
  HighLatMethodId,
  Locale,
  ObserverConfig,
  PrayerTimesResponse,
  SalatConventionId,
  SalatPreferences,
} from '../types/zij';
import { Num } from '../components/Num';
import { ExplainTerm } from '../components/ExplainTerm';
import { TraceDrawer } from '../components/TraceDrawer';
import { SalatSunShadow3D, type SalatPrayerKey } from '../components/salat/SalatSunShadow3D';

interface SalatViewProps {
  locale: Locale;
  observer: ObserverConfig;
  onChangeObserver: (next: ObserverConfig) => void;
  salatPrefs: SalatPreferences;
  onChangeSalatPrefs: (patch: Partial<SalatPreferences>) => void;
}

const PRAYERS: {
  key: SalatPrayerKey;
  glossaryId: GlossaryId;
  en: string;
  ar: string;
}[] = [
  { key: 'fajr', glossaryId: 'salat_fajr', en: 'Fajr', ar: 'الفجر' },
  { key: 'shurooq', glossaryId: 'salat_shurooq', en: 'Shurooq', ar: 'الشروق' },
  { key: 'dhuhr', glossaryId: 'salat_dhuhr', en: 'Dhuhr', ar: 'الظهر' },
  { key: 'asr', glossaryId: 'salat_asr', en: 'Asr', ar: 'العصر' },
  { key: 'maghrib', glossaryId: 'salat_maghrib', en: 'Maghrib', ar: 'المغرب' },
  { key: 'isha', glossaryId: 'salat_isha', en: 'Isha', ar: 'العشاء' },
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

function AngleInput({
  label,
  value,
  title,
  onCommit,
}: {
  label: string;
  value: number;
  title?: string;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  const commit = (raw: string) => {
    const n = Number(raw);
    if (Number.isFinite(n)) {
      const clamped = Math.max(1, Math.min(30, Math.round(n * 100) / 100));
      onCommit(clamped);
      setDraft(String(clamped));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <label className="inline-flex items-center gap-1" title={title}>
      <span className="text-slate-400">{label}</span>
      <input
        type="number"
        dir="ltr"
        step={0.1}
        min={1}
        max={30}
        value={focused ? draft : String(value)}
        onFocus={() => {
          setFocused(true);
          setDraft(String(value));
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (raw !== '' && raw !== '-' && !raw.endsWith('.')) {
            const n = Number(raw);
            if (Number.isFinite(n) && n >= 1 && n <= 30) {
              onCommit(Math.round(n * 100) / 100);
            }
          }
        }}
        onBlur={() => {
          setFocused(false);
          commit(draft);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit(draft);
          }
        }}
        className="w-14 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-100 tabular-nums"
      />
    </label>
  );
}

export function SalatView({
  locale,
  observer,
  onChangeObserver,
  salatPrefs,
  onChangeSalatPrefs,
}: SalatViewProps) {
  const [dateStr, setDateStr] = useState(localTodayIso);
  const [selectedPrayer, setSelectedPrayer] = useState<SalatPrayerKey>('asr');
  const [showOffsets, setShowOffsets] = useState(false);
  const {
    convention: preset,
    asrMadhab: asrMethod,
    highLatitude: highLat,
    customFajrAngleDeg,
    customIshaAngleDeg,
    elevationAffectsRiseSet,
    offsets,
  } = salatPrefs;
  const effectiveAngles = getEffectiveSalatAngles(salatPrefs);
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
        customFajrAngleDeg,
        customIshaAngleDeg,
        elevationAffectsRiseSet,
        offsets,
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
  }, [
    dateStr,
    preset,
    asrMethod,
    highLat,
    customFajrAngleDeg,
    customIshaAngleDeg,
    elevationAffectsRiseSet,
    offsets,
    observer,
  ]);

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
            onChange={(e) =>
              onChangeSalatPrefs(
                buildSalatConventionPatch(e.target.value as SalatConventionId, salatPrefs),
              )
            }
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100"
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

          <select
            value={asrMethod}
            onChange={(e) => onChangeSalatPrefs({ asrMadhab: e.target.value as 'Standard' | 'Hanafi' })}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100"
          >
            <option value="Standard">{locale === 'en' ? 'Asr: Standard' : 'العصر: الجمهور'}</option>
            <option value="Hanafi">{locale === 'en' ? 'Asr: Hanafi' : 'العصر: الحنفي'}</option>
          </select>

          <select
            value={highLat}
            onChange={(e) => onChangeSalatPrefs({ highLatitude: e.target.value as HighLatMethodId })}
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
            <option value="None">
              {locale === 'en' ? 'High-Lat: None (Raw Astronomical)' : 'خطوط العرض العليا: بدون تقدير'}
            </option>
          </select>

          <div
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900 border text-xs ${
              preset === 'Custom' ? 'border-amber-500/45' : 'border-slate-700/80'
            }`}
          >
            <AngleInput
              label={locale === 'en' ? 'Fajr°' : 'فجر°'}
              value={effectiveAngles.fajrDeg}
              title={locale === 'en' ? 'Set Fajr depression angle (switches to Custom)' : 'تعيين زاوية الفجر يدوياً'}
              onCommit={(nextFajr) =>
                onChangeSalatPrefs({
                  convention: 'Custom',
                  customFajrAngleDeg: nextFajr,
                  customIshaAngleDeg: effectiveAngles.ishaDeg,
                })
              }
            />
            <AngleInput
              label={locale === 'en' ? 'Isha°' : 'عشاء°'}
              value={effectiveAngles.ishaDeg}
              title={
                effectiveAngles.usesFixedIshaInterval
                  ? locale === 'en'
                    ? 'Umm al-Qura uses +90m/+120m fixed interval; editing switches to Custom angle'
                    : 'أم القرى تستخدم +90/+120 دقيقة؛ التعديل يحول إلى زاوية مخصصة'
                  : locale === 'en'
                    ? 'Set Isha depression angle (switches to Custom)'
                    : 'تعيين زاوية العشاء يدوياً'
              }
              onCommit={(nextIsha) =>
                onChangeSalatPrefs({
                  convention: 'Custom',
                  customFajrAngleDeg: effectiveAngles.fajrDeg,
                  customIshaAngleDeg: nextIsha,
                })
              }
            />
            {effectiveAngles.usesFixedIshaInterval && (
              <span className="text-[10px] text-amber-300/80">+90/120m</span>
            )}
          </div>

          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-xs text-slate-300 cursor-pointer"
            title={
              locale === 'en'
                ? 'Enable atmospheric refraction (Hohenkerk & Sinclair); uncheck for airless geometric calculations'
                : 'تفعيل الانكسار الجوي (هوهنكيرك وسينكلير)؛ أزل التحديد للحساب الهندسي الخالي من الجو'
            }
          >
            <input
              type="checkbox"
              checked={observer.atmosphereEnabled ?? true}
              onChange={(e) =>
                onChangeObserver({ ...observer, atmosphereEnabled: e.target.checked })
              }
              className="accent-amber-400"
            />
            <span>{locale === 'en' ? 'Atmospheric Effect' : 'الأثر الجوي'}</span>
          </label>

          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-xs text-slate-300 cursor-pointer"
            title={
              locale === 'en'
                ? 'Apply observer elevation horizon dip to Shurooq and Maghrib'
                : 'تطبيق انخفاض الأفق الناتج عن الارتفاع على الشروق والمغرب'
            }
          >
            <input
              type="checkbox"
              checked={elevationAffectsRiseSet}
              onChange={(e) => onChangeSalatPrefs({ elevationAffectsRiseSet: e.target.checked })}
              className="accent-amber-400"
            />
            <span>{locale === 'en' ? 'Elevation Dip' : 'أثر الارتفاع'}</span>
          </label>

          {(() => {
            const activeOffsetCount = [
              offsets.fajrMin,
              offsets.shurooqMin,
              offsets.dhuhrMin,
              offsets.asrMin,
              offsets.maghribMin,
              offsets.ishaMin,
            ].filter((v) => v !== 0).length;
            return (
              <button
                type="button"
                onClick={() => setShowOffsets((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                  showOffsets || activeOffsetCount > 0
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                    : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-600'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{locale === 'en' ? 'Offsets (±min)' : 'الاحتياط (±د)'}</span>
                {activeOffsetCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-400/20 text-[10px] font-mono">
                    {activeOffsetCount}
                  </span>
                )}
              </button>
            );
          })()}

          <button
            onClick={() => void load()}
            className="p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {showOffsets && (
        <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800/90 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {(
              [
                ['fajrMin', 'Fajr', 'الفجر'],
                ['shurooqMin', 'Shurooq', 'الشروق'],
                ['dhuhrMin', 'Dhuhr', 'الظهر'],
                ['asrMin', 'Asr', 'العصر'],
                ['maghribMin', 'Maghrib', 'المغرب'],
                ['ishaMin', 'Isha', 'العشاء'],
              ] as const
            ).map(([field, en, ar]) => (
              <label key={field} className="inline-flex items-center gap-1.5">
                <span className="text-slate-400">{locale === 'en' ? en : ar}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={1}
                  min={-60}
                  max={60}
                  value={offsets[field]}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    const clamped = Number.isFinite(n) ? Math.max(-60, Math.min(60, n)) : 0;
                    onChangeSalatPrefs({ offsets: { ...offsets, [field]: clamped } });
                  }}
                  className="w-14 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 tabular-nums"
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeSalatPrefs({
                offsets: {
                  fajrMin: 0,
                  shurooqMin: 0,
                  dhuhrMin: 0,
                  asrMin: 0,
                  maghribMin: 0,
                  ishaMin: 0,
                },
              })
            }
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            {locale === 'en' ? 'Reset 0' : 'تصفير'}
          </button>
        </div>
      )}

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
              const isSelected = selectedPrayer === p.key;
              return (
                <div
                  key={p.key}
                  className={`p-5 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-400/60 shadow-sm shadow-amber-500/15'
                      : 'bg-slate-900/60 border-slate-800/80 hover:border-amber-500/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-200">
                      <ExplainTerm id={p.glossaryId} locale={locale}>
                        {locale === 'en' ? p.en : p.ar}
                      </ExplainTerm>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPrayer(p.key)}
                      title={
                        locale === 'en'
                          ? `Inspect ${p.en} in 3D view below`
                          : `معاينة ${p.ar} في العرض ثلاثي الأبعاد`
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-amber-300 hover:border-slate-700'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      <span>{locale === 'en' ? '3D' : 'ثلاثي'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPrayer(p.key)}
                    className="w-full text-start cursor-pointer mt-3 block"
                  >
                    <div className="text-3xl font-semibold font-mono text-amber-200">
                      <Num>{entry.hhMmSs}</Num>
                    </div>
                    <div className="mt-2 text-xs text-slate-400">
                      {locale === 'en' ? 'Rounded:' : 'مقرّب:'}{' '}
                      <Num className="font-mono text-slate-200">{entry.hhMm}</Num>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          <SalatSunShadow3D
            locale={locale}
            observer={observer}
            salatPrefs={salatPrefs}
            dateStr={dateStr}
            prayerTimes={result.value}
            selectedPrayer={selectedPrayer}
            onSelectPrayer={setSelectedPrayer}
          />

          <TraceDrawer provenance={result.provenance} trace={result.trace} locale={locale} />
        </>
      )}
    </div>
  );
}
