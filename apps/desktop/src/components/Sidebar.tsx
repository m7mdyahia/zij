import {
  CalendarDays,
  Compass,
  Clock,
  Globe,
  Moon,
  Sun,
  Settings,
  Telescope,
  Languages,
  LocateFixed,
  Loader2,
  MapPin,
} from 'lucide-react';
import type {
  Locale,
  NavSection,
  ObserverConfig,
  SystemLocationResponse,
} from '../types/zij';
import { STRINGS } from '../i18n/strings';
import { Num } from './Num';

interface SidebarProps {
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
}

const NAV_ITEMS: { id: NavSection; icon: typeof Clock; live?: boolean }[] = [
  { id: 'dashboard', icon: Globe, live: true },
  { id: 'salat', icon: Clock, live: true },
  { id: 'hilal', icon: Moon, live: true },
  { id: 'hijri', icon: CalendarDays, live: true },
  { id: 'qiblah', icon: Compass, live: true },
  { id: 'sun_path_3d', icon: Sun, live: true },
  { id: 'eclipse_telescope', icon: Telescope, live: true },
  { id: 'settings', icon: Settings, live: true },
];

export function Sidebar({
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
}: SidebarProps) {
  const t = STRINGS[locale];

  return (
    <aside className="w-64 shrink-0 border-e border-slate-800/80 bg-slate-950/80 backdrop-blur-xl flex flex-col justify-between select-none">
      <div>
        {/* Brand Header */}
        <div className="px-5 pt-6 pb-5 border-b border-slate-800/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400/25 via-amber-500/15 to-indigo-500/20 border border-amber-400/30 flex items-center justify-center shadow-lg shadow-amber-500/10">
              <Moon className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                  {t.appName}
                </h1>
                <span className="text-xs font-medium text-amber-400/90">
                  {locale === 'en' ? 'زيج' : 'Zij'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-tight">{t.appSubtitle}</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map(({ id, icon: Icon, live }) => {
            const isActive = active === id;
            return (
              <button
                key={id}
                onClick={() => onSelect(id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30 shadow-sm shadow-amber-500/10'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span>{t.nav[id]}</span>
                </span>
                {live && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/90" title="Wired to zij-core" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer: Observer Summary & Language Toggle */}
      <div className="p-3.5 border-t border-slate-800/60 space-y-2.5">
        <div className="px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800/80 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{observer.name}</span>
            </div>
            <button
              onClick={onDetectLocation}
              disabled={locating}
              className="p-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              title={
                locale === 'en'
                  ? 'Use Windows accurate location'
                  : 'استخدام الموقع الدقيق من ويندوز'
              }
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <div className="text-[11px] text-slate-400">
            <Num>
              {Math.abs(observer.latitudeDeg).toFixed(4)}°{observer.latitudeDeg >= 0 ? 'N' : 'S'},{' '}
              {Math.abs(observer.longitudeDeg).toFixed(4)}°{observer.longitudeDeg >= 0 ? 'E' : 'W'} ·{' '}
              {observer.elevationM} m
            </Num>
          </div>
          {locationMeta && (
            <div className="text-[10px] text-emerald-300/90 flex items-center justify-between">
              <span>{locationMeta.source}</span>
              <Num>±{locationMeta.accuracyM} m</Num>
            </div>
          )}
          {locationError && (
            <div className="text-[10px] text-amber-300 leading-snug space-y-1 pt-0.5">
              <div className="line-clamp-2">
                {locationError.replace('LOCATION_DENIED: ', '')}
              </div>
              {locationError.includes('LOCATION_DENIED') && isLiveRust && (
                <button
                  onClick={onOpenLocationSettings}
                  className="underline text-amber-200 hover:text-amber-100 cursor-pointer"
                >
                  {locale === 'en' ? 'Open Windows Location Settings' : 'فتح إعدادات الموقع في ويندوز'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/70 text-[11px] text-slate-400 flex-1 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isLiveRust ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="truncate">{isLiveRust ? t.liveEngine : t.previewMode}</span>
          </div>
          <button
            onClick={onToggleLocale}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            title="Switch English / Arabic"
          >
            <Languages className="w-3.5 h-3.5 text-amber-400" />
            <span>{locale === 'en' ? 'عربي' : 'EN'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
