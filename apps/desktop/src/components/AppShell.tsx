import { useState, type ReactNode } from 'react';
import {
  CalendarDays,
  Clock,
  Compass,
  Globe,
  Languages,
  LayoutGrid,
  Loader2,
  LocateFixed,
  MapPin,
  Moon,
  Settings,
  Sun,
  Telescope,
  X,
} from 'lucide-react';
import type {
  Locale,
  NavSection,
  ObserverConfig,
  SystemLocationResponse,
} from '../types/zij';
import { STRINGS } from '../i18n/strings';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  locale: Locale;
  onToggleLocale: () => void;
  observer: ObserverConfig;
  isLiveRust: boolean;
  locating: boolean;
  locationMeta: SystemLocationResponse | null;
  locationError: string | null;
  onDetectLocation: () => void;
  onOpenLocationSettings: () => void;
  children: ReactNode;
}

const MOBILE_PRIMARY_TABS: { id: NavSection; icon: typeof Clock; shortEn: string; shortAr: string }[] = [
  { id: 'salat', icon: Clock, shortEn: 'Salat', shortAr: 'الصلاة' },
  { id: 'hilal', icon: Moon, shortEn: 'Hilal', shortAr: 'الهلال' },
  { id: 'hijri', icon: CalendarDays, shortEn: 'Hijri', shortAr: 'هجري' },
  { id: 'qiblah', icon: Compass, shortEn: 'Qiblah', shortAr: 'القبلة' },
];

const MOBILE_MORE_ITEMS: { id: NavSection; icon: typeof Clock }[] = [
  { id: 'dashboard', icon: Globe },
  { id: 'sun_path_3d', icon: Sun },
  { id: 'eclipse_telescope', icon: Telescope },
  { id: 'settings', icon: Settings },
];

export function AppShell({
  active,
  onSelect,
  locale,
  onToggleLocale,
  observer,
  isLiveRust,
  locating,
  locationMeta,
  locationError,
  onDetectLocation,
  onOpenLocationSettings,
  children,
}: AppShellProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const t = STRINGS[locale];
  const isEn = locale === 'en';
  const isMoreActive = MOBILE_MORE_ITEMS.some((m) => m.id === active);

  return (
    <div className="h-[100dvh] w-screen flex flex-col md:flex-row overflow-hidden text-slate-100">
      {/* Desktop Persistent Sidebar (md and up) */}
      <div className="hidden md:flex shrink-0">
        <Sidebar
          active={active}
          onSelect={onSelect}
          locale={locale}
          onToggleLocale={onToggleLocale}
          observer={observer}
          isLiveRust={isLiveRust}
          locating={locating}
          locationMeta={locationMeta}
          locationError={locationError}
          onDetectLocation={onDetectLocation}
          onOpenLocationSettings={onOpenLocationSettings}
        />
      </div>

      {/* Mobile / Android Top App Bar (< md) */}
      <header className="md:hidden shrink-0 pt-safe border-b border-slate-800/80 bg-slate-950/95 backdrop-blur-xl z-30">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400/25 via-amber-500/15 to-indigo-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-sm font-semibold text-slate-50">{t.appName}</span>
                <span className="text-[11px] font-medium text-amber-400">
                  {isEn ? 'زيج' : 'Zij'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelect('settings')}
                className="flex items-center gap-1 text-[11px] text-slate-400 truncate max-w-[170px] cursor-pointer"
              >
                <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">{observer.name}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onDetectLocation}
              disabled={locating}
              className="p-2 rounded-lg bg-amber-500/15 active:bg-amber-500/30 border border-amber-500/30 text-amber-300 disabled:opacity-50 cursor-pointer"
              title={isEn ? 'Detect GPS Location' : 'تحديد الموقع تلقائياً'}
            >
              {locating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LocateFixed className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleLocale}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 active:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-amber-400" />
              <span>{isEn ? 'عربي' : 'EN'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Shared Main Content Area (100% shared views across Desktop & Android) */}
      <main className="flex-1 overflow-y-auto px-3.5 py-4 pb-24 md:px-8 md:py-7 md:pb-7">
        <div className="max-w-6xl mx-auto">{children}</div>
      </main>

      {/* Mobile / Android Bottom Navigation Bar (< md) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 pb-safe border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-xl z-40">
        <div className="grid grid-cols-5 h-15">
          {MOBILE_PRIMARY_TABS.map(({ id, icon: Icon, shortEn, shortAr }) => {
            const isActive = active === id && !moreOpen;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onSelect(id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  isActive ? 'text-amber-300' : 'text-slate-400 active:text-slate-200'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                <span>{isEn ? shortEn : shortAr}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
              moreOpen || isMoreActive ? 'text-amber-300' : 'text-slate-400 active:text-slate-200'
            }`}
          >
            <LayoutGrid
              className={`w-5 h-5 ${moreOpen || isMoreActive ? 'text-amber-400' : 'text-slate-500'}`}
            />
            <span>{isEn ? 'More' : 'المزيد'}</span>
          </button>
        </div>
      </nav>

      {/* Mobile Slide-Up "More" Drawer for Ephemeris, 3D Sun Path, Eclipses & Settings */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-slate-950 border-t border-slate-700/80 p-4 pb-safe space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-amber-300">
                {isEn ? 'More Tools & Settings' : 'المزيد من الأدوات والإعدادات'}
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-1.5 rounded-lg bg-slate-900 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pb-2">
              {MOBILE_MORE_ITEMS.map(({ id, icon: Icon }) => {
                const isActive = active === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onSelect(id);
                      setMoreOpen(false);
                    }}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs font-medium text-start cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                        : 'bg-slate-900/80 border-slate-800 text-slate-200 active:bg-slate-800'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                    <span className="truncate">{t.nav[id]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
