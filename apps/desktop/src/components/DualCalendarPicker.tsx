import { useEffect, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchDualMonthGrid } from '../services/zijBridge';
import type {
  DualCalendarDay,
  DualMonthGrid,
  HijriCalendarMethod,
  Locale,
  ObserverConfig,
} from '../types/zij';
import { Num } from './Num';

interface DualCalendarPickerProps {
  value: string; // YYYY-MM-DD
  onChange: (nextIso: string) => void;
  locale: Locale;
  observer: ObserverConfig;
  method?: HijriCalendarMethod;
  onSelectedDayInfo?: (day: DualCalendarDay | null) => void;
}

const GREG_MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const GREG_MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

const WD_SHORT_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WD_SHORT_AR = ['أح', 'إث', 'ثل', 'أر', 'خم', 'جم', 'سب'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function DualCalendarPicker({
  value,
  onChange,
  locale,
  observer,
  method = 'UmmAlQura',
  onSelectedDayInfo,
}: DualCalendarPickerProps) {
  const isEn = locale === 'en';
  const [open, setOpen] = useState(false);

  const [selY, selM, selD] = value.split('-').map(Number);
  const [viewY, setViewY] = useState(selY || 2027);
  const [viewM, setViewM] = useState(selM || 3);
  const [grid, setGrid] = useState<DualMonthGrid | null>(null);
  const [loading, setLoading] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Sync viewed month when external value changes
  useEffect(() => {
    if (selY && selM) {
      setViewY(selY);
      setViewM(selM);
    }
  }, [selY, selM]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  // Fetch Dual Gregorian + Hijri grid from zij-core
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchDualMonthGrid({
      year: viewY,
      month: viewM,
      method,
      observer,
    })
      .then((g) => {
        if (!cancelled) setGrid(g);
      })
      .catch(() => {
        if (!cancelled) setGrid(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewY, viewM, method, observer]);

  const selectedDayInfo =
    grid?.days.find(
      (d) =>
        d.gregorianYear === selY &&
        d.gregorianMonth === selM &&
        d.gregorianDay === selD,
    ) ?? null;

  useEffect(() => {
    onSelectedDayInfo?.(selectedDayInfo);
  }, [selectedDayInfo, onSelectedDayInfo]);

  const stepMonth = (delta: number) => {
    let m = viewM + delta;
    let y = viewY;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewY(y);
    setViewM(m);
  };

  const jumpToday = () => {
    const now = new Date();
    const iso = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    onChange(iso);
    setViewY(now.getFullYear());
    setViewM(now.getMonth() + 1);
    setOpen(false);
  };

  const leadingBlanks = grid?.days[0]?.weekdayIndex ?? 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-700/80 hover:border-amber-500/40 text-sm text-slate-100 transition-colors cursor-pointer"
      >
        <CalendarIcon className="w-4 h-4 text-amber-400 shrink-0" />
        <div className="flex items-center gap-2 text-start">
          <Num className="font-mono text-xs sm:text-sm">{value}</Num>
          {selectedDayInfo && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-xs text-amber-300 font-medium">
                {selectedDayInfo.hijriDay}{' '}
                {isEn ? selectedDayInfo.hijriMonthNameEn : selectedDayInfo.hijriMonthNameAr}{' '}
                <Num>{selectedDayInfo.hijriYear}</Num>
              </span>
            </>
          )}
        </div>
      </button>

      {open && (
        <div
          className={`fixed sm:absolute z-50 inset-x-3 top-20 sm:inset-x-auto sm:top-auto sm:mt-2 sm:w-[320px] rounded-2xl bg-slate-950/98 backdrop-blur-xl border border-slate-700/90 shadow-2xl shadow-black/60 p-3.5 ${
            isEn ? 'sm:right-0' : 'sm:left-0'
          }`}
        >
          {/* Dual Month Header (Gregorian + Hijri) */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
              title={isEn ? 'Previous month' : 'الشهر السابق'}
            >
              {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            <div className="text-center min-w-0">
              <div className="text-xs font-semibold text-slate-100">
                {isEn ? GREG_MONTHS_EN[viewM - 1] : GREG_MONTHS_AR[viewM - 1]}{' '}
                <Num>{viewY}</Num>
              </div>
              <div className="text-[11px] font-medium text-amber-300 truncate mt-0.5">
                {grid
                  ? isEn
                    ? `${grid.hijriHeaderEn} AH`
                    : `${grid.hijriHeaderAr} هـ`
                  : loading
                    ? '…'
                    : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
              title={isEn ? 'Next month' : 'الشهر التالي'}
            >
              {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 mt-2.5 mb-1 text-center text-[10px] font-semibold text-slate-400">
            {(isEn ? WD_SHORT_EN : WD_SHORT_AR).map((wd) => (
              <div key={wd} className="py-1">{wd}</div>
            ))}
          </div>

          {/* Dual Day Cells (Gregorian white + Hijri gold) */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} />
            ))}
            {(grid?.days ?? []).map((d) => {
              const iso = `${d.gregorianYear}-${pad2(d.gregorianMonth)}-${pad2(d.gregorianDay)}`;
              const isSelected = iso === value;
              const isNewHijriMonth = d.hijriDay === 1;
              const isSightingNight = d.hijriDay === 29;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  title={`${iso} · ${d.hijriDay} ${isEn ? d.hijriMonthNameEn : d.hijriMonthNameAr} ${d.hijriYear}`}
                  className={`flex flex-col items-center justify-center py-1 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500/25 border-amber-400 text-white shadow-sm shadow-amber-500/20'
                      : isNewHijriMonth
                        ? 'bg-emerald-500/10 border-emerald-500/35 hover:bg-emerald-500/20 text-slate-100'
                        : isSightingNight
                          ? 'bg-sky-500/10 border-sky-500/30 hover:bg-sky-500/20 text-slate-100'
                          : 'bg-slate-900/50 border-transparent hover:border-slate-700 hover:bg-slate-800/70 text-slate-200'
                  }`}
                >
                  <span className="text-xs font-semibold leading-tight tabular-nums">
                    {d.gregorianDay}
                  </span>
                  <span
                    className={`text-[9px] leading-tight tabular-nums ${
                      isNewHijriMonth
                        ? 'text-emerald-300 font-bold'
                        : isSightingNight
                          ? 'text-sky-300 font-semibold'
                          : 'text-amber-300/85'
                    }`}
                  >
                    {d.hijriDay}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Footer: Legend + Today */}
          <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                {isEn ? '1st Hijri' : '1 هجري'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                {isEn ? '29th (Hilal)' : '29 (التحري)'}
              </span>
            </div>
            <button
              type="button"
              onClick={jumpToday}
              className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-medium cursor-pointer"
            >
              {isEn ? 'Today' : 'اليوم'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
