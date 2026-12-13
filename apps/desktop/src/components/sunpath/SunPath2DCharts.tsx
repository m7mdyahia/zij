import { useState } from 'react';
import type { AnnualSunMesh, Locale, SkyPoint } from '../../types/zij';
import { ExplainTerm } from '../ExplainTerm';
import { Num } from '../Num';

interface SunPath2DChartsProps {
  locale: Locale;
  dayCurve: SkyPoint[];
  annualMesh: AnnualSunMesh | null;
  liveSun: SkyPoint;
  liveMoon: SkyPoint | null;
  showMoon: boolean;
  qiblahBearingDeg: number;
  dayOfYear: number;
  daylightHours: number;
  declinationNoonDeg: number;
  eotNoonMinutes: number;
}

type ChartTab = 'stereographic' | 'daylength' | 'analemma';

function stereoProject(altDeg: number, azDeg: number, cx: number, cy: number, radius: number): [number, number] {
  const clampedAlt = Math.max(altDeg, 0);
  const r = radius * Math.tan(((90 - clampedAlt) * Math.PI) / 360);
  const a = (azDeg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

function polylineFromSky(points: SkyPoint[], cx: number, cy: number, radius: number): string {
  return points
    .filter((p) => p.altDeg >= 0)
    .map((p) => {
      const [x, y] = stereoProject(p.altDeg, p.azDeg, cx, cy, radius);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function SunPath2DCharts(props: SunPath2DChartsProps) {
  const {
    locale,
    dayCurve,
    annualMesh,
    liveSun,
    liveMoon,
    showMoon,
    qiblahBearingDeg,
    dayOfYear,
    daylightHours,
    declinationNoonDeg,
    eotNoonMinutes,
  } = props;

  const [tab, setTab] = useState<ChartTab>('stereographic');
  const isAr = locale === 'ar';

  const cx = 120;
  const cy = 120;
  const R = 98;
  const [sunX, sunY] = stereoProject(liveSun.altDeg, liveSun.azDeg, cx, cy, R);
  const [qX, qY] = stereoProject(0, qiblahBearingDeg, cx, cy, R);
  const moonXY = liveMoon && liveMoon.altDeg >= 0 ? stereoProject(liveMoon.altDeg, liveMoon.azDeg, cx, cy, R) : null;

  return (
    <div className="rounded-2xl bg-slate-900/75 border border-slate-800/80 p-4 flex flex-col gap-3">
      {/* Tab Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 bg-slate-950/70 p-1 rounded-xl border border-slate-800/80">
          {(
            [
              ['stereographic', isAr ? 'إسقاط مجسم' : 'Stereographic'],
              ['daylength', isAr ? 'طول النهار' : 'Day Length'],
              ['analemma', isAr ? 'الأناليما' : 'Analemma'],
            ] as [ChartTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-[11px] text-slate-400">
          {tab === 'stereographic' && (
            <ExplainTerm id="stereographic_projection" locale={locale}>
              {isAr ? 'الإسقاط المجسم' : 'Stereographic Projection'}
            </ExplainTerm>
          )}
          {tab === 'daylength' && (
            <ExplainTerm id="solstice" locale={locale}>
              {isAr ? 'الانقلاب والاعتدال' : 'Solstices & Day Length'}
            </ExplainTerm>
          )}
          {tab === 'analemma' && (
            <ExplainTerm id="equation_of_time" locale={locale}>
              {isAr ? 'معادلة الزمن' : 'Equation of Time'}
            </ExplainTerm>
          )}
        </div>
      </div>

      {/* 1. Stereographic 2D Dome Projection */}
      {tab === 'stereographic' && (
        <div className="flex items-center justify-center">
          <svg viewBox="0 0 240 240" className="w-56 h-56">
            <circle cx={cx} cy={cy} r={R} fill="#070d1d" stroke="#334155" strokeWidth="1.2" />
            {[30, 60].map((alt) => {
              const r = R * Math.tan(((90 - alt) * Math.PI) / 360);
              return (
                <circle
                  key={alt}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke="#1e293b"
                  strokeDasharray="3 3"
                />
              );
            })}
            <line x1={cx} y1={cy - R} x2={cx} y2={cy + R} stroke="#1e293b" strokeWidth="1" />
            <line x1={cx - R} y1={cy} x2={cx + R} y2={cy} stroke="#1e293b" strokeWidth="1" />

            {/* Qiblah ray */}
            <line x1={cx} y1={cy} x2={qX} y2={qY} stroke="#10b981" strokeWidth="1.5" strokeDasharray="4 2" />

            {/* Annual solstice/equinox arcs */}
            {annualMesh && (
              <>
                <polyline
                  points={polylineFromSky(annualMesh.summerSolstice, cx, cy, R)}
                  fill="none"
                  stroke="#f59e0b"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
                <polyline
                  points={polylineFromSky(annualMesh.equinox, cx, cy, R)}
                  fill="none"
                  stroke="#94a3b8"
                  strokeOpacity="0.4"
                  strokeWidth="1"
                />
                <polyline
                  points={polylineFromSky(annualMesh.winterSolstice, cx, cy, R)}
                  fill="none"
                  stroke="#38bdf8"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
              </>
            )}

            {/* Today's arc */}
            <polyline
              points={polylineFromSky(dayCurve, cx, cy, R)}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.2"
            />

            {/* Live Sun dot */}
            {liveSun.altDeg >= 0 && (
              <g>
                <circle cx={sunX} cy={sunY} r="7" fill="#f59e0b" fillOpacity="0.25" />
                <circle cx={sunX} cy={sunY} r="4" fill="#fef08a" stroke="#f59e0b" strokeWidth="1.2" />
              </g>
            )}

            {/* Live Moon dot */}
            {showMoon && moonXY && (
              <circle cx={moonXY[0]} cy={moonXY[1]} r="3.5" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.2" />
            )}

            {/* Cardinal labels */}
            <text x={cx} y={14} textAnchor="middle" fill="#f59e0b" fontSize="10" fontWeight="600">N</text>
            <text x={228} y={cy + 3} textAnchor="middle" fill="#94a3b8" fontSize="10">E</text>
            <text x={cx} y={234} textAnchor="middle" fill="#94a3b8" fontSize="10">S</text>
            <text x={12} y={cy + 3} textAnchor="middle" fill="#94a3b8" fontSize="10">W</text>
          </svg>
        </div>
      )}

      {/* 2. 365-Day Daylight Duration Curve */}
      {tab === 'daylength' && (
        <div className="space-y-2">
          <svg viewBox="0 0 260 150" className="w-full h-40">
            <rect x="28" y="10" width="222" height="115" fill="#070d1d" stroke="#1e293b" rx="6" />
            {[6, 12, 18].map((hr) => {
              const y = 125 - (hr / 24) * 115;
              return (
                <g key={hr}>
                  <line x1="28" y1={y} x2="250" y2={y} stroke="#1e293b" strokeDasharray="3 3" />
                  <text x="24" y={y + 3} textAnchor="end" fill="#64748b" fontSize="8">
                    {hr}h
                  </text>
                </g>
              );
            })}
            {annualMesh && (
              <polyline
                points={annualMesh.annualMetrics
                  .map((m) => {
                    const x = 28 + ((m.dayOfYear - 1) / 364) * 222;
                    const y = 125 - (m.daylightHours / 24) * 115;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="2"
              />
            )}
            {/* Current day vertical marker */}
            {(() => {
              const x = 28 + ((dayOfYear - 1) / 364) * 222;
              const y = 125 - (daylightHours / 24) * 115;
              return (
                <g>
                  <line x1={x} y1="10" x2={x} y2="125" stroke="#38bdf8" strokeDasharray="2 2" />
                  <circle cx={x} cy={y} r="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.2" />
                </g>
              );
            })()}
            <text x="28" y="140" fill="#64748b" fontSize="8">Jan</text>
            <text x="139" y="140" textAnchor="middle" fill="#64748b" fontSize="8">Jun</text>
            <text x="250" y="140" textAnchor="end" fill="#64748b" fontSize="8">Dec</text>
          </svg>
          <div className="flex justify-between text-xs text-slate-400 px-1">
            <span>{isAr ? 'طول النهار اليوم' : 'Today Daylight'}</span>
            <Num className="text-amber-300 font-semibold">{daylightHours.toFixed(2)} h</Num>
          </div>
        </div>
      )}

      {/* 3. Solar Analemma (Equation of Time vs. Declination) */}
      {tab === 'analemma' && (
        <div className="space-y-2">
          <svg viewBox="0 0 260 155" className="w-full h-40">
            <rect x="30" y="10" width="220" height="120" fill="#070d1d" stroke="#1e293b" rx="6" />
            {/* Zero axes */}
            <line x1="140" y1="10" x2="140" y2="130" stroke="#1e293b" strokeDasharray="3 3" />
            <line x1="30" y1="70" x2="250" y2="70" stroke="#1e293b" strokeDasharray="3 3" />
            {annualMesh && (
              <polygon
                points={annualMesh.annualMetrics
                  .map((m) => {
                    const x = 140 + (m.eotMinutes / 18) * 95;
                    const y = 70 - (m.declinationDeg / 26) * 52;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.8"
              />
            )}
            {/* Current day marker */}
            <circle
              cx={140 + (eotNoonMinutes / 18) * 95}
              cy={70 - (declinationNoonDeg / 26) * 52}
              r="4.5"
              fill="#fef08a"
              stroke="#f59e0b"
              strokeWidth="1.4"
            />
            <text x="26" y="20" textAnchor="end" fill="#64748b" fontSize="8">+23°</text>
            <text x="26" y="73" textAnchor="end" fill="#64748b" fontSize="8">0°</text>
            <text x="26" y="125" textAnchor="end" fill="#64748b" fontSize="8">-23°</text>
            <text x="45" y="145" fill="#64748b" fontSize="8">-16m</text>
            <text x="140" y="145" textAnchor="middle" fill="#64748b" fontSize="8">EoT (min)</text>
            <text x="242" y="145" textAnchor="end" fill="#64748b" fontSize="8">+16m</text>
          </svg>
          <div className="flex justify-between text-xs text-slate-400 px-1">
            <span>
              δ: <Num className="text-slate-200">{declinationNoonDeg.toFixed(2)}°</Num>
            </span>
            <span>
              EoT: <Num className="text-amber-300">{eotNoonMinutes >= 0 ? '+' : ''}{eotNoonMinutes.toFixed(2)} m</Num>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
