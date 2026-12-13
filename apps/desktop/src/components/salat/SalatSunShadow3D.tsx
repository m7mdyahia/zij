import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Pause, Play, RotateCcw, Sun } from 'lucide-react';
import { fetchSunPath3D } from '../../services/zijBridge';
import type {
  Locale,
  ObserverConfig,
  PrayerTimesResponse,
  SalatPreferences,
  SkyEventMarker,
  SkyPoint,
  SunPath3DData,
} from '../../types/zij';
import { Num } from '../Num';

export type SalatPrayerKey = 'fajr' | 'shurooq' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

interface SalatSunShadow3DProps {
  locale: Locale;
  observer: ObserverConfig;
  salatPrefs: SalatPreferences;
  dateStr: string;
  prayerTimes: PrayerTimesResponse | null;
  selectedPrayer: SalatPrayerKey;
  onSelectPrayer: (prayer: SalatPrayerKey) => void;
}

const DOME_R = 9;
const STICK_H = 1.8; // Visual height representing 1.00 L unit gnomon stick

const PRAYER_META: {
  key: SalatPrayerKey;
  en: string;
  ar: string;
  color: string;
}[] = [
  { key: 'fajr', en: 'Fajr', ar: 'الفجر', color: '#818cf8' },
  { key: 'shurooq', en: 'Shurooq', ar: 'الشروق', color: '#fb923c' },
  { key: 'dhuhr', en: 'Dhuhr', ar: 'الظهر', color: '#facc15' },
  { key: 'asr', en: 'Asr', ar: 'العصر', color: '#f59e0b' },
  { key: 'maghrib', en: 'Maghrib', ar: 'المغرب', color: '#f43f5e' },
  { key: 'isha', en: 'Isha', ar: 'العشاء', color: '#a78bfa' },
];

function markerKindForPrayer(key: SalatPrayerKey, asrMadhab: 'Standard' | 'Hanafi'): string {
  switch (key) {
    case 'fajr':
      return 'Fajr';
    case 'shurooq':
      return 'Shurooq';
    case 'dhuhr':
      return 'Dhuhr';
    case 'asr':
      return asrMadhab === 'Hanafi' ? 'AsrHanafi' : 'AsrShafii';
    case 'maghrib':
      return 'Maghrib';
    case 'isha':
      return 'Isha';
  }
}

function altAzToTuple(altDeg: number, azDeg: number, radius = DOME_R): [number, number, number] {
  const h = (altDeg * Math.PI) / 180;
  const a = (azDeg * Math.PI) / 180;
  return [
    radius * Math.cos(h) * Math.sin(a),
    radius * Math.sin(h),
    -radius * Math.cos(h) * Math.cos(a),
  ];
}

function makeCirclePoints(radius: number, y = 0.02, segments = 96): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    pts.push([radius * Math.sin(t), y, -radius * Math.cos(t)]);
  }
  return pts;
}

function splitDaySegments(points: SkyPoint[]): {
  above: [number, number, number][][];
  below: [number, number, number][][];
} {
  const above: [number, number, number][][] = [];
  const below: [number, number, number][][] = [];
  let curUp: [number, number, number][] = [];
  let curDown: [number, number, number][] = [];

  for (const p of points) {
    const pt = altAzToTuple(p.altDeg, p.azDeg, DOME_R);
    if (p.altDeg >= 0) {
      curUp.push(pt);
      if (curDown.length > 1) below.push(curDown);
      curDown = [pt];
    } else {
      curDown.push(pt);
      if (curUp.length > 1) above.push(curUp);
      curUp = [pt];
    }
  }
  if (curUp.length > 1) above.push(curUp);
  if (curDown.length > 1) below.push(curDown);
  return { above, below };
}

