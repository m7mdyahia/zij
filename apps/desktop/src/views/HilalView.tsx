import { useState } from 'react';
import { Globe, Moon } from 'lucide-react';
import type { Locale } from '../types/zij';
import { STRINGS } from '../i18n/strings';

interface HilalViewProps {
  locale: Locale;
}

const CRITERIA = ['Odeh (2004)', 'Yallop (1997)', 'SAAO', 'MABIMS', 'Umm al-Qura'];

export function HilalView({ locale }: HilalViewProps) {
  const t = STRINGS[locale];
  const [criterion, setCriterion] = useState(CRITERIA[0]);
  const [waxing, setWaxing] = useState(true);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            {locale === 'en' ? 'Crescent (Hilal) Visibility & World Map' : 'رؤية الهلال وخريطة العالم'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Topocentric ARCV, DAZ, ARCL, Crescent Width (W), and parallelized global visibility grid
          </p>
        </div>

        <div className="flex items-center gap-2">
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
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* World Map Viewport Shell */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-800/70 flex items-center justify-between text-xs text-slate-400">
          <span className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-amber-400" />
            <span>Equirectangular Grid (−180°..+180°, −60°..+60°) · {criterion}</span>
          </span>
          <span>{t.milestonePending}</span>
        </div>

        <div className="h-80 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,_rgba(30,41,59,0.55)_0%,_rgba(2,6,23,0.95)_75%)] relative">
          <Moon className="w-10 h-10 text-amber-400/50 mb-3" />
          <p className="text-sm text-slate-300 font-medium">
            Interactive Crescent Visibility Canvas Ready
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Will render real-time rayon-computed visibility zones from `zij-core::hilal::world_map`
          </p>

          {/* Legend */}
          <div className="absolute bottom-4 inset-x-4 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Easily Naked Eye
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-400" /> Optical Aid / Possible Naked Eye
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Optical Aid Only
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Impossible (Sets before Sun)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
