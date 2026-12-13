import { BookOpen, Cpu } from 'lucide-react';
import type { Locale, ModelProvenance, TraceStep } from '../types/zij';
import { STRINGS } from '../i18n/strings';
import { Num } from './Num';
import { ExplainTerm } from './ExplainTerm';
import type { GlossaryId } from '../data/glossary';

const TRACE_KEY_TO_GLOSSARY: Partial<Record<string, GlossaryId>> = {
  jd_utc: 'jd_utc',
  tai_minus_utc: 'tai_minus_utc',
  delta_t: 'delta_t',
  jd_tt: 'jde_tt',
  sun_lon: 'ecliptic_longitude',
  moon_lon: 'ecliptic_longitude',
  elongation: 'elongation',
};

interface TraceDrawerProps {
  provenance: ModelProvenance;
  trace: TraceStep[];
  locale: Locale;
}

export function TraceDrawer({ provenance, trace, locale }: TraceDrawerProps) {
  const t = STRINGS[locale];

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-slate-900/55 backdrop-blur-md overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-800/70 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-slate-100">{t.traceTitle}</h3>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          {trace.length} intermediate steps
        </span>
      </div>

      {/* Model Provenance Bar */}
      <div className="px-5 py-3 bg-slate-950/50 border-b border-slate-800/60 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="flex items-start gap-2">
          <Cpu className="w-3.5 h-3.5 text-indigo-400 mt-0.5 shrink-0" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Ephemeris</div>
            <div className="text-slate-200 font-medium">{provenance.ephemeris}</div>
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Delta T</div>
          <div className="text-slate-200 font-medium">{provenance.delta_t}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Frame</div>
          <div className="text-slate-200 font-medium">{provenance.frame}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Refraction</div>
          <div className="text-slate-200 font-medium">{provenance.refraction}</div>
        </div>
      </div>

      {/* Step-by-step Table */}
      <div className="divide-y divide-slate-800/50">
        {trace.map((step) => {
          const glossId = TRACE_KEY_TO_GLOSSARY[step.key];
          return (
            <div
              key={step.key}
              className="px-5 py-2.5 flex items-center justify-between gap-4 hover:bg-slate-800/25 transition-colors text-xs"
            >
              <div className="min-w-0">
                <div className="text-slate-200 font-medium truncate">
                  {glossId ? (
                    <ExplainTerm id={glossId} locale={locale}>
                      {step.label}
                    </ExplainTerm>
                  ) : (
                    step.label
                  )}
                </div>
                <div className="text-[11px] font-mono text-slate-500">{step.key}</div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Num className="font-mono text-amber-300 font-medium">
                  {Number.isFinite(step.value) ? step.value.toFixed(6) : '—'}{' '}
                  <span className="text-slate-400">{step.unit}</span>
                </Num>
                {step.citation && (
                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-400/25 text-[10px] font-mono text-indigo-300">
                    {step.citation}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
