import { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, Globe, MapPin, RefreshCw, X } from 'lucide-react';
import { fetchHilal, fetchHilalWorldMap } from '../services/zijBridge';
import worldLandRingsRaw from '../data/world-110m.json';
import type {
  CrescentVisibility,
  ExplainableResult,
  FastWorldMapResponse,
  Locale,
  ObserverConfig,
  VisibilityCategory,
} from '../types/zij';
import { Num } from '../components/Num';
import { ExplainTerm } from '../components/ExplainTerm';
import { TraceDrawer } from '../components/TraceDrawer';
import { CrescentCriterionExplainer } from '../components/CrescentCriterionExplainer';
import type { GlossaryId } from '../data/glossary';

interface HilalViewProps {
  locale: Locale;
  observer: ObserverConfig;
}

const WORLD_LAND_RINGS = worldLandRingsRaw as number[][][];

const CRITERIA = ['Odeh', 'Yallop', 'SAAO', 'MABIMS', 'UmmAlQura'] as const;

const MAP_GRID_W = 360;
const MAP_GRID_H = 120;
const CANVAS_W = 1080;
const CANVAS_H = 360;

/** Zone codes from FastWorldMapResponse:
 * 0=Impossible, 1=NotVisible, 2=OpticalAidOnly, 3=OpticalOrNakedEye,
 * 4=NakedEyePerfect, 5=EasilyNakedEye, 6=Unknown
 */
const ZONE_CODE_TO_CATEGORY: VisibilityCategory[] = [
  'Impossible',
  'NotVisible',
  'OpticalAidOnly',
  'OpticalOrNakedEye',
  'NakedEyePerfect',
  'EasilyNakedEye',
  'Unknown',
];

/** Refined dark-celestial palette (CSS hex for badges/dots) */
const CATEGORY_HEX: Record<VisibilityCategory, string> = {
  EasilyNakedEye: '#10b981',
  NakedEyePerfect: '#eab308',
  OpticalOrNakedEye: '#a855f7',
  OpticalAidOnly: '#0ea5e9',
  NotVisible: '#475569',
  Impossible: '#be123c',
  Unknown: '#64748b',
};

/** Refined RGBA colors (~55–62% alpha) for smooth map overlay */
const ZONE_RGBA: [number, number, number, number][] = [
  [190, 18, 60, 132],   // 0: Impossible (muted crimson)
  [15, 23, 42, 36],     // 1: NotVisible (subtle dark veil so continents shine through)
  [14, 165, 233, 148],  // 2: OpticalAidOnly (celestial sky blue)
  [168, 85, 247, 150],  // 3: OpticalOrNakedEye (refined violet)
  [234, 179, 8, 152],   // 4: NakedEyePerfect (celestial amber/gold)
  [16, 185, 129, 156],  // 5: EasilyNakedEye (refined emerald)
  [51, 65, 85, 92],     // 6: Unknown (muted slate)
];

const CATEGORY_LABEL: Record<VisibilityCategory, { en: string; ar: string }> = {
  EasilyNakedEye: { en: 'Easily Naked Eye', ar: 'بالعين المجردة بسهولة' },
  NakedEyePerfect: { en: 'Naked Eye — Perfect Conditions', ar: 'بالعين المجردة (صفاء تام)' },
  OpticalOrNakedEye: { en: 'Optical / Possible Naked Eye', ar: 'بالتلسكوب / محتمل بالعين' },
  OpticalAidOnly: { en: 'Optical Aid Only', ar: 'بالتلسكوب فقط' },
  NotVisible: { en: 'Not Visible', ar: 'غير مرئي' },
  Impossible: { en: 'Impossible', ar: 'مستحيل الرؤية' },
  Unknown: { en: 'Unknown / Polar', ar: 'غير محدد / قطبي' },
};

interface LegendTier {
  category: VisibilityCategory;
  en: string;
  ar: string;
}

