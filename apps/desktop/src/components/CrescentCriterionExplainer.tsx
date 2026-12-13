import { BookOpen, ExternalLink } from 'lucide-react';
import { openExternalUrl } from '../services/zijBridge';
import type { CrescentVisibility, Locale, VisibilityCategory } from '../types/zij';
import type { GlossaryId } from '../data/glossary';
import { ExplainTerm } from './ExplainTerm';
import { Num } from './Num';

interface CrescentCriterionExplainerProps {
  locale: Locale;
  criterion: string;
  locationName: string;
  waxing: boolean;
  frame?: 'topocentric' | 'geocentric';
  data: CrescentVisibility;
}

const CATEGORY_HEX: Record<VisibilityCategory, string> = {
  EasilyNakedEye: '#10b981',
  NakedEyePerfect: '#eab308',
  OpticalOrNakedEye: '#a855f7',
  OpticalAidOnly: '#0ea5e9',
  NotVisible: '#64748b',
  Impossible: '#be123c',
  Unknown: '#64748b',
};

interface RangeRow {
  zone: string;
  range: string;
  category: VisibilityCategory;
  en: string;
  ar: string;
}

function odehArcvMin(w: number): number {
  return -0.1018 * w * w * w + 0.7319 * w * w - 6.3226 * w + 7.1651;
}

function yallopArcvRef(w: number): number {
  return 11.8371 - 6.3226 * w + 0.7319 * w * w - 0.1018 * w * w * w;
}

const SAAO_NAKED_DALT_TABLE: readonly number[] = [
  8.19, 8.18, 8.16, 8.14, 8.10, 8.06, 8.02, 7.96, 7.91, 7.84, 7.77,
  7.70, 7.62, 7.53, 7.44, 7.35, 7.26, 7.16, 7.05, 6.95, 6.84,
  6.73, 6.61, 6.50, 6.38, 6.26, 6.15, 6.03, 5.91, 5.79, 5.67,
  5.55, 5.43, 5.31, 5.19, 5.08, 4.96, 4.85, 4.74, 4.64, 4.53,
  4.43, 4.33,
];

function saaoNaked(daz: number): number {
  const d = Math.abs(daz);
  if (d <= 21.0) {
    const scaled = d * 2.0;
    const idx = Math.min(Math.floor(scaled), SAAO_NAKED_DALT_TABLE.length - 2);
    const frac = scaled - idx;
    return SAAO_NAKED_DALT_TABLE[idx] * (1 - frac) + SAAO_NAKED_DALT_TABLE[idx + 1] * frac;
  }
  return Math.max(2.0, 4.33 - 0.2 * (d - 21.0));
}

function saaoOptical(daz: number): number {
  return saaoNaked(daz) - 1.9;
}

function fmtNum(val: number | null | undefined, digits = 2): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(digits) : '—';
}

