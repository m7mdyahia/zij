import { Compass } from 'lucide-react';
import type { Locale, ObserverConfig } from '../types/zij';
import { STRINGS } from '../i18n/strings';

interface QiblahViewProps {
  locale: Locale;
  observer: ObserverConfig;
}

export function QiblahView({ locale, observer }: QiblahViewProps) {
  const t = STRINGS[locale];
  // Quick visual preview bearing (exact WGS84 + Sun/shadow Qiblah time will be driven by zij-core::qiblah)
  const previewBearing = 136.2;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
          {locale === 'en' ? 'Qiblah Direction & Solar Alignment' : 'اتجاه القبلة ووقت تعامد الشمس'}
        </h2>
        <p className="text-sm text-slate-400 mt-0.5">{t.milestonePending}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Interactive SVG Celestial Compass */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 flex flex-col items-center justify-center">
          <svg viewBox="0 0 240 240" className="w-60 h-60">
            <circle cx="120" cy="120" r="106" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="1.5" />
            <circle cx="120" cy="120" r="84" fill="none" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 5" />
            <text x="120" y="26" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="600">N</text>
            <text x="218" y="124" textAnchor="middle" fill="#94a3b8" fontSize="11">E</text>
            <text x="120" y="224" textAnchor="middle" fill="#94a3b8" fontSize="11">S</text>
            <text x="22" y="124" textAnchor="middle" fill="#94a3b8" fontSize="11">W</text>
            <g transform={`rotate(${previewBearing} 120 120)`}>
              <line x1="120" y1="120" x2="120" y2="38" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
              <polygon points="120,28 113,44 127,44" fill="#fbbf24" />
            </g>
            <circle cx="120" cy="120" r="5" fill="#fbbf24" />
          </svg>
          <div className="mt-2 text-xs text-slate-400">
            Preview Compass · {observer.name}
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Compass className="w-4 h-4 text-amber-400" />
              <span>Great-Circle / WGS84 Bearing to Ka&apos;bah</span>
            </div>
            <div className="mt-2 text-3xl font-semibold font-mono text-amber-300 tabular-nums">
              {previewBearing.toFixed(1)}°
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Clockwise from True North (SE)
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-2">
            <div className="text-xs font-medium text-slate-300">Qiblah Alignment Times</div>
            <div className="flex justify-between text-sm text-slate-400 font-mono">
              <span>Sun at Qiblah Azimuth:</span>
              <span className="text-slate-200">--:--:--</span>
            </div>
            <div className="flex justify-between text-sm text-slate-400 font-mono">
              <span>Shadow toward Qiblah:</span>
              <span className="text-slate-200">--:--:--</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
