import { useState } from 'react';
import { Telescope } from 'lucide-react';
import type { Locale } from '../types/zij';
import { STRINGS } from '../i18n/strings';

interface EclipseTelescopeViewProps {
  locale: Locale;
}

export function EclipseTelescopeView({ locale }: EclipseTelescopeViewProps) {
  const t = STRINGS[locale];
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [epoch, setEpoch] = useState<'JNow' | 'J2000'>('JNow');
  const [refraction, setRefraction] = useState<'Refracted' | 'Airless'>('Refracted');

  const scaleX = flipH ? -1 : 1;
  const scaleY = flipV ? -1 : 1;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
          {locale === 'en' ? 'Eclipses & Telescope Crescent Pointing' : 'الكسوف وتوجيه التلسكوب نحو الهلال'}
        </h2>
        <p className="text-sm text-slate-400 mt-0.5">{t.milestonePending}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Telescope Eyepiece Crescent Orientation Preview */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Telescope className="w-4 h-4 text-amber-400" />
              <span>Crescent Limb Eyepiece Preview</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={epoch}
                onChange={(e) => setEpoch(e.target.value as 'JNow' | 'J2000')}
                className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
              >
                <option value="JNow">JNow</option>
                <option value="J2000">J2000.0</option>
              </select>
              <select
                value={refraction}
                onChange={(e) => setRefraction(e.target.value as 'Refracted' | 'Airless')}
                className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
              >
                <option value="Refracted">Refracted</option>
                <option value="Airless">Airless</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-center py-4">
            <svg viewBox="0 0 180 180" className="w-44 h-44">
              <circle cx="90" cy="90" r="82" fill="#020617" stroke="rgba(148,163,184,0.25)" strokeWidth="1.5" />
              <line x1="90" y1="12" x2="90" y2="168" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
              <line x1="12" y1="90" x2="168" y2="90" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
              <g transform={`translate(90 90) scale(${scaleX} ${scaleY}) translate(-90 -90)`}>
                <path
                  d="M 90 36 A 54 54 0 1 1 90 144 A 46 54 0 1 0 90 36 Z"
                  fill="#fbbf24"
                  opacity="0.92"
                />
              </g>
            </svg>
          </div>

          <div className="flex items-center justify-center gap-4 text-xs text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={flipH}
                onChange={(e) => setFlipH(e.target.checked)}
                className="accent-amber-400"
              />
              Horizontal Flip (Mirror)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={flipV}
                onChange={(e) => setFlipV(e.target.checked)}
                className="accent-amber-400"
              />
              Vertical Flip (Inverting)
            </label>
          </div>
        </div>

        {/* Eclipse Circumstances Shell */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4">
          <h3 className="text-sm font-semibold text-slate-100">
            Solar & Lunar Eclipse Besselian Circumstances
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Computes global central lines and local contact times (C1–C4 for Solar; P1, U1, U2, Max,
            U3, U4, P4 for Lunar) directly from the active `EphemerisProvider` (JPL DE440s SPK or
            analytic fallback).
          </p>
          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            {['C1 / P1 Contact', 'C2 / U1 Contact', 'Greatest Eclipse', 'C4 / P4 Contact'].map(
              (lbl) => (
                <div
                  key={lbl}
                  className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70"
                >
                  <div className="text-slate-500">{lbl}</div>
                  <div className="mt-1 text-slate-200">--:--:-- UTC</div>
                </div>
              ),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