function fmtLocalHours(h: number | null): string {
  if (h === null || !Number.isFinite(h)) return '----';
  const totalSec = Math.round((((h % 24) + 24) % 24) * 3600) % 86400;
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function CrescentCriterionExplainer({
  locale,
  criterion,
  locationName,
  waxing,
  frame = 'topocentric',
  data,
}: CrescentCriterionExplainerProps) {
  const c = criterion.toLowerCase();
  const isEn = locale === 'en';
  const isGeo = frame === 'geocentric';

  const arcv = isGeo ? data.geocentric_arcv_deg : data.best_time_arcv_deg;
  const geoArcv = data.geocentric_arcv_deg;
  const daz = isGeo ? data.geocentric_daz_deg : data.best_time_daz_deg;
  const arcl = isGeo ? data.geocentric_arcl_deg : data.best_time_arcl_deg;
  const w = isGeo ? data.geocentric_width_arcmin : data.best_time_width_arcmin;
  const sd = isGeo ? data.geocentric_moon_sd_arcmin : data.moon_sd_arcmin;
  const sunsetMoonAlt = isGeo ? data.geocentric_sunset_moon_alt_deg : data.sunset_moon_alt_deg;
  const sunsetArcl = isGeo ? data.geocentric_sunset_arcl_deg : data.sunset_arcl_deg;
  const sunsetDalt = isGeo ? data.geocentric_sunset_dalt_deg : data.sunset_dalt_deg;
  const sunsetDaz = isGeo ? data.geocentric_sunset_daz_deg : data.sunset_daz_deg;
  const lag = data.lag_minutes;
  const age = isGeo ? data.moon_age_hours : (data.topocentric_moon_age_hours ?? data.moon_age_hours);

  // Yallop (1997) is always defined with geocentric ARCV + topocentric W'
  const activeVerdict =
    c === 'yallop'
      ? (isGeo ? data.geocentric_yallop : data.yallop)
      : c === 'saao'
        ? (isGeo ? data.geocentric_saao : data.saao)
        : c === 'mabims'
          ? (isGeo ? data.geocentric_mabims : data.mabims)
          : c === 'ummalqura'
            ? data.umm_al_qura
            : (isGeo ? data.geocentric_odeh : data.odeh);

  const critGlossaryId: GlossaryId =
    c === 'yallop'
      ? 'yallop_criterion'
      : c === 'saao'
        ? 'saao_criterion'
        : c === 'mabims'
          ? 'mabims_criterion'
          : c === 'ummalqura'
            ? 'umm_al_qura_criterion'
            : 'odeh_criterion';

  // Paper link & header metadata per criterion
  const meta =
    c === 'yallop'
      ? {
          titleEn: 'Yallop (1997) Crescent Visibility Criterion',
          titleAr: 'معيار برنارد يالوب (1997) لرؤية الهلال',
          descEn:
            'Published in HMNAO Technical Note 69 (295 observations). Computes the dimensionless q-parameter at Best Time from topocentric Arc of Vision (ARCV) and Crescent Width (W) to classify visibility into Zones A through F.',
          descAr:
            'نُشر في المذكرة التقنية NAO TN 69 (بناءً على 295 رصداً). يحسب المعامل q عند أفضل وقت للرصد بدلالة قوس الرؤية السطحي (ARCV) وسمك الهلال (W) لتصنيف الرؤية إلى الفئات A–F.',
          pdfUrl: 'https://astronomycenter.net/pdf/yallop_1997.pdf',
          pdfLabelEn: 'Yallop (1997) PDF',
          pdfLabelAr: 'ورقة يالوب PDF',
        }
      : c === 'saao'
        ? {
            titleEn: 'SAAO (Caldwell & Laney 2001) Criterion',
            titleAr: 'معيار مرصد جنوب أفريقيا (كالدويل ولاني — SAAO 2001)',
            descEn:
              'Empirical South African Astronomical Observatory criterion (Caldwell & Laney 2001, Table 1) comparing apparent refracted lunar lower-limb altitude at sunset (DALT) against Relative Azimuth (DAZ = |Az☾ − Az☉|); optical aid shifts the curve downward by 1.90°.',
            descAr:
              'معيار تجريبي من مرصد جنوب أفريقيا (كالدويل ولاني 2001، الجدول 1) يقارن الارتفاع الظاهري للحافة السفلى للقمر عند الغروب بعد تصحيح الانكسار الجوي (DALT) بفرق السمت (DAZ)؛ ويخفض الرصد البصري العتبة بمقدار 1.90°.',
            pdfUrl: 'https://astronomycenter.net/pdf/saao_2001.pdf',
            pdfLabelEn: 'Caldwell & Laney (2001) SAAO Paper (PDF)',
            pdfLabelAr: 'بحث كالدويل ولاني (SAAO 2001) PDF',
          }
        : c === 'mabims'
          ? {
              titleEn: 'Neo-MABIMS (2021) Regional Criterion',
              titleAr: 'معيار مابيمس الجديد (Neo-MABIMS 2021)',
              descEn:
                'Adopted by Brunei, Indonesia, Malaysia, and Singapore. A binary physical threshold requiring Moon altitude ≥ 3.0° and Sun–Moon elongation (ARCL) ≥ 6.4° simultaneously.',
              descAr:
                'المعيار الرسمي المعتمد في بروناي وإندونيسيا وماليزيا وسنغافورة. يشترط تحقق حدين معاً: ارتفاع القمر ≥ 3.0° والاستطالة (ARCL) ≥ 6.4°.',
              pdfUrl: 'https://astronomycenter.net/pdf/djamaluddin_2001_in.pdf',
              pdfLabelEn: 'MABIMS Study PDF',
              pdfLabelAr: 'دراسة مابيمس PDF',
            }
          : c === 'ummalqura'
            ? {
                titleEn: 'Umm al-Qura Astronomical Calendar Rule',
                titleAr: 'قاعدة تقويم أم القرى الفلكي',
                descEn:
                  'A binary civil/calendar rule (not a naked-eye visibility model): the new lunar month begins if geocentric conjunction occurs before sunset and the Moon sets after the Sun (Lag > 0 min).',
                descAr:
                  'قاعدة تقويمية ثنائية (وليست معياراً للرؤية البصرية): يبدأ الشهر الهجري إذا حدث الاقتران المركزي قبل غروب الشمس وغرب القمر بعد غروب الشمس (المكث > 0 دقيقة).',
                pdfUrl: 'https://astronomycenter.net/pdf/khan_2001.pdf',
                pdfLabelEn: 'Umm al-Qura Study PDF',
                pdfLabelAr: 'دراسة أم القرى PDF',
              }
            : {
                titleEn: 'Odeh (2004) Crescent Visibility Criterion',
                titleAr: 'معيار محمد عودة (2004) لرؤية الهلال',
                descEn:
                  'Built by Mohammad Odeh (IAC) from 737 historical & modern crescent observations. Evaluates a continuous V-value at Best Time (Sunset + 4/9 Lag) by subtracting the minimum required Arc of Vision ARCV_min(W)—a cubic function of topocentric crescent width W—from the actual topocentric ARCV.',
                descAr:
                  'طوّره محمد شوكت عودة (مركز الفلك الدولي) استناداً إلى 737 رصداً تاريخياً وحديثاً للهلال. يحسب القيمة V عند أفضل وقت للرصد (الغروب + 4/9 المكث) بطرح الحد الأدنى المطلوب لقوس الرؤية ARCV_min(W) — وهو دالة تكعيبية في سمك الهلال W — من قوس الرؤية السطحي الفعلي ARCV.',
                pdfUrl: 'https://astronomycenter.net/pdf/2006_cri.pdf',
                pdfLabelEn: 'Odeh (2004/2006) PDF',
                pdfLabelAr: 'ورقة عودة PDF',
              };

  // Threshold range tables
  const rangeRows: RangeRow[] =
    c === 'yallop'
      ? [
          {
            zone: 'A',
            range: 'q > +0.216',
            category: 'EasilyNakedEye',
            en: 'Easily visible to the naked eye',
            ar: 'يُرى بسهولة بالعين المجردة',
          },
          {
            zone: 'B',
            range: '−0.014 < q ≤ +0.216',
            category: 'NakedEyePerfect',
            en: 'Visible under perfect atmospheric conditions',
            ar: 'يُرى بالعين المجردة في ظروف جوية مثالية',
          },
          {
            zone: 'C',
            range: '−0.160 < q ≤ −0.014',
            category: 'OpticalOrNakedEye',
            en: 'May need optical aid first to locate crescent',
            ar: 'قد يحتاج أداة بصرية أولاً لتحديد موقعه',
          },
          {
            zone: 'D',
            range: '−0.232 < q ≤ −0.160',
            category: 'OpticalAidOnly',
            en: 'Will need optical aid (binoculars / telescope)',
            ar: 'يُرى بالتلسكوب أو المنظار فقط',
          },
          {
            zone: 'E',
            range: 'q ≤ −0.232',
            category: 'NotVisible',
            en: 'Not visible with a telescope (below contrast limit)',
            ar: 'غير مرئي حتى بالتلسكوب (دون حد التباين)',
          },
          {
            zone: 'F',
            range: 'Lag ≤ 0 / Conj > Set',
            category: 'Impossible',
            en: 'Impossible (Moon sets before Sun or not yet born)',
            ar: 'مستحيل (غروب القمر قبل الشمس أو قبل الاقتران)',
          },
        ]
      : c === 'saao'
        ? [
            {
              zone: 'A',
              range: 'DALT ≥ DALT_naked(DAZ)',
              category: 'EasilyNakedEye',
              en: 'Possible naked-eye sighting (Table 1, 8.19° → 4.33°)',
              ar: 'ممكن الرؤية بالعين المجردة (جدول 1: 8.19° ← 4.33°)',
            },
            {
              zone: 'B',
              range: 'DALT ≥ DALT_naked − 1.90°',
              category: 'OpticalAidOnly',
              en: 'Improbable by naked eye; optical aid may succeed',
              ar: 'مستبعد بالعين المجردة؛ قد يُرى بالتلسكوب',
            },
            {
              zone: 'C',
              range: 'DALT < DALT_naked − 1.90°',
              category: 'NotVisible',
              en: 'Not visible even with optical aid',
              ar: 'غير مرئي حتى بالتلسكوب',
            },
            {
              zone: '—',
              range: 'Lag ≤ 0 / Conj > Set',
              category: 'Impossible',
              en: 'Impossible (Moon sets before Sun or before conjunction)',
              ar: 'مستحيل (غروب القمر قبل الشمس أو قبل الاقتران)',
            },
          ]
        : c === 'mabims'
          ? [
              {
                zone: '✓',
                range: 'Alt ≥ 3.0° & ARCL ≥ 6.4°',
                category: 'EasilyNakedEye',
                en: 'Criterion Met — new lunar month confirmed (Neo-MABIMS)',
                ar: 'مستوفٍ لمعيار مابيمس — يدخل الشهر القمري الجديد',
              },
              {
                zone: '✗',
                range: 'Alt < 3.0° or ARCL < 6.4°',
                category: 'NotVisible',
                en: 'Criterion Not Met — crescent below Neo-MABIMS thresholds',
                ar: 'غير مستوفٍ للمعيار — القمر دون حدود مابيمس',
              },
              {
                zone: '—',
                range: 'Lag ≤ 0 / Conj > Set',
                category: 'Impossible',
                en: 'Impossible (Moon sets before Sun or before conjunction)',
                ar: 'مستحيل (غروب القمر قبل الشمس أو قبل الاقتران)',
              },
            ]
          : c === 'ummalqura'
            ? [
                {
                  zone: '✓',
                  range: 'Age > 0 h & Lag > 0 min',
                  category: 'EasilyNakedEye',
                  en: 'Criterion Met (Calendar) — conjunction before sunset & Moon sets after Sun',
                  ar: 'مستوفٍ لمعيار أم القرى — حدث الاقتران قبل الغروب ومكث القمر بعد الشمس',
                },
                {
                  zone: '✗',
                  range: 'Age ≤ 0 h or Lag ≤ 0 min',
                  category: 'Impossible',
                  en: 'Not Met / Impossible — conjunction after sunset or Moon sets before Sun',
                  ar: 'غير مستوفٍ — الاقتران بعد الغروب أو القمر يغرب قبل الشمس',
                },
              ]
            : [
                {
                  zone: 'A',
                  range: 'V ≥ +5.65',
                  category: 'EasilyNakedEye',
                  en: 'Crescent is visible by naked eye easily',
                  ar: 'يُرى الهلال بسهولة بالعين المجردة',
                },
                {
                  zone: 'B',
                  range: '+2.00 ≤ V < +5.65',
                  category: 'OpticalOrNakedEye',
                  en: 'Visible by optical aid; may be seen by naked eye in clear skies',
                  ar: 'يُرى بالتلسكوب، ويمكن رؤيته بالعين المجردة في سماء صافية',
                },
                {
                  zone: 'C',
                  range: '−0.97 ≤ V < +2.00',
                  category: 'OpticalAidOnly',
                  en: 'Visible by optical aid (telescope / binoculars) only',
                  ar: 'يُرى بالتلسكوب أو المنظار فقط ولا يُرى بالعين المجردة',
                },
                {
                  zone: 'D',
                  range: 'V < −0.97',
                  category: 'NotVisible',
                  en: 'Not visible even with optical aid (too faint / thin)',
                  ar: 'غير مرئي حتى بالتلسكوب (نحيل جداً وخافت)',
                },
                {
                  zone: '—',
                  range: 'Lag ≤ 0 / Conj > Set',
                  category: 'Impossible',
                  en: 'Impossible (Moon sets before Sun or conjunction has not occurred)',
                  ar: 'مستحيل (القمر يغرب قبل الشمس أو لم يحدث الاقتران بعد)',
                },
              ];

  // Live equation terms for the selected place
  const odehMinVal = odehArcvMin(w);
  const yallopRefVal = yallopArcvRef(w);
  const saaoNakedVal = saaoNaked(sunsetDaz);
  const saaoOptVal = saaoOptical(sunsetDaz);

  // Build SVG plot coordinates for the criterion curve (280 x 155 viewport)
  const plotW = 280;
  const plotH = 155;
  const padL = 34;
  const padR = 12;
  const padT = 12;
  const padB = 26;
  const innerW = plotW - padL - padR;
  const innerH = plotH - padT - padB;

  const isWPlot = c === 'odeh' || c === 'yallop';
  const isSaaoPlot = c === 'saao';

  // Map (W in [0, 1.5], ARCV in [0, 16]) or (DAZ in [0, 22], ARCV in [0, 16])
  const xMax = isWPlot ? 1.5 : isSaaoPlot ? 22 : 14;
  const yMax = 16;
  const toPlotX = (val: number) => padL + (Math.max(0, Math.min(xMax, val)) / xMax) * innerW;
  const toPlotY = (val: number) => padT + innerH - (Math.max(0, Math.min(yMax, val)) / yMax) * innerH;

  const buildCurvePath = (fn: (x: number) => number, steps = 40): string => {
    const pts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const xv = (i / steps) * xMax;
      const yv = fn(xv);
      pts.push(`${i === 0 ? 'M' : 'L'}${toPlotX(xv).toFixed(1)},${toPlotY(yv).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  // Current place dot on curve
  const pointXVal = isWPlot ? w : isSaaoPlot ? sunsetDaz : sunsetArcl;
  const pointYVal = c === 'yallop' ? geoArcv : isWPlot ? arcv : isSaaoPlot ? sunsetDalt : sunsetMoonAlt;
  const hasValidPlotPoint =
    activeVerdict.category !== 'Unknown' && Number.isFinite(pointXVal) && Number.isFinite(pointYVal);
  const dotX = toPlotX(Number.isFinite(pointXVal) ? pointXVal : 0);
  const dotY = toPlotY(Number.isFinite(pointYVal) ? pointYVal : 0);

  // Horizon geometry diagram: zoomed-in auto-scaled right triangle so labels never overlap
  const geomW = 290;
  const geomH = 180;
  const geomSunX = 68;
  const geomSunY = 142;
  const geomHorizonY = 112;
  const aspect = Math.max(0.45, Math.min(2.0, (Math.abs(daz) + 1.0) / (Math.max(0.5, Math.abs(arcv)) + 1.0)));
  const triDy = Math.round(Math.max(72, Math.min(96, 86 / Math.sqrt(aspect))));
  const triDx = Math.round(Math.max(88, Math.min(138, triDy * aspect)));
  const geomMoonX = geomSunX + triDx;
  const geomMoonY = geomSunY - triDy;
  const midHypX = (geomSunX + geomMoonX) / 2;
  const midHypY = (geomSunY + geomMoonY) / 2;

  return (
    <div className="rounded-2xl border border-amber-500/25 bg-slate-900/70 overflow-hidden shadow-lg shadow-black/25">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-800/80 bg-gradient-to-r from-amber-500/10 via-slate-900/50 to-transparent flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-amber-200">
              {isEn ? meta.titleEn : meta.titleAr}
            </h3>
            <p className="text-[11px] text-slate-400">
              {isEn ? 'Live equation breakdown & geometric guide for ' : 'شرح المعادلة والقيم الحية والرسم الهندسي لموقع '}
              <span className="text-slate-200 font-medium">{locationName}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void openExternalUrl(meta.pdfUrl)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-500/40 text-[11px] text-slate-200 hover:text-amber-200 transition-colors cursor-pointer"
        >
          <span
            dir="ltr"
            className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30"
          >
            PDF
          </span>
          <span>{isEn ? meta.pdfLabelEn : meta.pdfLabelAr}</span>
          <ExternalLink className="w-3 h-3 text-slate-400" />
        </button>
      </div>

      {/* Body */}
      <div className="p-5 space-y-5">
        <p className="text-xs leading-relaxed text-slate-300">{isEn ? meta.descEn : meta.descAr}</p>

        {/* ROW 1: Live Equation & Threshold Ranges (full-width, side-by-side on large screens) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Formula + Live Substitution Box */}
          <div className="lg:col-span-6 rounded-xl bg-slate-950/80 border border-slate-800/90 p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="uppercase tracking-wider font-semibold text-slate-400">
                {isEn ? 'Equation & Live Values at Selected Place' : 'المعادلة والتعويض الحي للموقع المحدد'}
              </span>
              <span className="text-slate-400">
                {isEn ? 'Best Time' : 'أفضل وقت'}:{' '}
                <Num className="font-mono text-amber-300">{fmtLocalHours(data.best_time_local_hours)}</Num>
              </span>
            </div>

            {/* Criterion Equation */}
            <div
              dir="ltr"
              style={{ unicodeBidi: 'isolate' }}
              className="px-3 py-2.5 rounded-lg bg-slate-900/95 border border-slate-800 font-mono text-[11px] text-amber-200/95 space-y-1 overflow-x-auto"
            >
              {c === 'odeh' && (
                <>
                  <div>V = ARCV − ARCV_min(W)</div>
                  <div className="text-slate-400">
                    ARCV_min(W) = −0.1018·W³ + 0.7319·W² − 6.3226·W + 7.1651
                  </div>
                  <div className="pt-1 border-t border-slate-800 text-emerald-300">
                    V = {fmtNum(arcv)}° − {fmtNum(odehMinVal)}° ={' '}
                    <span className="font-bold text-amber-300">{fmtNum(activeVerdict.metric)}°</span>
                  </div>
                </>
              )}
              {c === 'yallop' && (
                <>
                  <div>q = [ARCV_geo − ARCV_ref(W′)] / 10</div>
                  <div className="text-slate-400">
                    ARCV_ref(W′) = 11.8371 − 6.3226·W′ + 0.7319·W′² − 0.1018·W′³
                  </div>
                  <div className="pt-1 border-t border-slate-800 text-emerald-300">
                    q = ({fmtNum(geoArcv)}° − {fmtNum(yallopRefVal)}°) / 10 ={' '}
                    <span className="font-bold text-amber-300">{fmtNum(activeVerdict.metric, 3)}</span>
                  </div>
                </>
              )}
              {c === 'saao' && (
                <>
                  <div>DALT = h_app,☾(Sunset) − SD  |  DALT_opt(DAZ) = DALT_naked(DAZ) − 1.90°</div>
                  <div className="pt-1 border-t border-slate-800 text-emerald-300">
                    DALT = {fmtNum(sunsetDalt)}° (DAZ {fmtNum(sunsetDaz)}°) vs. Naked {fmtNum(saaoNakedVal)}° / Opt {fmtNum(saaoOptVal)}° (Δ ={' '}
                    <span className="font-bold text-amber-300">{fmtNum(activeVerdict.metric)}°</span>)
                  </div>
                </>
              )}
              {c === 'mabims' && (
                <>
                  <div>Pass at Sunset ⇔ (Moon Alt ≥ 3.0°) AND (ARCL ≥ 6.4°)</div>
                  <div className="pt-1 border-t border-slate-800 text-emerald-300">
                    Sunset Alt = {fmtNum(sunsetMoonAlt)}° ({sunsetMoonAlt >= 3 ? '✓' : '✗'}) · Sunset ARCL = {fmtNum(sunsetArcl)}° ({sunsetArcl >= 6.4 ? '✓' : '✗'}) · margin ={' '}
                    <span className="font-bold text-amber-300">{fmtNum(activeVerdict.metric)}°</span>
                  </div>
                </>
              )}
              {c === 'ummalqura' && (
                <>
                  <div>Pass ⇔ (Moon Age &gt; 0 h at Sunset) AND (Lag &gt; 0 min)</div>
                  <div className="pt-1 border-t border-slate-800 text-emerald-300">
                    Age = {age !== null ? `${age.toFixed(2)} h` : '—'} · Lag ={' '}
                    <span className="font-bold text-amber-300">
                      {lag !== null ? `${lag.toFixed(2)} min` : '—'}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Coefficient / Variable Cards for Selected Place */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <div className="text-sky-300 font-semibold font-mono">
                  {isSaaoPlot ? 'DALT (@Set)' : 'ARCV'}
                </div>
                <div className="font-mono text-sm text-slate-100 mt-0.5">
                  <Num>{fmtNum(isSaaoPlot ? sunsetDalt : arcv)}°</Num>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {isSaaoPlot
                    ? isEn ? 'Lower-limb alt @ Set' : 'الحافة السفلى عند الغروب'
                    : isEn ? 'Moon−Sun altitude' : 'قوس الرؤية'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <div className="text-amber-300 font-semibold font-mono">W (SD)</div>
                <div className="font-mono text-sm text-slate-100 mt-0.5">
                  <Num>{w.toFixed(3)}′</Num>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {isEn ? `Width (SD ${sd.toFixed(1)}′)` : `السمك (SD ${sd.toFixed(1)}′)`}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <div className="text-purple-300 font-semibold font-mono">DAZ</div>
                <div className="font-mono text-sm text-slate-100 mt-0.5">
                  <Num>{daz.toFixed(2)}°</Num>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {isEn ? 'Relative azimuth' : 'فرق السمت الأفقي'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <div className="text-emerald-300 font-semibold font-mono">ARCL (ψ)</div>
                <div className="font-mono text-sm text-slate-100 mt-0.5">
                  <Num>{arcl.toFixed(2)}°</Num>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {isEn ? 'Elongation' : 'الاستطالة'}
                </div>
              </div>
            </div>
          </div>

          {/* Range Meaning Table */}
          <div className="lg:col-span-6 rounded-xl bg-slate-950/80 border border-slate-800/90 overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 border-b border-slate-800/80 text-[11px] uppercase tracking-wider font-semibold text-slate-400">
              {isEn ? 'Criterion Threshold Ranges & Meaning' : 'نطاقات المعيار ومعنى كل فئة'}
            </div>
            <div className="divide-y divide-slate-800/60 text-xs flex-1">
              {rangeRows.map((row) => {
                const isActive = activeVerdict.category === row.category;
                return (
                  <div
                    key={row.zone + row.category}
                    className={`px-4 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                      isActive ? 'bg-amber-500/12 border-s-2 border-amber-400' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CATEGORY_HEX[row.category] }}
                      />
                      <span className="font-mono text-[11px] font-semibold text-slate-300 w-4 text-center shrink-0">
                        {row.zone}
                      </span>
                      <Num className="font-mono text-[11px] text-amber-200/95 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 shrink-0">
                        {row.range}
                      </Num>
                      <span className={`text-[11px] ${isActive ? 'text-slate-100 font-medium' : 'text-slate-400'}`}>
                        {isEn ? row.en : row.ar}
                      </span>
                    </div>
                    {isActive && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-semibold text-amber-200 shrink-0">
                        {isEn ? 'Selected Place' : 'الموقع الحالي'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ROW 2: Full-Width Geometric Diagrams & Live Decision Curve */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Diagram 1: Zoomed Horizon Geometry (ARCV, DAZ, ARCL) + Crescent Width W */}
          <div className="lg:col-span-7 rounded-xl bg-slate-950/85 border border-slate-800/90 p-4">
            <div className="text-xs font-semibold text-slate-200 mb-3 flex items-center justify-between">
              <span className="flex flex-wrap items-center gap-1.5">
                <span>
                  {isEn
                    ? 'Geometric Meaning of ARCV, DAZ, ARCL & Crescent Width (W)'
                    : 'المعنى الهندسي لقوس الرؤية (ARCV) وفرق السمت (DAZ) والسمك (W)'}
                </span>
                <ExplainTerm id="topocentric_vs_geocentric" locale={locale} className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700/70 text-amber-300">
                  {isGeo
                    ? (isEn ? 'Geocentric' : 'مركزي')
                    : (isEn ? 'Topocentric' : 'سطحي')}
                </ExplainTerm>
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {waxing ? 'W Horizon' : 'E Horizon'}
              </span>
            </div>

            <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
              {/* Left SVG: Zoomed-in Horizon Right-Triangle Geometry */}
              <svg
                viewBox={`0 0 ${geomW} ${geomH}`}
                className="sm:col-span-8 w-full h-auto rounded-lg bg-slate-900/75 border border-slate-800/70"
              >
                <defs>
                  <linearGradient id="twilightGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#020617" />
                    <stop offset="68%" stopColor="#0f172a" />
                    <stop offset="100%" stopColor="#451a03" stopOpacity="0.65" />
                  </linearGradient>
                </defs>
                <rect x="0" y="0" width={geomW} height={geomHorizonY} fill="url(#twilightGrad)" />
                <rect x="0" y={geomHorizonY} width={geomW} height={geomH - geomHorizonY} fill="#020617" />

                {/* Horizon line */}
                <line
                  x1="10"
                  y1={geomHorizonY}
                  x2={geomW - 10}
                  y2={geomHorizonY}
                  stroke="#64748b"
                  strokeWidth="1.2"
                  strokeDasharray="5 3"
                />
                <rect x="10" y={geomHorizonY - 16} width="72" height="13" rx="3" fill="rgba(2,6,23,0.75)" />
                <text x="14" y={geomHorizonY - 7} fill="#94a3b8" fontSize="8.5" fontFamily="monospace">
                  Horizon (0°)
                </text>

                {/* Right-angle marker at (geomMoonX, geomSunY) */}
                <path
                  d={`M ${geomMoonX - 9} ${geomSunY} L ${geomMoonX - 9} ${geomSunY - 9} L ${geomMoonX} ${geomSunY - 9}`}
                  fill="none"
                  stroke="rgba(148,163,184,0.55)"
                  strokeWidth="1"
                />

                {/* DAZ horizontal leg */}
                <line
                  x1={geomSunX}
                  y1={geomSunY}
                  x2={geomMoonX}
                  y2={geomSunY}
                  stroke="#c084fc"
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                />
                <rect
                  x={(geomSunX + geomMoonX) / 2 - 42}
                  y={geomSunY + 7}
                  width="84"
                  height="16"
                  rx="4"
                  fill="rgba(2,6,23,0.88)"
                  stroke="rgba(192,132,252,0.35)"
                  strokeWidth="0.7"
                />
                <text
                  x={(geomSunX + geomMoonX) / 2}
                  y={geomSunY + 18}
                  fill="#e9d5ff"
                  fontSize="9.5"
                  fontFamily="monospace"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  DAZ {daz.toFixed(2)}°
                </text>

                {/* ARCV vertical leg */}
                <line
                  x1={geomMoonX}
                  y1={geomSunY}
                  x2={geomMoonX}
                  y2={geomMoonY}
                  stroke="#38bdf8"
                  strokeWidth="2"
                />
                <rect
                  x={Math.min(geomW - 82, geomMoonX + 8)}
                  y={(geomSunY + geomMoonY) / 2 - 14}
                  width="74"
                  height="28"
                  rx="4"
                  fill="rgba(2,6,23,0.88)"
                  stroke="rgba(56,189,248,0.4)"
                  strokeWidth="0.7"
                />
                <text
                  x={Math.min(geomW - 45, geomMoonX + 45)}
                  y={(geomSunY + geomMoonY) / 2 - 2}
                  fill="#7dd3fc"
                  fontSize="9.5"
                  fontFamily="monospace"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  ARCV
                </text>
                <text
                  x={Math.min(geomW - 45, geomMoonX + 45)}
                  y={(geomSunY + geomMoonY) / 2 + 10}
                  fill="#e0f2fe"
                  fontSize="9.5"
                  fontFamily="monospace"
                  textAnchor="middle"
                >
                  {arcv.toFixed(2)}°
                </text>

                {/* ARCL hypotenuse */}
                <line
                  x1={geomSunX}
                  y1={geomSunY}
                  x2={geomMoonX}
                  y2={geomMoonY}
                  stroke="#34d399"
                  strokeWidth="2"
                />
                <rect
                  x={midHypX - 58}
                  y={midHypY - 24}
                  width="82"
                  height="16"
                  rx="4"
                  fill="rgba(2,6,23,0.9)"
                  stroke="rgba(52,211,153,0.4)"
                  strokeWidth="0.7"
                />
                <text
                  x={midHypX - 17}
                  y={midHypY - 13}
                  fill="#6ee7b7"
                  fontSize="9.5"
                  fontFamily="monospace"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  ARCL {arcl.toFixed(2)}°
                </text>

                {/* Sun below horizon */}
                <circle cx={geomSunX} cy={geomSunY} r="9" fill="#f59e0b" fillOpacity="0.22" />
                <circle cx={geomSunX} cy={geomSunY} r="6.5" fill="#f59e0b" stroke="#fde68a" strokeWidth="1.2" />
                <text x={geomSunX - 14} y={geomSunY + 4} fill="#fcd34d" fontSize="9.5" fontFamily="monospace" textAnchor="end">
                  Sun ☉
                </text>

                {/* Moon crescent above horizon */}
                <circle cx={geomMoonX} cy={geomMoonY} r="8" fill="#1e293b" stroke="#94a3b8" strokeWidth="1" />
                <path
                  d={`M ${geomMoonX} ${geomMoonY - 8} A 8 8 0 0 0 ${geomMoonX} ${geomMoonY + 8} A 5 8 0 0 1 ${geomMoonX} ${geomMoonY - 8} Z`}
                  fill="#fef08a"
                />
                <text
                  x={geomMoonX}
                  y={geomMoonY - 13}
                  fill="#fef08a"
                  fontSize="9.5"
                  fontFamily="monospace"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  Moon ☾
                </text>
              </svg>

              {/* Right SVG: Crescent Width W & Semi-Diameter SD */}
              <svg
                viewBox="0 0 150 180"
                className="sm:col-span-4 w-full h-auto rounded-lg bg-slate-900/75 border border-slate-800/70"
              >
                <text x="75" y="18" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace" fontWeight="600" textAnchor="middle">
                  Crescent Width (W)
                </text>
                {/* Full lunar disk */}
                <circle cx="75" cy="84" r="40" fill="#0f172a" stroke="#475569" strokeWidth="1.2" />
                {/* Illuminated crescent limb */}
                <path
                  d="M 75 44 A 40 40 0 0 0 75 124 A 25 40 0 0 1 75 44 Z"
                  fill="#fbbf24"
                  fillOpacity="0.9"
                />
                {/* SD radius line */}
                <line x1="75" y1="84" x2="115" y2="84" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="3 2" />
                <circle cx="75" cy="84" r="2.2" fill="#cbd5e1" />
                <text x="95" y="77" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace" textAnchor="middle">
                  SD
                </text>

                {/* W bracket */}
                <line x1="35" y1="84" x2="50" y2="84" stroke="#38bdf8" strokeWidth="2.4" />
                <line x1="35" y1="78" x2="35" y2="90" stroke="#38bdf8" strokeWidth="1.4" />
                <line x1="50" y1="78" x2="50" y2="90" stroke="#38bdf8" strokeWidth="1.4" />
                <text x="75" y="148" fill="#7dd3fc" fontSize="10" fontFamily="monospace" fontWeight="600" textAnchor="middle">
                  W = {w.toFixed(3)}′
                </text>
                <text x="75" y="165" fill="#94a3b8" fontSize="8.5" fontFamily="monospace" textAnchor="middle">
                  W = SD·(1 − cos ψ)
                </text>
              </svg>
            </div>

            {/* Interactive (i) glossary bar for every geometric parameter */}
            <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-300">
              <ExplainTerm id="arcv" locale={locale}>
                {isEn ? 'ARCV' : 'قوس الرؤية (ARCV)'}
              </ExplainTerm>
              <ExplainTerm id="daz" locale={locale}>
                {isEn ? 'DAZ' : 'فرق السمت (DAZ)'}
              </ExplainTerm>
              <ExplainTerm id="elongation" locale={locale}>
                {isEn ? 'ARCL (Elongation)' : 'الاستطالة (ARCL)'}
              </ExplainTerm>
              <ExplainTerm id="crescent_width" locale={locale}>
                {isEn ? 'Width (W)' : 'السمك (W)'}
              </ExplainTerm>
              <ExplainTerm id="lunar_semi_diameter" locale={locale}>
                {isEn ? `SD (${sd.toFixed(2)}′)` : `نصف القطر SD (${sd.toFixed(2)}′)`}
              </ExplainTerm>
              <ExplainTerm id="sunset_moonset_lag" locale={locale}>
                {isEn ? 'Best Time & Lag' : 'المكث وأفضل وقت'}
              </ExplainTerm>
            </div>
          </div>

          {/* Diagram 2: Live Criterion Decision Curve with Selected Place Plotted */}
          <div className="lg:col-span-5 rounded-xl bg-slate-950/85 border border-slate-800/90 p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-slate-200 mb-3 flex flex-wrap items-center justify-between gap-2">
              <ExplainTerm id={critGlossaryId} locale={locale} className="font-semibold text-slate-200">
                {isWPlot
                  ? isEn
                    ? `${criterion} Curve: ARCV vs. Width (W)`
                    : `منحنى ${criterion}: قوس الرؤية مقابل السمك (W)`
                  : isSaaoPlot
                    ? isEn
                      ? 'SAAO (2001): Sunset DALT vs. DAZ'
                      : 'منحنى SAAO (2001): ارتفاع الحافة السفلى مقابل فرق السمت'
                    : isEn
                      ? 'Threshold Plane: Alt vs. ARCL'
                      : 'مستوى العتبة: الارتفاع مقابل الاستطالة'}
              </ExplainTerm>
              <span className="text-[11px] text-amber-300 font-mono">
                <Num>● {locationName}</Num>
              </span>
            </div>

            <div dir="ltr">
              <svg
                viewBox={`0 0 ${plotW} ${plotH}`}
                className="w-full h-auto rounded-lg bg-slate-900/75 border border-slate-800/70"
              >
                {/* Grid lines */}
                {[4, 8, 12, 16].map((yv) => (
                  <g key={yv}>
                    <line
                      x1={padL}
                      y1={toPlotY(yv)}
                      x2={plotW - padR}
                      y2={toPlotY(yv)}
                      stroke="rgba(148,163,184,0.12)"
                      strokeWidth="0.8"
                    />
                    <text
                      x={padL - 4}
                      y={toPlotY(yv) + 3}
                      fill="#64748b"
                      fontSize="7.5"
                      fontFamily="monospace"
                      textAnchor="end"
                    >
                      {yv}°
                    </text>
                  </g>
                ))}

                {/* Axes */}
                <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#475569" strokeWidth="1" />
                <line
                  x1={padL}
                  y1={padT + innerH}
                  x2={plotW - padR}
                  y2={padT + innerH}
                  stroke="#475569"
                  strokeWidth="1"
                />

                {/* Criterion-Specific Threshold Curves */}
                {c === 'odeh' && (
                  <>
                    <path
                      d={buildCurvePath((x) => odehArcvMin(x) + 5.65)}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="1.6"
                    />
                    <path
                      d={buildCurvePath((x) => odehArcvMin(x) + 2.0)}
                      fill="none"
                      stroke="#a855f7"
                      strokeWidth="1.4"
                    />
                    <path
                      d={buildCurvePath((x) => odehArcvMin(x) - 0.97)}
                      fill="none"
                      stroke="#0ea5e9"
                      strokeWidth="1.4"
                    />
                    <text x={plotW - 14} y={toPlotY(odehArcvMin(1.3) + 5.65) - 3} fill="#34d399" fontSize="7.5" fontFamily="monospace" textAnchor="end">
                      V = 5.65 (A)
                    </text>
                    <text x={plotW - 14} y={toPlotY(odehArcvMin(1.3) + 2.0) - 3} fill="#c084fc" fontSize="7.5" fontFamily="monospace" textAnchor="end">
                      V = 2.0 (B)
                    </text>
                    <text x={plotW - 14} y={toPlotY(odehArcvMin(1.3) - 0.97) + 8} fill="#38bdf8" fontSize="7.5" fontFamily="monospace" textAnchor="end">
                      V = −0.97 (C)
                    </text>
                  </>
                )}

                {c === 'yallop' && (
                  <>
                    <path d={buildCurvePath((x) => yallopArcvRef(x) + 2.16)} fill="none" stroke="#10b981" strokeWidth="1.5" />
                    <path d={buildCurvePath((x) => yallopArcvRef(x) - 0.14)} fill="none" stroke="#eab308" strokeWidth="1.3" />
                    <path d={buildCurvePath((x) => yallopArcvRef(x) - 1.6)} fill="none" stroke="#a855f7" strokeWidth="1.3" />
                    <path d={buildCurvePath((x) => yallopArcvRef(x) - 2.32)} fill="none" stroke="#0ea5e9" strokeWidth="1.3" />
                    <text x={plotW - 14} y={toPlotY(yallopArcvRef(1.3) + 2.16) - 3} fill="#34d399" fontSize="7" fontFamily="monospace" textAnchor="end">
                      q = +0.216 (A)
                    </text>
                    <text x={plotW - 14} y={toPlotY(yallopArcvRef(1.3) - 2.32) + 8} fill="#38bdf8" fontSize="7" fontFamily="monospace" textAnchor="end">
                      q = −0.232 (D)
                    </text>
                  </>
                )}

                {isSaaoPlot && (
                  <>
                    <path d={buildCurvePath((x) => saaoNaked(x))} fill="none" stroke="#10b981" strokeWidth="1.6" />
                    <path d={buildCurvePath((x) => saaoOptical(x))} fill="none" stroke="#0ea5e9" strokeWidth="1.5" />
                    <text x={plotW - 14} y={toPlotY(saaoNaked(18)) - 4} fill="#34d399" fontSize="7.5" fontFamily="monospace" textAnchor="end">
                      Naked Eye
                    </text>
                    <text x={plotW - 14} y={toPlotY(saaoOptical(18)) + 9} fill="#38bdf8" fontSize="7.5" fontFamily="monospace" textAnchor="end">
                      Optical Aid
                    </text>
                  </>
                )}

                {!isWPlot && !isSaaoPlot && (
                  <>
                    <rect
                      x={toPlotX(6.4)}
                      y={padT}
                      width={plotW - padR - toPlotX(6.4)}
                      height={toPlotY(3.0) - padT}
                      fill="#10b981"
                      fillOpacity="0.14"
                      stroke="#10b981"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                    <text
                      x={(toPlotX(6.4) + plotW - padR) / 2}
                      y={padT + 14}
                      fill="#34d399"
                      fontSize="7.5"
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      MABIMS Pass Zone
                    </text>
                  </>
                )}

                {/* Selected Place Live Crosshair Dot */}
                {hasValidPlotPoint ? (
                  <>
                    <line
                      x1={dotX}
                      y1={padT}
                      x2={dotX}
                      y2={padT + innerH}
                      stroke="rgba(251,191,36,0.35)"
                      strokeWidth="0.9"
                      strokeDasharray="2 2"
                    />
                    <line
                      x1={padL}
                      y1={dotY}
                      x2={plotW - padR}
                      y2={dotY}
                      stroke="rgba(251,191,36,0.35)"
                      strokeWidth="0.9"
                      strokeDasharray="2 2"
                    />
                    <circle cx={dotX} cy={dotY} r="5.5" fill="#fbbf24" fillOpacity="0.25" />
                    <circle cx={dotX} cy={dotY} r="3" fill="#fbbf24" stroke="#020617" strokeWidth="1" />
                  </>
                ) : (
                  <g>
                    <rect
                      x={padL + 18}
                      y={padT + innerH / 2 - 12}
                      width={innerW - 36}
                      height="24"
                      rx="5"
                      fill="rgba(15,23,42,0.9)"
                      stroke="rgba(100,116,139,0.5)"
                      strokeWidth="0.8"
                    />
                    <text
                      x={padL + innerW / 2}
                      y={padT + innerH / 2 + 3}
                      fill="#94a3b8"
                      fontSize="8.5"
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      No Sunset/Moonset (Polar / Unknown)
                    </text>
                  </g>
                )}

                {/* X-axis label */}
                <text
                  x={padL + innerW / 2}
                  y={plotH - 5}
                  fill="#94a3b8"
                  fontSize="8"
                  fontFamily="monospace"
                  textAnchor="middle"
                >
                  {isWPlot
                    ? 'Crescent Width W (arcmin): 0 → 1.5′'
                    : isSaaoPlot
                      ? 'Sunset Relative Azimuth DAZ (deg): 0° → 22°'
                      : 'Elongation ARCL (deg): 0° → 14°'}
                </text>
                {/* Y-axis label */}
                <text
                  x="10"
                  y={padT + innerH / 2}
                  fill="#94a3b8"
                  fontSize="8"
                  fontFamily="monospace"
                  textAnchor="middle"
                  transform={`rotate(-90 10 ${padT + innerH / 2})`}
                >
                  {isWPlot ? 'ARCV (°)' : isSaaoPlot ? 'DALT (°)' : 'Alt (°)'}
                </text>
              </svg>
            </div>

            {/* Interactive (i) curve reading guide */}
            <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                {isEn
                  ? 'Gold dot = selected location; above higher curve = easier visibility.'
                  : 'النقطة الذهبية = الموقع المحدد؛ كلما ارتفعت فوق المنحنيات كانت الرؤية أسهل.'}
              </span>
              <div className="flex items-center gap-2.5 text-slate-300">
                <ExplainTerm id="arcv" locale={locale}>ARCV</ExplainTerm>
                <ExplainTerm id={isWPlot ? 'crescent_width' : isSaaoPlot ? 'daz' : 'elongation'} locale={locale}>
                  {isWPlot ? 'W' : isSaaoPlot ? 'DAZ' : 'ARCL'}
                </ExplainTerm>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