function interpolateSkyPoint(curve: SkyPoint[], minute: number): SkyPoint {
  if (curve.length === 0) {
    return { minuteOfDay: minute, altDeg: 45, azDeg: 180, isAboveHorizon: true };
  }
  const m = Math.max(0, Math.min(1440, minute));
  if (m <= curve[0].minuteOfDay) return curve[0];
  const last = curve[curve.length - 1];
  if (m >= last.minuteOfDay) return last;

  let lo = 0;
  let hi = curve.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (curve[mid].minuteOfDay <= m) lo = mid;
    else hi = mid;
  }
  const p0 = curve[lo];
  const p1 = curve[hi];
  const span = Math.max(p1.minuteOfDay - p0.minuteOfDay, 1e-6);
  const t = (m - p0.minuteOfDay) / span;
  const alt = p0.altDeg + t * (p1.altDeg - p0.altDeg);
  let daz = p1.azDeg - p0.azDeg;
  if (daz > 180) daz -= 360;
  if (daz < -180) daz += 360;
  const az = (p0.azDeg + t * daz + 360) % 360;
  return { minuteOfDay: m, altDeg: alt, azDeg: az, isAboveHorizon: alt >= 0 };
}

function formatMinute(min: number): string {
  const clamped = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseStrictIsoDate(iso: string): [number, number, number] | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function CameraController({
  resetSeq,
  controlsRef,
}: {
  resetSeq: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  useEffect(() => {
    if (resetSeq === 0) return;
    camera.position.set(11.5, 8.5, 11.5);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.5, 0);
      controlsRef.current.update();
    }
  }, [resetSeq, camera, controlsRef]);
  return null;
}