const CRITERION_LEGEND: Record<string, LegendTier[]> = {
  odeh: [
    { category: 'EasilyNakedEye', en: 'Easily Naked Eye', ar: 'بالعين المجردة بسهولة' },
    { category: 'OpticalOrNakedEye', en: 'Optical / Possible Naked Eye', ar: 'بالتلسكوب / محتمل بالعين' },
    { category: 'OpticalAidOnly', en: 'Optical Aid Only', ar: 'بالتلسكوب فقط' },
    { category: 'NotVisible', en: 'Not Visible', ar: 'غير مرئي' },
    { category: 'Impossible', en: 'Impossible', ar: 'مستحيل الرؤية' },
  ],
  yallop: [
    { category: 'EasilyNakedEye', en: 'Easily Naked Eye', ar: 'بالعين المجردة بسهولة' },
    { category: 'NakedEyePerfect', en: 'Naked Eye — Perfect Conditions', ar: 'بالعين المجردة (صفاء تام)' },
    { category: 'OpticalOrNakedEye', en: 'May Need Optical Aid', ar: 'قد يحتاج تلسكوباً' },
    { category: 'OpticalAidOnly', en: 'Optical Aid Only', ar: 'بالتلسكوب فقط' },
    { category: 'NotVisible', en: 'Not Visible', ar: 'غير مرئي' },
    { category: 'Impossible', en: 'Impossible', ar: 'مستحيل الرؤية' },
  ],
  saao: [
    { category: 'EasilyNakedEye', en: 'Possible Naked Eye', ar: 'ممكن بالعين المجردة' },
    { category: 'OpticalAidOnly', en: 'Improbable / Optical Aid', ar: 'مستبعد / بالتلسكوب' },
    { category: 'NotVisible', en: 'Not Visible', ar: 'غير مرئي' },
    { category: 'Impossible', en: 'Impossible', ar: 'مستحيل الرؤية' },
  ],
  mabims: [
    {
      category: 'EasilyNakedEye',
      en: 'Criterion Met (Alt ≥ 3° & Elong ≥ 6.4°)',
      ar: 'مستوفٍ للمعيار (ارتفاع ≥ 3° واستطالة ≥ 6.4°)',
    },
    { category: 'NotVisible', en: 'Not Met', ar: 'غير مستوفٍ للمعيار' },
    {
      category: 'Impossible',
      en: 'Impossible (Moonset < Sunset)',
      ar: 'مستحيل (غروب القمر قبل الشمس)',
    },
  ],
  ummalqura: [
    {
      category: 'EasilyNakedEye',
      en: 'Criterion Met (Conjunction < Sunset & Lag > 0)',
      ar: 'مستوفٍ للمعيار (اقتران قبل الغروب ومكث > 0)',
    },
    { category: 'Impossible', en: 'Impossible / Not Met', ar: 'مستحيل / غير مستوفٍ' },
  ],
};

function getCriterionCategoryLabel(
  criterion: string,
  category: VisibilityCategory,
  locale: Locale,
): string {
  const c = criterion.toLowerCase();
  if (c === 'ummalqura') {
    if (category === 'EasilyNakedEye') {
      return locale === 'en' ? 'Criterion Met (Calendar)' : 'مستوفٍ لمعيار أم القرى';
    }
    if (category === 'Impossible' || category === 'NotVisible') {
      return locale === 'en' ? 'Impossible / Not Met' : 'مستحيل / غير مستوفٍ';
    }
  }
  if (c === 'mabims') {
    if (category === 'EasilyNakedEye') {
      return locale === 'en' ? 'Criterion Met (MABIMS)' : 'مستوفٍ لمعيار مابيمس';
    }
    if (category === 'NotVisible') {
      return locale === 'en' ? 'Criterion Not Met' : 'غير مستوفٍ للمعيار';
    }
    if (category === 'Impossible') {
      return locale === 'en' ? 'Impossible (Moonset < Sunset)' : 'مستحيل (غروب القمر قبل الشمس)';
    }
  }
  if (c === 'saao') {
    if (category === 'EasilyNakedEye') {
      return locale === 'en' ? 'Possible Naked Eye' : 'ممكن بالعين المجردة';
    }
    if (category === 'OpticalAidOnly') {
      return locale === 'en' ? 'Improbable / Optical Aid' : 'مستبعد / بالتلسكوب';
    }
  }
  if (c === 'yallop' && category === 'OpticalOrNakedEye') {
    return locale === 'en' ? 'May Need Optical Aid' : 'قد يحتاج تلسكوباً';
  }
  return CATEGORY_LABEL[category]?.[locale] ?? category;
}

function criterionGlossaryId(criterion: string): GlossaryId {
  const c = criterion.toLowerCase();
  if (c === 'yallop') return 'yallop_criterion';
  if (c === 'saao') return 'saao_criterion';
  if (c === 'mabims') return 'mabims_criterion';
  if (c === 'ummalqura') return 'umm_al_qura_criterion';
  return 'odeh_criterion';
}

