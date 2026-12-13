import { useState } from 'react';
import { Clock, SlidersHorizontal } from 'lucide-react';
import type { Locale, ObserverConfig } from '../types/zij';
import { STRINGS } from '../i18n/strings';

interface SalatViewProps {
  locale: Locale;
  observer: ObserverConfig;
}

const PRAYERS = [
  { key: 'fajr', en: 'Fajr', ar: 'الفجر', angle: '18.0°' },
  { key: 'shurooq', en: 'Shurooq', ar: 'الشروق', angle: 'Horizon + Dip' },
  { key: 'dhuhr', en: 'Dhuhr', ar: 'الظهر', angle: 'Solar Transit' },
  { key: 'asr', en: 'Asr', ar: 'العصر', angle: '1× / 2× Shadow' },
  { key: 'maghrib', en: 'Maghrib', ar: 'المغرب', angle: 'Horizon + Dip' },
  { key: 'isha', en: 'Isha', ar: 'العشاء', angle: '18.0°' },
];

export function SalatView({ locale, observer }: SalatViewProps) {
  const t = STRINGS[locale];
  const [preset, setPreset] = useState('MWL');
  const [asrMethod, setAsrMethod] = useState<'shafii' | 'hanafi'>('shafii');
  const [highLat, setHighLat] = useState('NearestLatitudeMWL2009');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            {locale === 'en' ? 'Islamic Prayer Times (Salat)' : 'مواقيت الصلاة'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            {observer.name} · City Shift: <span className="text-amber-300">{observer.cityShiftMode}</span> (
            {observer.cityDiameterKm} km)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100"
          >
            <option value="MWL">Muslim World League (18° / 17°)</option>
            <option value="Egyptian">Egyptian General Authority (19.5° / 17.5°)</option>
            <option value="UmmAlQura">Umm al-Qura (18.5° / +90m)</option>
            <option value="ISNA">ISNA (15° / 15°)</option>
            <option value="Karachi">Karachi (18° / 18°)</option>
            <option value="Diyanet">Diyanet (18° / 17°)</option>
            <option value="Tehran">Tehran (17.7° / 14°)</option>
            <option value="Custom">Accurate Times Default (18° / 18°)</option>
          </select>

          <select
            value={asrMethod}
            onChange={(e) => setAsrMethod(e.target.value as 'shafii' | 'hanafi')}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100"
          >
            <option value="shafii">Asr: Standard (Shafi&apos;i 1×)</option>
            <option value="hanafi">Asr: Hanafi (2×)</option>
          </select>

          <select
            value={highLat}
            onChange={(e) => setHighLat(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-slate-100"
          >
            <option value="NearestLatitudeMWL2009">High-Lat: Nearest Lat (MWL 2009)</option>
            <option value="MiddleOfNight">High-Lat: Middle of Night</option>
            <option value="OneSeventh">High-Lat: One-Seventh of Night</option>
            <option value="AngleBased">High-Lat: Angle-Based</option>
          </select>
        </div>
      </div>

      <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-center gap-2.5">
        <SlidersHorizontal className="w-4 h-4 text-amber-400 shrink-0" />
        <span>{t.milestonePending}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {PRAYERS.map((p) => (
          <div
            key={p.key}
            className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 hover:border-amber-500/35 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-300">
                {locale === 'en' ? p.en : p.ar}
              </span>
              <Clock className="w-4 h-4 text-slate-500" />
            </div>
            <div className="mt-3 text-3xl font-semibold font-mono tabular-nums text-slate-100">
              --:--:--
            </div>
            <div className="mt-2 text-[11px] text-slate-500">{p.angle}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