function PrayerStickScene({
  locale,
  data,
  liveSun,
  asrMadhab,
  selectedPrayer,
  onSelectPrayer,
  resetSeq,
}: {
  locale: Locale;
  data: SunPath3DData;
  liveSun: SkyPoint;
  asrMadhab: 'Standard' | 'Hanafi';
  selectedPrayer: SalatPrayerKey;
  onSelectPrayer: (prayer: SalatPrayerKey) => void;
  resetSeq: number;
}) {
  const isAr = locale === 'ar';
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const sunPos = altAzToTuple(liveSun.altDeg, liveSun.azDeg, DOME_R);
  const sunAbove = liveSun.altDeg > 0;
  const daySegs = useMemo(() => splitDaySegments(data.dayCurve), [data.dayCurve]);
  const horizonRing = useMemo(() => makeCirclePoints(DOME_R, 0.02, 128), []);

  // Prayer markers (the 6 Islamic prayers)
  const prayerMarkers = useMemo(() => {
    const out: { prayer: SalatPrayerKey; marker: SkyEventMarker; color: string }[] = [];
    for (const meta of PRAYER_META) {
      const kind = markerKindForPrayer(meta.key, asrMadhab);
      const found = data.eventMarkers.find((m) => m.kind === kind);
      if (found) out.push({ prayer: meta.key, marker: found, color: meta.color });
    }
    return out;
  }, [data.eventMarkers, asrMadhab]);

  const dhuhrEntry = prayerMarkers.find((p) => p.prayer === 'dhuhr')?.marker ?? null;
  const asrEntry = prayerMarkers.find((p) => p.prayer === 'asr')?.marker ?? null;

  // Noon shadow s0 and Asr shadow (s0 + k*L) geometry in ground units
  const k = asrMadhab === 'Hanafi' ? 2 : 1;
  const s0Ratio = Math.max(0, data.noonShadowRatio);
  const asrTargetRatio = s0Ratio + k;
  const maxR = DOME_R - 0.35;
  const s0Radius = Math.min(s0Ratio * STICK_H, maxR);
  const asrRadius = Math.min(asrTargetRatio * STICK_H, maxR);

  const s0Circle = useMemo(
    () => (s0Radius > 0.08 ? makeCirclePoints(s0Radius, 0.026, 96) : null),
    [s0Radius],
  );
  const asrCircle = useMemo(() => makeCirclePoints(asrRadius, 0.028, 96), [asrRadius]);

  // Noon meridian shadow segment (cyan)
  const noonAzOpp = dhuhrEntry ? (dhuhrEntry.azDeg + 180) % 360 : 0;
  const noonTip = altAzToTuple(0, noonAzOpp, s0Radius);
  const noonMid = altAzToTuple(0, noonAzOpp, s0Radius * 0.5);

  // Asr two-segment breakdown ruler along Asr shadow direction:
  // Segment 1: 0 -> s0 (Noon shadow baseline, cyan)
  // Segment 2: s0 -> s0 + k (Added Stick length, amber)
  const asrAzOpp = asrEntry ? (asrEntry.azDeg + 180) % 360 : 65;
  const asrS0End = altAzToTuple(0, asrAzOpp, s0Radius);
  const asrFullEnd = altAzToTuple(0, asrAzOpp, asrRadius);
  const asrSeg1Mid = altAzToTuple(0, asrAzOpp, Math.max(s0Radius * 0.5, 0.25));
  const asrSeg2Mid = altAzToTuple(0, asrAzOpp, 0.5 * (s0Radius + asrRadius));

  // Current live shadow tip on ground plane (analytic complement to real-time light shadow)
  const liveRatio = liveSun.altDeg > 0.3 ? 1 / Math.tan((liveSun.altDeg * Math.PI) / 180) : null;
  const liveShadowRadius = liveRatio !== null ? Math.min(liveRatio * STICK_H, maxR) : 0;
  const liveOppAz = (liveSun.azDeg + 180) % 360;
  const liveShadowTip = altAzToTuple(0, liveOppAz, liveShadowRadius);
  const liveTipY: [number, number, number] = [liveShadowTip[0], 0.045, liveShadowTip[2]];

  // Vertical altitude arc between horizon (0°) and live Sun
  const altArc = useMemo(() => {
    const pts: [number, number, number][] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      pts.push(altAzToTuple((liveSun.altDeg * i) / steps, liveSun.azDeg, DOME_R));
    }
    return pts;
  }, [liveSun.altDeg, liveSun.azDeg]);

  const lightPos: [number, number, number] = [
    sunPos[0] * 1.4,
    Math.max(sunPos[1] * 1.4, 0.25),
    sunPos[2] * 1.4,
  ];

  const compassTicks = useMemo(() => {
    const out: [number, number, number][][] = [];
    for (let deg = 0; deg < 360; deg += 30) {
      out.push([altAzToTuple(0, deg, DOME_R - 0.35), altAzToTuple(0, deg, DOME_R)]);
    }
    return out;
  }, []);

  return (
    <>
      <color attach="background" args={['#050814']} />
      <ambientLight intensity={sunAbove ? 0.38 : 0.2} color="#cbd5e1" />
      {sunAbove && (
        <directionalLight
          position={lightPos}
          intensity={2.4}
          color={liveSun.altDeg < 10 ? '#fdba74' : '#fff7ed'}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={35}
          shadow-camera-left={-10}
          shadow-camera-right={10}
          shadow-camera-top={10}
          shadow-camera-bottom={-10}
          shadow-bias={-0.0004}
        />
      )}

      <CameraController resetSeq={resetSeq} controlsRef={controlsRef} />
      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.08}
        minDistance={4.5}
        maxDistance={32}
        maxPolarAngle={Math.PI * 0.88}
      />

      {/* Light Wireframe Hemisphere */}
      <mesh>
        <sphereGeometry args={[DOME_R, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial color="#334155" wireframe transparent opacity={0.08} depthWrite={false} />
      </mesh>

      {/* Ground Compass Disk */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[DOME_R, 128]} />
        <meshStandardMaterial color="#0b1224" roughness={0.86} metalness={0.12} transparent opacity={0.95} />
      </mesh>

      <Line points={horizonRing} color="#475569" lineWidth={1.5} />
      {compassTicks.map((seg, i) => (
        <Line key={i} points={seg} color="#334155" lineWidth={1} />
      ))}

      {/* Cardinal N / E / S / W */}
      <Html position={[0, 0.15, -(DOME_R + 0.7)]} center style={{ pointerEvents: 'none' }}>
        <span className="text-[11px] font-bold text-amber-400 select-none">{isAr ? 'ش N' : 'N'}</span>
      </Html>
      <Html position={[DOME_R + 0.7, 0.15, 0]} center style={{ pointerEvents: 'none' }}>
        <span className="text-[11px] font-semibold text-slate-400 select-none">{isAr ? 'ق E' : 'E'}</span>
      </Html>
      <Html position={[0, 0.15, DOME_R + 0.7]} center style={{ pointerEvents: 'none' }}>
        <span className="text-[11px] font-semibold text-slate-400 select-none">{isAr ? 'ج S' : 'S'}</span>
      </Html>
      <Html position={[-(DOME_R + 0.7), 0.15, 0]} center style={{ pointerEvents: 'none' }}>
        <span className="text-[11px] font-semibold text-slate-400 select-none">{isAr ? 'غ W' : 'W'}</span>
      </Html>

      {/* Vertical Gnomon Stick (Height = 1.00 L) */}
      <group>
        <mesh position={[0, STICK_H / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.06, 0.1, STICK_H, 20]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.55} roughness={0.3} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[0.12, 0.22, 32]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
        <Html position={[0, STICK_H + 0.35, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="px-2 py-0.5 rounded-md bg-slate-950/90 border border-amber-400/50 text-[10px] font-mono text-amber-200 whitespace-nowrap shadow">
            {isAr ? 'الشاخص L = 1.00' : 'Stick L = 1.00'}
          </div>
        </Html>
      </group>

      {/* Noon Reference Ring (s0) & Noon Meridian Vector */}
      {s0Circle && (
        <Line
          points={s0Circle}
          color="#38bdf8"
          lineWidth={selectedPrayer === 'dhuhr' ? 2.0 : 1.1}
          dashed
          dashSize={0.22}
          gapSize={0.18}
          transparent
          opacity={selectedPrayer === 'dhuhr' || selectedPrayer === 'asr' ? 0.75 : 0.35}
        />
      )}
      {s0Radius > 0.08 && (
        <>
          <Line
            points={[
              [0, 0.032, 0],
              [noonTip[0], 0.032, noonTip[2]],
            ]}
            color="#38bdf8"
            lineWidth={selectedPrayer === 'dhuhr' ? 3 : 1.6}
            transparent
            opacity={selectedPrayer === 'dhuhr' ? 0.95 : 0.45}
          />
          {(selectedPrayer === 'dhuhr' || selectedPrayer === 'asr') && (
            <Html position={[noonMid[0], 0.22, noonMid[2]]} center style={{ pointerEvents: 'none' }}>
              <div className="px-1.5 py-0.5 rounded bg-sky-950/90 border border-sky-400/50 text-[10px] font-mono text-sky-200 whitespace-nowrap">
                {isAr ? `ظل الزوال s₀ = ${s0Ratio.toFixed(2)} L` : `Noon s₀ = ${s0Ratio.toFixed(2)} L`}
              </div>
            </Html>
          )}
        </>
      )}

      {/* Asr Target Ring (s0 + k*L) & Two-Segment Stick+Noon Breakdown Ruler */}
      <Line
        points={asrCircle}
        color="#f59e0b"
        lineWidth={selectedPrayer === 'asr' ? 2.2 : 1.2}
        dashed
        dashSize={0.28}
        gapSize={0.2}
        transparent
        opacity={selectedPrayer === 'asr' ? 0.85 : 0.4}
      />

      {asrEntry && (
        <group>
          {s0Radius > 0.08 && (
            <Line
              points={[
                [0, 0.038, 0],
                [asrS0End[0], 0.038, asrS0End[2]],
              ]}
              color="#38bdf8"
              lineWidth={selectedPrayer === 'asr' ? 4 : 2}
              transparent
              opacity={selectedPrayer === 'asr' ? 0.95 : 0.45}
            />
          )}
          <Line
            points={[
              [asrS0End[0], 0.04, asrS0End[2]],
              [asrFullEnd[0], 0.04, asrFullEnd[2]],
            ]}
            color="#f59e0b"
            lineWidth={selectedPrayer === 'asr' ? 4.5 : 2}
            transparent
            opacity={selectedPrayer === 'asr' ? 0.95 : 0.45}
          />
          {selectedPrayer === 'asr' && (
            <>
              {s0Radius > 0.25 && (
                <Html position={[asrSeg1Mid[0], 0.26, asrSeg1Mid[2]]} center style={{ pointerEvents: 'none' }}>
                  <div className="px-1.5 py-0.5 rounded bg-sky-950/95 border border-sky-400/60 text-[10px] font-mono text-sky-200 whitespace-nowrap">
                    {isAr ? `s₀ (${s0Ratio.toFixed(2)}L)` : `Noon s₀ (${s0Ratio.toFixed(2)}L)`}
                  </div>
                </Html>
              )}
              <Html position={[asrSeg2Mid[0], 0.26, asrSeg2Mid[2]]} center style={{ pointerEvents: 'none' }}>
                <div className="px-1.5 py-0.5 rounded bg-amber-950/95 border border-amber-400/70 text-[10px] font-mono text-amber-200 whitespace-nowrap shadow">
                  {isAr
                    ? `+ ${k}.00 L (مثل${k === 2 ? 'ان' : ''} الشاخص)`
                    : `+ ${k}.00 L (${k === 2 ? '2× ' : ''}Stick)`}
                </div>
              </Html>
            </>
          )}
        </group>
      )}

      {/* Live Sun Shadow Ground Segment & Tip Readout */}
      {liveSun.altDeg > 0.3 && liveRatio !== null && (
        <>
          <Line points={[[0, 0.052, 0], liveTipY]} color="#fef08a" lineWidth={2.6} />
          <mesh position={liveTipY}>
            <sphereGeometry args={[0.1, 12, 12]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
          <Html position={[liveTipY[0], 0.32, liveTipY[2]]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-slate-950/95 border border-yellow-300/60 text-[10px] font-mono text-yellow-200 whitespace-nowrap shadow">
              {isAr ? `الظل = ${liveRatio.toFixed(2)} L` : `Shadow = ${liveRatio.toFixed(2)} L`}
            </div>
          </Html>
        </>
      )}

      {/* Today's Sun Path (Gold above horizon, Indigo dashed below horizon for Fajr/Isha) */}
      {daySegs.above.map((seg, i) => (
        <Line key={`up-${i}`} points={seg} color="#fbbf24" lineWidth={2.5} />
      ))}
      {daySegs.below.map((seg, i) => (
        <Line
          key={`dn-${i}`}
          points={seg}
          color="#6366f1"
          lineWidth={1.6}
          dashed
          dashSize={0.32}
          gapSize={0.22}
          transparent
          opacity={0.75}
        />
      ))}

      {/* Angle Ray & Vertical Altitude Arc from Horizon */}
      <Line
        points={[[0, 0.05, 0], sunPos]}
        color={sunAbove ? '#fde047' : '#818cf8'}
        lineWidth={1.2}
        transparent
        opacity={0.55}
      />
      <Line
        points={altArc}
        color={sunAbove ? '#fbbf24' : '#818cf8'}
        lineWidth={1.5}
        transparent
        opacity={0.7}
      />
      <Html
        position={altAzToTuple(liveSun.altDeg * 0.55, liveSun.azDeg, DOME_R + 0.3)}
        center
        style={{ pointerEvents: 'none' }}
      >
        <div className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-slate-700 text-[10px] font-mono text-slate-200 whitespace-nowrap">
          {liveSun.altDeg >= 0 ? `+${liveSun.altDeg.toFixed(1)}°` : `${liveSun.altDeg.toFixed(1)}°`}
        </div>
      </Html>

      {/* 6 Interactive Prayer Nodes */}
      {prayerMarkers.map(({ prayer, marker, color }) => {
        const pos = altAzToTuple(marker.altDeg, marker.azDeg, DOME_R);
        const isSel = prayer === selectedPrayer;
        const meta = PRAYER_META.find((p) => p.key === prayer)!;
        return (
          <group key={prayer} position={pos}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelectPrayer(prayer);
              }}
            >
              <sphereGeometry args={[isSel ? 0.28 : 0.18, 16, 16]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isSel ? 1.2 : 0.65} />
            </mesh>
            {isSel && (
              <Html position={[0, 0.65, 0]} center style={{ pointerEvents: 'none' }}>
                <div className="px-2 py-0.5 rounded-md bg-slate-950/95 border border-amber-400/60 text-[10px] font-mono text-amber-200 whitespace-nowrap shadow">
                  {isAr ? meta.ar : meta.en} · {marker.localTimeStr.slice(0, 5)}
                </div>
              </Html>
            )}
          </group>
        );
      })}

      {/* Live Sun Sphere */}
      <group position={sunPos}>
        <mesh>
          <sphereGeometry args={[0.38, 24, 24]} />
          <meshBasicMaterial color={sunAbove ? '#fef08a' : '#818cf8'} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.58, 24, 24]} />
          <meshBasicMaterial
            color={sunAbove ? '#f59e0b' : '#6366f1'}
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
      </group>
    </>
  );
}