function fmtLocalHours(h: number | null): string {
  if (h === null || !Number.isFinite(h)) return '----';
  const totalSec = Math.round((((h % 24) + 24) % 24) * 3600) % 86400;
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function fmtLat(lat: number): string {
  const dir = lat >= 0 ? 'N' : 'S';
  return `${Math.abs(lat).toFixed(2)}° ${dir}`;
}

function fmtLon(lon: number): string {
  const dir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lon).toFixed(2)}° ${dir}`;
}

function metricSymbol(criterion: string): string {
  const c = criterion.toLowerCase();
  if (c === 'odeh') return 'V';
  if (c === 'yallop') return 'q';
  if (c === 'ummalqura') return 'Lag';
  return 'Δ';
}

/** Exact zij-core threshold classification on an interpolated continuous metric */
function classifyContinuousMetric(criterion: string, m: number): number | null {
  const c = criterion.toLowerCase();
  if (c === 'odeh') {
    if (m >= 5.65) return 5;
    if (m >= 2.0) return 3;
    if (m >= -0.97) return 2;
    return 1;
  }
  if (c === 'yallop') {
    if (m > 0.216) return 5;
    if (m > -0.014) return 4;
    if (m > -0.160) return 3;
    if (m > -0.232) return 2;
    return 1;
  }
  if (c === 'mabims') {
    return m >= 0 ? 5 : 1;
  }
  if (c === 'ummalqura') {
    return m > 0 ? 5 : 0;
  }
  return null;
}

/** Sample interpolated zone & metric at any (lon, lat) in [-180,180] x [-60,60] */
function sampleMapAt(
  mapData: FastWorldMapResponse,
  lon: number,
  lat: number,
): { zoneCode: number; category: VisibilityCategory; metric: number | null } {
  const { width: gw, height: gh, zones, metrics, criterion } = mapData;
  const gx = ((lon + 180) / 360) * gw - 0.5;
  const gy = ((60 - lat) / 120) * gh - 0.5;

  const ix0 = ((Math.floor(gx) % gw) + gw) % gw;
  const ix1 = (ix0 + 1) % gw;
  const iy0 = Math.max(0, Math.min(gh - 1, Math.floor(gy)));
  const iy1 = Math.max(0, Math.min(gh - 1, iy0 + 1));
  const fx = gx - Math.floor(gx);
  const fy = Math.max(0, Math.min(1, gy - Math.floor(gy)));

  const i00 = iy0 * gw + ix0;
  const i10 = iy0 * gw + ix1;
  const i01 = iy1 * gw + ix0;
  const i11 = iy1 * gw + ix1;

  const m00 = metrics[i00];
  const m10 = metrics[i10];
  const m01 = metrics[i01];
  const m11 = metrics[i11];

  const allValid = m00 > -900 && m10 > -900 && m01 > -900 && m11 > -900;
  if (allValid) {
    const m =
      (1 - fx) * (1 - fy) * m00 +
      fx * (1 - fy) * m10 +
      (1 - fx) * fy * m01 +
      fx * fy * m11;
    const zClass = classifyContinuousMetric(criterion, m);
    if (zClass !== null) {
      return {
        zoneCode: zClass,
        category: ZONE_CODE_TO_CATEGORY[zClass] ?? 'Unknown',
        metric: m,
      };
    }
    const nx = ((Math.round(gx) % gw) + gw) % gw;
    const ny = Math.max(0, Math.min(gh - 1, Math.round(gy)));
    const zc = zones[ny * gw + nx] ?? 6;
    return {
      zoneCode: zc,
      category: ZONE_CODE_TO_CATEGORY[zc] ?? 'Unknown',
      metric: m,
    };
  }

  const nx = ((Math.round(gx) % gw) + gw) % gw;
  const ny = Math.max(0, Math.min(gh - 1, Math.round(gy)));
  const idx = ny * gw + nx;
  const zc = zones[idx] ?? 6;
  const rawM = metrics[idx];
  return {
    zoneCode: zc,
    category: ZONE_CODE_TO_CATEGORY[zc] ?? 'Unknown',
    metric: rawM > -900 ? rawM : null,
  };
}

interface HoverReadout {
  nx: number;
  ny: number;
  lat: number;
  lon: number;
  category: VisibilityCategory;
  metric: number | null;
}

interface PinnedInspection {
  lat: number;
  lon: number;
  loading: boolean;
  data: CrescentVisibility | null;
  error: string | null;
}

export function HilalView({ locale, observer }: HilalViewProps) {
  const [dateStr, setDateStr] = useState('2027-03-08');
  const [criterion, setCriterion] = useState<string>('Odeh');
  const [waxing, setWaxing] = useState(true);
  const [result, setResult] = useState<ExplainableResult<CrescentVisibility> | null>(null);
  const [mapData, setMapData] = useState<FastWorldMapResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [mapLoading, setMapLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [hover, setHover] = useState<HoverReadout | null>(null);
  const [pinned, setPinned] = useState<PinnedInspection | null>(null);

  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const mapReqSeqRef = useRef(0);

  const loadLocal = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const res = await fetchHilal({
        year: y || 2027,
        month: m || 3,
        day: d || 8,
        waxing,
        observer,
      });
      setResult(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [dateStr, waxing, observer]);

  const loadWorldMap = useCallback(async () => {
    const seq = ++mapReqSeqRef.current;
    setMapLoading(true);
    setError(null);
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const grid = await fetchHilalWorldMap({
        year: y || 2027,
        month: m || 3,
        day: d || 8,
        waxing,
        criterion,
        width: MAP_GRID_W,
        height: MAP_GRID_H,
        deltaTModel: observer.deltaTModel,
      });
      if (seq === mapReqSeqRef.current) {
        setMapData(grid);
      }
    } catch (e) {
      if (seq === mapReqSeqRef.current) {
        setError(String(e));
      }
    } finally {
      if (seq === mapReqSeqRef.current) {
        setMapLoading(false);
      }
    }
  }, [dateStr, waxing, criterion, observer.deltaTModel]);

  useEffect(() => {
    void loadLocal();
  }, [loadLocal]);

  useEffect(() => {
    void loadWorldMap();
  }, [loadWorldMap]);

  // Render base map: ocean + Natural Earth continents + smooth bilinear visibility overlay + crisp coastlines + graticule + observer pin
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    const projX = (lon: number) => ((lon + 180) / 360) * cw;
    const projY = (lat: number) => ((60 - lat) / 120) * ch;

    // 1. Midnight ocean background
    ctx.fillStyle = '#060b18';
    ctx.fillRect(0, 0, cw, ch);

    // 2. Natural Earth 110m continents fill
    ctx.fillStyle = '#131d33';
    ctx.beginPath();
    for (const ring of WORLD_LAND_RINGS) {
      if (ring.length < 3) continue;
      let prevLon = ring[0][0];
      ctx.moveTo(projX(prevLon), projY(ring[0][1]));
      for (let i = 1; i < ring.length; i++) {
        const [lon, lat] = ring[i];
        if (Math.abs(lon - prevLon) > 180) {
          ctx.moveTo(projX(lon), projY(lat));
        } else {
          ctx.lineTo(projX(lon), projY(lat));
        }
        prevLon = lon;
      }
      ctx.closePath();
    }
    ctx.fill();

    // 3. Smooth bilinearly-interpolated crescent visibility overlay
    if (mapData) {
      const { width: gw, height: gh, zones, metrics, criterion: crit } = mapData;
      const offscreen = document.createElement('canvas');
      offscreen.width = cw;
      offscreen.height = ch;
      const octx = offscreen.getContext('2d');
      if (octx) {
        const img = octx.createImageData(cw, ch);
        const data = img.data;
        const isContinuous =
          crit.toLowerCase() === 'odeh' ||
          crit.toLowerCase() === 'yallop' ||
          crit.toLowerCase() === 'mabims' ||
          crit.toLowerCase() === 'ummalqura';

        for (let py = 0; py < ch; py++) {
          const gy = ((py + 0.5) / ch) * gh - 0.5;
          const iy0 = Math.max(0, Math.min(gh - 1, Math.floor(gy)));
          const iy1 = Math.max(0, Math.min(gh - 1, iy0 + 1));
          const fy = Math.max(0, Math.min(1, gy - Math.floor(gy)));
          const oneMinusFy = 1 - fy;
          const row0 = iy0 * gw;
          const row1 = iy1 * gw;

          for (let px = 0; px < cw; px++) {
            const gx = ((px + 0.5) / cw) * gw - 0.5;
            const flx = Math.floor(gx);
            const ix0 = ((flx % gw) + gw) % gw;
            const ix1 = (ix0 + 1) % gw;
            const fx = gx - flx;
            const oneMinusFx = 1 - fx;

            const i00 = row0 + ix0;
            const i10 = row0 + ix1;
            const i01 = row1 + ix0;
            const i11 = row1 + ix1;

            const m00 = metrics[i00];
            const m10 = metrics[i10];
            const m01 = metrics[i01];
            const m11 = metrics[i11];

            let r: number;
            let g: number;
            let b: number;
            let a: number;

            if (isContinuous && m00 > -900 && m10 > -900 && m01 > -900 && m11 > -900) {
              const m =
                oneMinusFx * oneMinusFy * m00 +
                fx * oneMinusFy * m10 +
                oneMinusFx * fy * m01 +
                fx * fy * m11;
              const zc = classifyContinuousMetric(crit, m) ?? 6;
              const rgba = ZONE_RGBA[zc] ?? ZONE_RGBA[6];
              r = rgba[0];
              g = rgba[1];
              b = rgba[2];
              a = rgba[3];
            } else {
              // Smooth bilinear RGBA blend across discrete / impossible / SAAO boundaries
              const c00 = ZONE_RGBA[zones[i00]] ?? ZONE_RGBA[6];
              const c10 = ZONE_RGBA[zones[i10]] ?? ZONE_RGBA[6];
              const c01 = ZONE_RGBA[zones[i01]] ?? ZONE_RGBA[6];
              const c11 = ZONE_RGBA[zones[i11]] ?? ZONE_RGBA[6];
              const w00 = oneMinusFx * oneMinusFy;
              const w10 = fx * oneMinusFy;
              const w01 = oneMinusFx * fy;
              const w11 = fx * fy;
              r = c00[0] * w00 + c10[0] * w10 + c01[0] * w01 + c11[0] * w11;
              g = c00[1] * w00 + c10[1] * w10 + c01[1] * w01 + c11[1] * w11;
              b = c00[2] * w00 + c10[2] * w10 + c01[2] * w01 + c11[2] * w11;
              a = c00[3] * w00 + c10[3] * w10 + c01[3] * w01 + c11[3] * w11;
            }

            const pIdx = (py * cw + px) * 4;
            data[pIdx] = r;
            data[pIdx + 1] = g;
            data[pIdx + 2] = b;
            data[pIdx + 3] = a;
          }
        }
        octx.putImageData(img, 0, 0);
        ctx.drawImage(offscreen, 0, 0);
      }
    }

    // 4. Crisp world coastline strokes on top of visibility bands
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.52)';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const ring of WORLD_LAND_RINGS) {
      if (ring.length < 3) continue;
      let prevLon = ring[0][0];
      ctx.moveTo(projX(prevLon), projY(ring[0][1]));
      for (let i = 1; i < ring.length; i++) {
        const [lon, lat] = ring[i];
        if (Math.abs(lon - prevLon) > 180) {
          ctx.moveTo(projX(lon), projY(lat));
        } else {
          ctx.lineTo(projX(lon), projY(lat));
        }
        prevLon = lon;
      }
      ctx.closePath();
    }
    ctx.stroke();

    // 5. Subtle 30° graticule & labels
    for (let lon = -150; lon <= 150; lon += 30) {
      const px = projX(lon);
      ctx.strokeStyle = lon === 0 ? 'rgba(251, 191, 36, 0.22)' : 'rgba(226, 232, 240, 0.11)';
      ctx.lineWidth = lon === 0 ? 1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, ch);
      ctx.stroke();
    }
    for (let lat = -30; lat <= 30; lat += 30) {
      const py = projY(lat);
      ctx.strokeStyle = lat === 0 ? 'rgba(251, 191, 36, 0.22)' : 'rgba(226, 232, 240, 0.11)';
      ctx.lineWidth = lat === 0 ? 1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(cw, py);
      ctx.stroke();
    }

    // Graticule labels
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let lon = -150; lon <= 150; lon += 30) {
      const label = lon === 0 ? '0°' : lon > 0 ? `${lon}°E` : `${Math.abs(lon)}°W`;
      const px = projX(lon);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
      ctx.fillRect(px - 19, ch - 16, 38, 13);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
      ctx.fillText(label, px, ch - 4);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const lat of [30, 0, -30]) {
      const label = lat === 0 ? '0°' : lat > 0 ? `${lat}°N` : `${Math.abs(lat)}°S`;
      const py = projY(lat);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
      ctx.fillRect(4, py - 7, 30, 14);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
      ctx.fillText(label, 7, py);
    }

    // 6. Active observer marker (pulsing-style outer halo + crisp gold pin + city label)
    if (observer.latitudeDeg >= -60 && observer.latitudeDeg <= 60) {
      const ox = projX(observer.longitudeDeg);
      const oy = projY(observer.latitudeDeg);

      ctx.beginPath();
      ctx.arc(ox, oy, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.20)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ox, oy, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (observer.name) {
        const label = observer.name;
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        const tw = ctx.measureText(label).width;
        const lx = ox + 12 + tw > cw - 8 ? ox - tw - 16 : ox + 10;
        const ly = oy - 8;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
        ctx.fillRect(lx - 4, ly - 8, tw + 8, 16);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(lx - 4, ly - 8, tw + 8, 16);
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx, ly);
      }
    }
  }, [mapData, observer.latitudeDeg, observer.longitudeDeg, observer.name]);

  // Render 60fps crosshair + pinned target reticle on overlay canvas
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    // Pinned point target marker
    if (pinned) {
      const px = ((pinned.lon + 180) / 360) * cw;
      const py = ((60 - pinned.lat) / 120) * ch;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Active mouse crosshair
    if (hover) {
      const hx = hover.nx * cw;
      const hy = hover.ny * ch;
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);

      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, ch);
      ctx.moveTo(0, hy);
      ctx.lineTo(cw, hy);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }, [hover, pinned]);

  const handleMapMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const lon = -180 + nx * 360;
    const lat = 60 - ny * 120;

    if (mapData) {
      const sample = sampleMapAt(mapData, lon, lat);
      setHover({ nx, ny, lat, lon, category: sample.category, metric: sample.metric });
    } else {
      setHover({ nx, ny, lat, lon, category: 'Unknown', metric: null });
    }
  };

  const handleMapClick = async (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const lon = -180 + nx * 360;
    const lat = 60 - ny * 120;

    setPinned({ lat, lon, loading: true, data: null, error: null });
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const approxTz = Math.round(lon / 15);
      const res = await fetchHilal({
        year: y || 2027,
        month: m || 3,
        day: d || 8,
        waxing,
        observer: {
          ...observer,
          name: `${fmtLat(lat)}, ${fmtLon(lon)}`,
          latitudeDeg: lat,
          longitudeDeg: lon,
          elevationM: 0,
          utcOffsetHours: approxTz,
        },
      });
      setPinned({ lat, lon, loading: false, data: res.value, error: null });
    } catch (err) {
      setPinned({ lat, lon, loading: false, data: null, error: String(err) });
    }
  };

  const v = result?.value;
  const activeCrit = mapData?.criterion ?? criterion;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            {locale === 'en' ? 'Crescent (Hilal) Visibility & World Map' : 'رؤية الهلال وخريطة العالم'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>{locale === 'en' ? 'Topocentric' : 'سطحي'}</span>
            <ExplainTerm id="arcv" locale={locale}>ARCV</ExplainTerm>,
            <ExplainTerm id="daz" locale={locale}>DAZ</ExplainTerm>,
            <ExplainTerm id="elongation" locale={locale}>ARCL</ExplainTerm>
            <span>&amp;</span>
            <ExplainTerm id="crescent_width" locale={locale}>
              {locale === 'en' ? 'Crescent Width (W)' : 'سمك الهلال (W)'}
            </ExplainTerm>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            dir="ltr"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100 tabular-nums"
          />

          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-700/80 p-1 text-xs">
            <button
              onClick={() => setWaxing(true)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                waxing ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {locale === 'en' ? 'Waxing (New)' : 'هلال أول الشهر'}
            </button>
            <button
              onClick={() => setWaxing(false)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                !waxing ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {locale === 'en' ? 'Waning (Old)' : 'هلال آخر الشهر'}
            </button>
          </div>

          <select
            value={criterion}
            onChange={(e) => setCriterion(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100"
          >
            {CRITERIA.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <button
            onClick={() => {
              void loadLocal();
              void loadWorldMap();
            }}
            title={locale === 'en' ? 'Recalculate' : 'إعادة الحساب'}
            className="p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading || mapLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}

      {v && (
        <>
          {/* Local Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <div className="text-slate-400">
                {waxing
                  ? locale === 'en' ? 'Sunset / Moonset' : 'غروب الشمس / غروب القمر'
                  : locale === 'en' ? 'Sunrise / Moonrise' : 'شروق الشمس / شروق القمر'}
              </div>
              <div className="mt-1 font-mono text-sm text-slate-100">
                <Num>{fmtLocalHours(v.sun_event_local_hours)} / {fmtLocalHours(v.moon_event_local_hours)}</Num>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <div className="text-slate-400">
                {locale === 'en' ? 'Lag Time / Moon Age' : 'مدة المكث / عمر الهلال'}
              </div>
              <div className="mt-1 font-mono text-sm text-amber-300">
                <Num>
                  {v.lag_minutes !== null ? `${v.lag_minutes.toFixed(1)} min` : '----'} ·{' '}
                  {v.moon_age_hours !== null ? `${v.moon_age_hours.toFixed(1)} h` : '----'}
                </Num>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <div className="text-slate-400">ARCV / DAZ / ARCL</div>
              <div className="mt-1 font-mono text-sm text-slate-100">
                <Num>
                  {v.best_time_arcv_deg.toFixed(2)}° / {v.best_time_daz_deg.toFixed(2)}° /{' '}
                  {v.best_time_arcl_deg.toFixed(2)}°
                </Num>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <div className="text-slate-400">
                {locale === 'en' ? 'Width W / Illum / Mag' : 'السمك W / الإضاءة / القدر'}
              </div>
              <div className="mt-1 font-mono text-sm text-slate-100">
                <Num>
                  {v.best_time_width_arcmin.toFixed(2)}′ · {v.best_time_illumination_pct.toFixed(2)}% ·{' '}
                  {v.best_time_magnitude.toFixed(2)}
                </Num>
              </div>
            </div>
          </div>

          {/* 5 Criterion Verdicts (clickable to switch active criterion; info icon next to each name) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[v.odeh, v.yallop, v.saao, v.mabims, v.umm_al_qura].map((cv) => {
              const isSelected = cv.criterion.toLowerCase() === criterion.toLowerCase();
              const selectValue =
                CRITERIA.find((c) => c.toLowerCase() === cv.criterion.toLowerCase()) ?? 'Odeh';
              return (
                <div
                  role="button"
                  tabIndex={0}
                  key={cv.criterion}
                  onClick={() => setCriterion(selectValue)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setCriterion(selectValue);
                    }
                  }}
                  className={`text-start p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-500/50 shadow-sm shadow-amber-500/10'
                      : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <ExplainTerm
                      id={criterionGlossaryId(cv.criterion)}
                      locale={locale}
                      className="font-semibold text-slate-200"
                    >
                      {cv.criterion}
                    </ExplainTerm>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: CATEGORY_HEX[cv.category] }}
                    />
                  </div>
                  <div className="mt-1.5 text-xs font-medium text-amber-200">
                    {getCriterionCategoryLabel(cv.criterion, cv.category, locale)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    <Num>
                      {metricSymbol(cv.criterion)}:{' '}
                      {Number.isFinite(cv.metric) ? cv.metric.toFixed(2) : '—'}
                    </Num>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* High-Resolution Parallelized World Visibility Map */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 overflow-hidden shadow-xl shadow-black/30">
        {/* Map Header */}
        <div className="px-5 py-3 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-amber-400" />
            <span className="font-medium text-slate-200">
              {locale === 'en' ? 'Global Crescent Visibility Map' : 'خريطة رؤية الهلال العالمية'}
            </span>
            <span className="text-slate-500">·</span>
            <span>
              <Num>−180°..+180°, −60°..+60°</Num> · {criterion}
            </span>
          </span>
          <div className="flex items-center gap-2">
            {mapData && (
              <span className="px-2 py-1 rounded-md bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-slate-400">
                <Num>{mapData.width}×{mapData.height} · {mapData.computeMs} ms</Num>
              </span>
            )}
            <button
              onClick={() => void loadWorldMap()}
              disabled={mapLoading}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-medium cursor-pointer disabled:opacity-50"
            >
              {mapLoading
                ? locale === 'en' ? 'Computing 1° Grid...' : 'جاري حساب الشبكة 1°...'
                : locale === 'en' ? 'Refresh Map' : 'تحديث الخريطة'}
            </button>
          </div>
        </div>

        {/* Two-Layer Hi-DPI Canvas Viewport (always LTR so pixel X aligns 1:1 with longitude) */}
        <div className="p-4 bg-slate-950/90">
          <div
            dir="ltr"
            className="relative w-full max-w-5xl mx-auto rounded-xl overflow-hidden border border-slate-800/90 shadow-inner"
            style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
          >
            <canvas
              ref={baseCanvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="block w-full h-full select-none"
            />
            <canvas
              ref={overlayCanvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onMouseMove={handleMapMouseMove}
              onMouseLeave={() => setHover(null)}
              onClick={(e) => void handleMapClick(e)}
              className="absolute inset-0 w-full h-full cursor-crosshair select-none"
            />
            {mapLoading && (
              <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
                <div className="px-4 py-2 rounded-xl bg-slate-900/95 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2 shadow-lg">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  <span>
                    {locale === 'en'
                      ? 'Evaluating 43,200 cells (rayon 1°)...'
                      : 'جاري حساب 43,200 نقطة بدقة 1°...'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Criterion-Specific Dynamic Legend */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300">
            {(CRITERION_LEGEND[criterion.toLowerCase()] ?? CRITERION_LEGEND.odeh).map((tier) => (
              <span key={tier.category} className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/15 shrink-0"
                  style={{ backgroundColor: CATEGORY_HEX[tier.category] }}
                />
                <span>{tier[locale]}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Docked Live Interactive Crosshair Status Bar */}
        <div className="px-5 py-2.5 border-t border-slate-800/80 bg-slate-950/95 flex flex-wrap items-center justify-between gap-3 text-xs">
          {hover ? (
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                <Crosshair className="w-3.5 h-3.5" />
                <Num className="font-mono text-slate-100">
                  {fmtLat(hover.lat)} · {fmtLon(hover.lon)}
                </Num>
              </span>

              <span className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-slate-900 border border-slate-800">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: CATEGORY_HEX[hover.category] }}
                />
                <span className="text-slate-200 font-medium">
                  {getCriterionCategoryLabel(activeCrit, hover.category, locale)}
                </span>
              </span>

              <Num className="font-mono text-amber-200 font-semibold">
                {metricSymbol(activeCrit)} = {hover.metric !== null ? hover.metric.toFixed(2) : '—'}
              </Num>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-slate-400">
              <Crosshair className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {locale === 'en'
                  ? 'Hover over map for live coordinates & visibility metric · Click any location to inspect'
                  : 'حرّك المؤشر على الخريطة لعرض الإحداثيات ومعيار الرؤية · انقر على أي موقع للفحص الدقيق'}
              </span>
            </div>
          )}

          <span className="text-[11px] text-slate-500">
            {locale === 'en' ? 'Natural Earth 110m · Bilinear ISO' : 'خريطة Natural Earth · تنعيم ثنائي'}
          </span>
        </div>

        {/* Click-to-Inspect Pinned Point Card */}
        {pinned && (
          <div className="px-5 py-3.5 border-t border-sky-500/30 bg-sky-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                <MapPin className="w-3.5 h-3.5" />
                <span>{locale === 'en' ? 'Pinned Location Inspection' : 'فحص النقطة المحددة'}</span>
                <Num className="font-mono text-slate-200 bg-slate-900/90 px-2 py-0.5 rounded border border-slate-700/80">
                  {fmtLat(pinned.lat)}, {fmtLon(pinned.lon)} (UTC{Math.round(pinned.lon / 15) >= 0 ? '+' : ''}
                  {Math.round(pinned.lon / 15)})
                </Num>
              </div>
              <button
                onClick={() => setPinned(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 cursor-pointer"
                title={locale === 'en' ? 'Dismiss' : 'إغلاق'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {pinned.loading && (
              <div className="text-xs text-slate-400 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                <span>{locale === 'en' ? 'Computing exact topocentric crescent data...' : 'جاري حساب بيانات الهلال السطحية...'}</span>
              </div>
            )}

            {pinned.error && (
              <div className="text-xs text-rose-300">{pinned.error}</div>
            )}

            {pinned.data && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[11px]">
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400">{waxing ? (locale === 'en' ? 'Sunset / Moonset' : 'الغروب') : (locale === 'en' ? 'Sunrise / Moonrise' : 'الشروق')}</div>
                  <div className="mt-0.5 font-mono text-slate-100">
                    <Num>{fmtLocalHours(pinned.data.sun_event_local_hours)} / {fmtLocalHours(pinned.data.moon_event_local_hours)}</Num>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400">{locale === 'en' ? 'Lag / Age' : 'المكث / العمر'}</div>
                  <div className="mt-0.5 font-mono text-amber-300">
                    <Num>
                      {pinned.data.lag_minutes !== null ? `${pinned.data.lag_minutes.toFixed(1)}m` : '—'} ·{' '}
                      {pinned.data.moon_age_hours !== null ? `${pinned.data.moon_age_hours.toFixed(1)}h` : '—'}
                    </Num>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400">ARCV / DAZ</div>
                  <div className="mt-0.5 font-mono text-slate-100">
                    <Num>{pinned.data.best_time_arcv_deg.toFixed(2)}° / {pinned.data.best_time_daz_deg.toFixed(2)}°</Num>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400">ARCL / W</div>
                  <div className="mt-0.5 font-mono text-slate-100">
                    <Num>{pinned.data.best_time_arcl_deg.toFixed(2)}° / {pinned.data.best_time_width_arcmin.toFixed(2)}′</Num>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400">{locale === 'en' ? 'Odeh (V)' : 'عودة (V)'}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-slate-100">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_HEX[pinned.data.odeh.category] }} />
                    <Num className="font-mono">{Number.isFinite(pinned.data.odeh.metric) ? pinned.data.odeh.metric.toFixed(2) : '—'}</Num>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400">{locale === 'en' ? 'Yallop (q)' : 'يالوب (q)'}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-slate-100">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_HEX[pinned.data.yallop.category] }} />
                    <Num className="font-mono">{Number.isFinite(pinned.data.yallop.metric) ? pinned.data.yallop.metric.toFixed(2) : '—'}</Num>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Criterion Equation Breakdown, Ranges & Geometric Diagrams */}
      {(pinned?.data ?? v) && (
        <CrescentCriterionExplainer
          locale={locale}
          criterion={criterion}
          locationName={
            pinned?.data
              ? `${fmtLat(pinned.lat)}, ${fmtLon(pinned.lon)}`
              : observer.name
          }
          waxing={waxing}
          data={(pinned?.data ?? v)!}
        />
      )}

      {result && (
        <TraceDrawer provenance={result.provenance} trace={result.trace} locale={locale} />
      )}
    </div>
  );
}
