import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ExternalLink, Info, X } from 'lucide-react';
import { GLOSSARY, type GlossaryId, type SourceKind } from '../data/glossary';
import { openExternalUrl } from '../services/zijBridge';
import type { Locale } from '../types/zij';

interface ExplainTermProps {
  id: GlossaryId;
  locale: Locale;
  children: ReactNode;
  className?: string;
}

const KIND_STYLE: Record<SourceKind, { bg: string; en: string; ar: string }> = {
  wikipedia: {
    bg: 'bg-sky-500/15 text-sky-300 border-sky-400/25',
    en: 'Wikipedia',
    ar: 'ويكيبيديا',
  },
  paper: {
    bg: 'bg-amber-500/15 text-amber-300 border-amber-400/25',
    en: 'Paper',
    ar: 'بحث علمي',
  },
  standard: {
    bg: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
    en: 'Standard',
    ar: 'معيار',
  },
  classical: {
    bg: 'bg-purple-500/15 text-purple-300 border-purple-400/25',
    en: 'Classical',
    ar: 'تراث فلكي',
  },
};

export function ExplainTerm({ id, locale, children, className = '' }: ExplainTermProps) {
  const entry = GLOSSARY[id];
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'below' | 'above' }>({
    top: 0,
    left: 0,
    placement: 'below',
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popWidth = 360;
    const popEstHeight = 280;
    const pad = 16;

    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'below' | 'above' =
      spaceBelow >= popEstHeight || spaceBelow >= rect.top ? 'below' : 'above';

    const top = placement === 'below' ? rect.bottom + 8 : Math.max(pad, rect.top - 8);
    let left = rect.left + rect.width / 2 - popWidth / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - popWidth - pad));

    setCoords({ top, left, placement });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onScrollOrResize = () => updatePosition();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  if (!entry) {
    return <span className={className}>{children}</span>;
  }

  const content = entry[locale];
  const isRtl = locale === 'ar';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        className={`inline-flex items-center gap-1 border-b border-dotted border-amber-400/55 hover:border-amber-300 hover:text-amber-200 transition-colors cursor-pointer text-start focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 rounded-xs ${className}`}
      >
        <span>{children}</span>
        <Info className="w-3 h-3 text-amber-400/75 shrink-0" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={content.title}
            dir={isRtl ? 'rtl' : 'ltr'}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 360,
              maxWidth: 'calc(100vw - 32px)',
              transform: coords.placement === 'above' ? 'translateY(-100%)' : undefined,
              zIndex: 9999,
            }}
            className="rounded-2xl border border-amber-500/35 bg-slate-950/95 backdrop-blur-xl shadow-2xl shadow-black/70 text-slate-100 overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-800/80 bg-gradient-to-r from-amber-500/12 via-slate-900/60 to-transparent flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-200">
                  <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{content.title}</span>
                </div>
                {content.subtitle && (
                  <p className="text-[11px] text-slate-400 mt-0.5">{content.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Body */}
            <div className="px-4 py-3.5 space-y-3">
              <p className="text-xs leading-relaxed text-slate-200">{content.explanation}</p>

              {content.formula && (
                <div
                  dir="ltr"
                  style={{ unicodeBidi: 'isolate' }}
                  className="px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800 font-mono text-[11px] text-amber-300/95 overflow-x-auto"
                >
                  {content.formula}
                </div>
              )}

              {/* Authoritative Sources */}
              {content.sources.length > 0 && (
                <div className="pt-2 border-t border-slate-800/70 space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                    {locale === 'en' ? 'Further Reading & Sources' : 'المصادر والمراجع العلمية'}
                  </div>
                  <div className="space-y-1">
                    {content.sources.map((src) => {
                      const style = KIND_STYLE[src.kind];
                      const isPdf = src.url.toLowerCase().endsWith('.pdf');
                      return (
                        <a
                          key={src.url + src.label}
                          href={src.url}
                          onClick={(e) => {
                            e.preventDefault();
                            void openExternalUrl(src.url);
                          }}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800/80 hover:border-amber-500/30 transition-colors group text-[11px] cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-medium border shrink-0 ${style.bg}`}
                            >
                              {style[locale]}
                            </span>
                            <span className="text-slate-200 group-hover:text-amber-200 truncate">
                              {src.label}
                            </span>
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {isPdf && (
                              <span
                                dir="ltr"
                                className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30"
                              >
                                PDF
                              </span>
                            )}
                            <ExternalLink className="w-3 h-3 text-slate-500 group-hover:text-amber-300" />
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