export function SalatSunShadow3D({
  locale,
  observer,
  salatPrefs,
  dateStr,
  prayerTimes,
  selectedPrayer,
  onSelectPrayer,
}: SalatSunShadow3DProps) {
  const isAr = locale === 'ar';
  const [data, setData] = useState<SunPath3DData | null>(null);
  const [minuteOfDay, setMinuteOfDay] = useState(14 * 60 + 30);
  const [playing, setPlaying] = useState(false);
  const [resetSeq, setResetSeq] = useState(0);
  const reqSeqRef = useRef(0);
  const followPrayerRef = useRef(true);

  useEffect(() => {
    const parsed = parseStrictIsoDate(dateStr);
    if (!parsed) return;
    const [year, month, day] = parsed;
    const seq = ++reqSeqRef.current;

    fetchSunPath3D({
      year,
      month,
      day,
      observer,
      prayerPreset: salatPrefs.convention,
      asrMethod: salatPrefs.asrMadhab,
      highLatitude: salatPrefs.highLatitude,
      customFajrAngleDeg: salatPrefs.customFajrAngleDeg,
      customIshaAngleDeg: salatPrefs.customIshaAngleDeg,
      elevationAffectsRiseSet: salatPrefs.elevationAffectsRiseSet,
      offsets: salatPrefs.offsets,
      includeAnnualMesh: false,
      includeMoonArc: false,
    })
      .then((res) => {
        if (seq === reqSeqRef.current) {
          setData(res.value);
        }
      })
      .catch(() => {});
  }, [
    dateStr,
    observer,
    salatPrefs.convention,
    salatPrefs.asrMadhab,
    salatPrefs.highLatitude,
    salatPrefs.customFajrAngleDeg,
    salatPrefs.customIshaAngleDeg,
    salatPrefs.elevationAffectsRiseSet,
    salatPrefs.offsets,
  ]);

  // Snap to selected prayer whenever user clicks a prayer card/pill or scene node
  useEffect(() => {
    if (!data || !followPrayerRef.current) return;
    const targetKind = markerKindForPrayer(selectedPrayer, salatPrefs.asrMadhab);
    const m = data.eventMarkers.find((ev) => ev.kind === targetKind);
    if (m) {
      setMinuteOfDay(m.minuteOfDay);
    }
  }, [data, selectedPrayer, salatPrefs.asrMadhab]);

  // Animate diurnal motion when Playing
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min((ts - last) / 1000, 0.1);
      last = ts;
      setMinuteOfDay((prev) => (prev + dt * 120) % 1440);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const handleSelectPrayerInternal = (prayer: SalatPrayerKey) => {
    followPrayerRef.current = true;
    setPlaying(false);
    onSelectPrayer(prayer);
    if (data) {
      const targetKind = markerKindForPrayer(prayer, salatPrefs.asrMadhab);
      const m = data.eventMarkers.find((ev) => ev.kind === targetKind);
      if (m) setMinuteOfDay(m.minuteOfDay);
    }
  };

  const liveSun = useMemo(
    () =>
      data
        ? interpolateSkyPoint(data.dayCurve, minuteOfDay)
        : { minuteOfDay, altDeg: 30, azDeg: 220, isAboveHorizon: true },
    [data, minuteOfDay],
  );

  const liveShadowLen =
    liveSun.altDeg > 0.3 ? 1 / Math.tan((liveSun.altDeg * Math.PI) / 180) : null;
  const s0 = data ? Math.max(0, data.noonShadowRatio) : 0;
  const k = salatPrefs.asrMadhab === 'Hanafi' ? 2 : 1;
  const atmOn = observer.atmosphereEnabled ?? true;

  // Tailored astronomical explanation note for the currently selected prayer
  const annotation = useMemo(() => {
    switch (selectedPrayer) {
      case 'fajr':
        return isAr
          ? `الفجر: الشمس تحت الأفق الشرقي (الارتفاع ${liveSun.altDeg.toFixed(1)}°) قبيل الشروق مع بداية انتشار الشفق الصادق — لا ظل بعد لأن القرص لم يشرق.`
          : `Fajr: The Sun is below the eastern horizon (${liveSun.altDeg.toFixed(1)}° altitude) ascending toward dawn — morning twilight begins at the configured depression angle.`;
      case 'shurooq':
        return isAr
          ? `الشروق: تلامس الحافة العليا للشمس الأفق الشرقي. ${atmOn ? 'الأثر الجوي يرفع الصورة بنحو 34′ (المركز عند −0.83° تقريباً).' : 'بدون أثر جوي يقع العبور الهندسي عند −16′.'}`
          : `Shurooq: The Sun’s upper limb crosses the eastern horizon. ${atmOn ? 'Atmospheric refraction (~34′ lift) brings sunrise earlier when center is near −0.83°.' : 'Airless mode disables atmospheric bending (center at −16′).'} `;
      case 'dhuhr':
        return isAr
          ? `الظهر (الزوال): الشمس في أعلى ارتفاع يومي وتعبر دائرة الزوال، فينتج أقصر ظل للشاخص s₀ = ${s0.toFixed(2)} L — وهو خط الأساس لحساب العصر.`
          : `Dhuhr (Solar Noon): The Sun transits the meridian at peak daily altitude, casting the day’s shortest stick shadow s₀ = ${s0.toFixed(2)} L (cyan baseline).`;
      case 'asr':
        return isAr
          ? `العصر (${k === 2 ? 'الحنفي' : 'الجمهور'}): يبلغ ظل الشاخص طول ظل الزوال s₀ (${s0.toFixed(2)} L) + ${k === 2 ? 'مثلي طول الشاخص (2.00 L)' : 'مثل طول الشاخص (1.00 L)'} = ${(s0 + k).toFixed(2)} L.`
          : `Asr (${k === 2 ? 'Hanafi' : 'Standard'}): Ground shadow equals Solar Noon s₀ (${s0.toFixed(2)} L) + ${k}.00 L (${k === 2 ? '2× ' : ''}Stick) = ${(s0 + k).toFixed(2)} L total.`;
      case 'maghrib':
        return isAr
          ? `المغرب: غياب الحافة العليا للشمس تحت الأفق الغربي. ${atmOn ? 'الانكسار الجوي يمدد الغروب بنحو 2–3 دقائق مقارنةً بالوضع الخالي من الجو.' : 'وضع خالٍ من الغلاف الجوي (انكسار = 0).'}`
          : `Maghrib: The Sun’s upper limb disappears below the western horizon. ${atmOn ? 'Atmospheric refraction delays sunset by ~2–3 min relative to geometric horizon.' : 'Airless mode enabled (refraction = 0).'}`;
      case 'isha':
        return isAr
          ? `العشاء: هبوط الشمس إلى ${liveSun.altDeg.toFixed(1)}° تحت الأفق الغربي عند زوال الشفق، كما يظهر في القوس البنفسجي أسفل الأفق.`
          : `Isha: The Sun descends to ${liveSun.altDeg.toFixed(1)}° below the western horizon along the dashed indigo twilight arc as evening glow fades.`;
    }
  }, [selectedPrayer, isAr, liveSun.altDeg, atmOn, s0, k]);

  return (
    <section className="rounded-2xl bg-slate-900/65 border border-slate-800/80 overflow-hidden shadow-xl shadow-black/25">
      {/* Header & Prayer Jump Pills */}
      <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Sun className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            {isAr
              ? 'المحاكاة المبسطة لحركة الشمس وظل الشاخص (L = 1)'
              : 'Simplified 3D Sun Motion & Gnomon Stick Shadow (L = 1)'}
          </h3>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              atmOn
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
            }`}
          >
            {atmOn
              ? isAr
                ? 'مع الأثر الجوي'
                : 'With Atmosphere'
              : isAr
                ? 'بدون أثر جوي (هندسي)'
                : 'Airless Geometric'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRAYER_META.map((meta) => {
            const active = selectedPrayer === meta.key;
            const hhmm = prayerTimes?.[meta.key]?.hhMm ?? '--:--';
            return (
              <button
                key={meta.key}
                type="button"
                onClick={() => handleSelectPrayerInternal(meta.key)}
                className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 font-semibold'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <span>{isAr ? meta.ar : meta.en}</span>{' '}
                <Num className="font-mono text-[11px] opacity-85">{hhmm}</Num>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setResetSeq((s) => s + 1)}
            title={isAr ? 'إعادة ضبط الكاميرا' : 'Reset Camera'}
            className="p-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 3D Canvas */}
      <div className="relative h-[380px] bg-[#050814]">
        {data && (
          <Canvas shadows camera={{ position: [11.5, 8.5, 11.5], fov: 42 }} dpr={[1, 2]}>
            <PrayerStickScene
              locale={locale}
              data={data}
              liveSun={liveSun}
              asrMadhab={salatPrefs.asrMadhab}
              selectedPrayer={selectedPrayer}
              onSelectPrayer={handleSelectPrayerInternal}
              resetSeq={resetSeq}
            />
          </Canvas>
        )}

        {/* Top-Start Live Telemetry HUD */}
        <div className="absolute top-3 start-3 pointer-events-none flex flex-wrap gap-2">
          <div className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-800 text-[11px] font-mono">
            <span className="text-slate-400 me-1">{isAr ? 'الوقت' : 'Time'}:</span>
            <Num className="text-amber-300 font-semibold">{formatMinute(minuteOfDay)}</Num>
            <span className="text-slate-600 mx-1.5">·</span>
            <span className="text-slate-400 me-1">{isAr ? 'الارتفاع' : 'Alt'}:</span>
            <Num className={liveSun.altDeg >= 0 ? 'text-amber-200' : 'text-indigo-300'}>
              {liveSun.altDeg.toFixed(1)}°
            </Num>
            <span className="text-slate-600 mx-1.5">·</span>
            <span className="text-slate-400 me-1">{isAr ? 'الظل' : 'Shadow'}:</span>
            <Num className="text-emerald-300">
              {liveShadowLen !== null ? `${liveShadowLen.toFixed(2)} L` : isAr ? 'تحت الأفق' : 'Night'}
            </Num>
          </div>
          {data && (
            <div className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-sky-500/30 text-[11px] font-mono text-sky-200">
              {isAr ? 'ظل الزوال' : 'Noon'} s₀ = <Num>{s0.toFixed(2)} L</Num> ·{' '}
              {isAr ? 'هدف العصر' : 'Asr'} = <Num>{(s0 + k).toFixed(2)} L</Num>
            </div>
          )}
        </div>
      </div>

      {/* Time Scrubber + Tailored Astronomical Annotation */}
      <div className="px-5 py-3.5 border-t border-slate-800/80 space-y-2.5 bg-slate-950/50">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              followPrayerRef.current = false;
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs text-amber-200 cursor-pointer shrink-0"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? (isAr ? 'إيقاف' : 'Pause') : isAr ? 'تحريك' : 'Animate'}</span>
          </button>
          <input
            type="range"
            min={0}
            max={1439}
            step={1}
            value={Math.round(minuteOfDay)}
            onChange={(e) => {
              followPrayerRef.current = false;
              setPlaying(false);
              setMinuteOfDay(Number(e.target.value));
            }}
            className="w-full accent-amber-400 cursor-pointer"
          />
          <Num className="text-xs font-mono text-slate-300 w-12 text-end shrink-0">
            {formatMinute(minuteOfDay)}
          </Num>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">{annotation}</p>
      </div>
    </section>
  );
}
