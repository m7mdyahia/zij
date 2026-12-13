import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { AnnualSunMesh, Locale, SkyEventMarker, SkyPoint } from '../../types/zij';

export const DOME_RADIUS = 10;
export const GNOMON_HEIGHT = 1.5;

export type CameraPreset = 'perspective' | 'top' | 'south' | 'west_hilal' | 'fit';

export interface SceneToggles {
  annualBand: boolean;
  analemmas: boolean;
  belowHorizon: boolean;
  prayerNodes: boolean;
  qiblahAndAsrRings: boolean;
  moonArc: boolean;
  angleGuides: boolean;
  massingBlock: boolean;
}

interface SunPathDomeCanvasProps {
  locale: Locale;
  dayCurve: SkyPoint[];
  moonCurve: SkyPoint[] | null;
  eventMarkers: SkyEventMarker[];
  annualMesh: AnnualSunMesh | null;
  liveSun: SkyPoint;
  liveMoon: SkyPoint | null;
  qiblahBearingDeg: number;
  asrShafiiShadowRatio: number;
  asrHanafiShadowRatio: number;
  activeAsrMethod: 'Standard' | 'Hanafi';
  toggles: SceneToggles;
  cameraPreset: CameraPreset;
  cameraPresetSeq: number;
  onSelectEventMinute?: (minute: number) => void;
}

/**
 * Maps (altDeg, azDeg) on a celestial dome of radius R into Three.js right-handed Y-up:
 * North = -Z, East = +X, South = +Z, West = -X, Zenith = +Y.
 */
export function altAzToTuple(
  altDeg: number,
  azDeg: number,
  r = DOME_RADIUS,
): [number, number, number] {
  const h = (altDeg * Math.PI) / 180;
  const a = (azDeg * Math.PI) / 180;
  const ch = Math.cos(h);
  return [r * ch * Math.sin(a), r * Math.sin(h), -r * ch * Math.cos(a)];
}

function splitAboveBelowSegments(points: SkyPoint[]): {
  above: [number, number, number][][];
  below: [number, number, number][][];
} {
  const above: [number, number, number][][] = [];
  const below: [number, number, number][][] = [];
  let curAbove: [number, number, number][] = [];
  let curBelow: [number, number, number][] = [];

  for (const pt of points) {
    const pos = altAzToTuple(pt.altDeg, pt.azDeg);
    if (pt.altDeg >= 0) {
      if (curBelow.length > 0) {
        below.push(curBelow);
        curBelow = [];
      }
      curAbove.push(pos);
    } else {
      if (curAbove.length > 0) {
        above.push(curAbove);
        curAbove = [];
      }
      curBelow.push(pos);
    }
  }
  if (curAbove.length > 0) above.push(curAbove);
  if (curBelow.length > 0) below.push(curBelow);
  return { above, below };
}

function makeCirclePoints(radius: number, y = 0.01, segments = 96): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push([radius * Math.sin(theta), y, -radius * Math.cos(theta)]);
  }
  return pts;
}

const EVENT_COLORS: Record<string, string> = {
  Fajr: '#818cf8',
  NauticalDawn: '#6366f1',
  CivilDawn: '#93c5fd',
  Shurooq: '#fb923c',
  Dhuhr: '#fde047',
  AsrShafii: '#f59e0b',
  AsrHanafi: '#d97706',
  Maghrib: '#f97316',
  CivilDusk: '#93c5fd',
  NauticalDusk: '#6366f1',
  Isha: '#6366f1',
  QiblahSun: '#34d399',
  QiblahShadow: '#10b981',
};

const PRIMARY_MARKERS = new Set([
  'Fajr',
  'Shurooq',
  'Dhuhr',
  'AsrShafii',
  'AsrHanafi',
  'Maghrib',
  'Isha',
  'QiblahSun',
  'QiblahShadow',
]);

function CameraRig({
  preset,
  seq,
  controlsRef,
}: {
  preset: CameraPreset;
  seq: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();

  useEffect(() => {
    const targets: Record<CameraPreset, [number, number, number]> = {
      perspective: [15, 11.5, 15],
      fit: [14, 10.5, 16],
      top: [0.01, 23, 0.01],
      south: [0, 4.5, 22],
      west_hilal: [-20, 4.0, 4.0],
    };
    const pos = targets[preset];
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(0, 0, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [preset, seq, camera, controlsRef]);

  return null;
}

/** Translucent annual ribbon mesh swept between Summer and Winter Solstice arcs (above horizon). */
function AnnualBandMesh({
  summer,
  winter,
}: {
  summer: SkyPoint[];
  winter: SkyPoint[];
}) {
  const geometry = useMemo(() => {
    const n = Math.min(summer.length, winter.length);
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = altAzToTuple(Math.max(summer[i].altDeg, -0.5), summer[i].azDeg, DOME_RADIUS - 0.04);
      const w = altAzToTuple(Math.max(winter[i].altDeg, -0.5), winter[i].azDeg, DOME_RADIUS - 0.04);
      positions.push(s[0], s[1], s[2], w[0], w[1], w[2]);
      if (i < n - 1 && (summer[i].altDeg > -1 || winter[i].altDeg > -1)) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, [summer, winter]);

  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial
        color="#f59e0b"
        transparent
        opacity={0.08}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

function CelestialDomeScene(props: SunPathDomeCanvasProps) {
  const {
    locale,
    dayCurve,
    moonCurve,
    eventMarkers,
    annualMesh,
    liveSun,
    liveMoon,
    qiblahBearingDeg,
    asrShafiiShadowRatio,
    asrHanafiShadowRatio,
    activeAsrMethod,
    toggles,
    cameraPreset,
    cameraPresetSeq,
    onSelectEventMinute,
  } = props;

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [hoveredMarker, setHoveredMarker] = useState<SkyEventMarker | null>(null);

  const sunPos = useMemo(() => altAzToTuple(liveSun.altDeg, liveSun.azDeg), [liveSun]);
  const moonPos = useMemo(
    () => (liveMoon ? altAzToTuple(liveMoon.altDeg, liveMoon.azDeg, DOME_RADIUS - 0.25) : null),
    [liveMoon],
  );

  const daySegments = useMemo(() => splitAboveBelowSegments(dayCurve), [dayCurve]);
  const moonSegments = useMemo(
    () => (moonCurve ? splitAboveBelowSegments(moonCurve) : null),
    [moonCurve],
  );

  const horizonRing = useMemo(() => makeCirclePoints(DOME_RADIUS, 0.02, 128), []);
  const midRing = useMemo(() => makeCirclePoints(DOME_RADIUS * 0.5, 0.015, 96), []);

  // 15-degree azimuth ticks on the ground compass
  const azimuthTicks = useMemo(() => {
    const ticks: [[number, number, number], [number, number, number]][] = [];
    for (let deg = 0; deg < 360; deg += 15) {
      const rIn = deg % 45 === 0 ? DOME_RADIUS - 0.6 : DOME_RADIUS - 0.3;
      ticks.push([altAzToTuple(0, deg, rIn), altAzToTuple(0, deg, DOME_RADIUS)]);
    }
    return ticks;
  }, []);

  // Qiblah ray on the ground plane
  const qiblahRay = useMemo(() => {
    const end = altAzToTuple(0, qiblahBearingDeg, DOME_RADIUS);
    return [
      [0, 0.04, 0] as [number, number, number],
      [end[0], 0.04, end[2]] as [number, number, number],
    ];
  }, [qiblahBearingDeg]);

  // Asr shadow-length rings (clamped inside dome radius)
  const shafiiRingRadius = Math.min(GNOMON_HEIGHT * asrShafiiShadowRatio, DOME_RADIUS - 0.3);
  const hanafiRingRadius = Math.min(GNOMON_HEIGHT * asrHanafiShadowRatio, DOME_RADIUS - 0.3);
  const shafiiRing = useMemo(() => makeCirclePoints(shafiiRingRadius, 0.03, 96), [shafiiRingRadius]);
  const hanafiRing = useMemo(() => makeCirclePoints(hanafiRingRadius, 0.03, 96), [hanafiRingRadius]);

  // Altitude arc & azimuth line for live Sun angle guides
  const altitudeArc = useMemo(() => {
    if (!toggles.angleGuides) return null;
    const pts: [number, number, number][] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const alt = (liveSun.altDeg * i) / steps;
      pts.push(altAzToTuple(alt, liveSun.azDeg, DOME_RADIUS));
    }
    return pts;
  }, [liveSun, toggles.angleGuides]);

  const azimuthRay = useMemo(() => {
    const horiz = altAzToTuple(0, liveSun.azDeg, DOME_RADIUS);
    return [
      [0, 0.035, 0] as [number, number, number],
      [horiz[0], 0.035, horiz[2]] as [number, number, number],
    ];
  }, [liveSun]);

  // Exact analytic shadow tip on ground plane (for crisp visual verification alongside Three.js shadow map)
  const shadowLine = useMemo(() => {
    if (liveSun.altDeg <= 0.3) return null;
    const len = Math.min(GNOMON_HEIGHT / Math.tan((liveSun.altDeg * Math.PI) / 180), DOME_RADIUS);
    const oppAz = (liveSun.azDeg + 180) % 360;
    const tip = altAzToTuple(0, oppAz, len);
    return [
      [0, 0.045, 0] as [number, number, number],
      [tip[0], 0.045, tip[2]] as [number, number, number],
    ];
  }, [liveSun]);

  const sunAbove = liveSun.altDeg > 0;
  const lightPos: [number, number, number] = [sunPos[0] * 1.4, Math.max(sunPos[1] * 1.4, 0.2), sunPos[2] * 1.4];

  return (
    <>
      <color attach="background" args={['#050814']} />
      <ambientLight intensity={sunAbove ? 0.35 : 0.18} color="#cbd5e1" />
      {sunAbove && (
        <directionalLight
          position={lightPos}
          intensity={2.4}
          color={liveSun.altDeg < 10 ? '#fdba74' : '#fff7ed'}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={40}
          shadow-camera-left={-11}
          shadow-camera-right={11}
          shadow-camera-top={11}
          shadow-camera-bottom={-11}
          shadow-bias={-0.0004}
        />
      )}

      <CameraRig preset={cameraPreset} seq={cameraPresetSeq} controlsRef={controlsRef} />
      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.08}
        minDistance={5}
        maxDistance={36}
        maxPolarAngle={Math.PI * 0.88}
      />

      {/* Translucent Celestial Dome Wireframe */}
      <mesh>
        <sphereGeometry args={[DOME_RADIUS, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial
          color="#334155"
          wireframe
          transparent
          opacity={0.09}
          depthWrite={false}
        />
      </mesh>

      {/* Ground Obsidian Compass Plane (receives real-time gnomon shadow) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[DOME_RADIUS, 128]} />
        <meshStandardMaterial
          color="#0b1224"
          roughness={0.85}
          metalness={0.15}
          transparent
          opacity={0.94}
        />
      </mesh>

      {/* Horizon & Mid Compass Rings + 15° Ticks */}
      <Line points={horizonRing} color="#475569" lineWidth={1.5} />
      <Line points={midRing} color="#1e293b" lineWidth={1} />
      {azimuthTicks.map((seg, i) => (
        <Line key={i} points={seg} color="#334155" lineWidth={1} />
      ))}

      {/* Cardinal N / E / S / W Labels */}
      <Html position={[0, 0.15, -(DOME_RADIUS + 0.8)]} center style={{ pointerEvents: 'none' }}>
        <span className="text-xs font-bold text-amber-400 select-none whitespace-nowrap">
          {locale === 'ar' ? 'ش N' : 'N'}
        </span>
      </Html>
      <Html position={[DOME_RADIUS + 0.8, 0.15, 0]} center style={{ pointerEvents: 'none' }}>
        <span className="text-xs font-semibold text-slate-400 select-none whitespace-nowrap">
          {locale === 'ar' ? 'ق E' : 'E'}
        </span>
      </Html>
      <Html position={[0, 0.15, DOME_RADIUS + 0.8]} center style={{ pointerEvents: 'none' }}>
        <span className="text-xs font-semibold text-slate-400 select-none whitespace-nowrap">
          {locale === 'ar' ? 'ج S' : 'S'}
        </span>
      </Html>
      <Html position={[-(DOME_RADIUS + 0.8), 0.15, 0]} center style={{ pointerEvents: 'none' }}>
        <span className="text-xs font-semibold text-slate-400 select-none whitespace-nowrap">
          {locale === 'ar' ? 'غ W' : 'W'}
        </span>
      </Html>

      {/* Qiblah Geodesic Vector & Asr Shadow Rings */}
      {toggles.qiblahAndAsrRings && (
        <>
          <Line points={qiblahRay} color="#10b981" lineWidth={2.5} />
          <Line
            points={shafiiRing}
            color={activeAsrMethod === 'Standard' ? '#f59e0b' : '#64748b'}
            lineWidth={activeAsrMethod === 'Standard' ? 1.8 : 1}
            dashed
            dashSize={0.25}
            gapSize={0.18}
          />
          <Line
            points={hanafiRing}
            color={activeAsrMethod === 'Hanafi' ? '#f59e0b' : '#475569'}
            lineWidth={activeAsrMethod === 'Hanafi' ? 1.8 : 1}
            dashed
            dashSize={0.25}
            gapSize={0.18}
          />
        </>
      )}

      {/* Central Gnomon Pillar OR Architectural Massing Block */}
      {!toggles.massingBlock ? (
        <group>
          <mesh position={[0, GNOMON_HEIGHT / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.045, 0.075, GNOMON_HEIGHT, 24]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.65} roughness={0.25} />
          </mesh>
          <mesh position={[0, GNOMON_HEIGHT + 0.06, 0]} castShadow>
            <sphereGeometry args={[0.09, 16, 16]} />
            <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.4} metalness={0.5} roughness={0.3} />
          </mesh>
        </group>
      ) : (
        <group>
          <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.6, 1.3, 1.6]} />
            <meshStandardMaterial color="#334155" metalness={0.25} roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.35, 0]} castShadow>
            <sphereGeometry args={[0.58, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#d97706" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0.95, GNOMON_HEIGHT / 2 + 0.35, -0.95]} castShadow>
            <cylinderGeometry args={[0.1, 0.14, GNOMON_HEIGHT + 0.7, 16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.3} roughness={0.6} />
          </mesh>
        </group>
      )}

      {/* Analytic Gnomon Shadow Vector highlight on ground plane */}
      {shadowLine && !toggles.massingBlock && (
        <Line points={shadowLine} color="#fbbf24" lineWidth={2} transparent opacity={0.75} />
      )}

      {/* Cached Annual Geometry: Solstice/Equinox Arcs, Translucent Band, & 24 Analemmas */}
      {annualMesh && toggles.annualBand && (
        <>
          <AnnualBandMesh summer={annualMesh.summerSolstice} winter={annualMesh.winterSolstice} />
          {splitAboveBelowSegments(annualMesh.summerSolstice).above.map((seg, i) => (
            <Line key={`ss-${i}`} points={seg} color="#f59e0b" lineWidth={1.3} transparent opacity={0.6} />
          ))}
          {splitAboveBelowSegments(annualMesh.equinox).above.map((seg, i) => (
            <Line key={`eq-${i}`} points={seg} color="#94a3b8" lineWidth={1.1} transparent opacity={0.45} />
          ))}
          {splitAboveBelowSegments(annualMesh.winterSolstice).above.map((seg, i) => (
            <Line key={`ws-${i}`} points={seg} color="#38bdf8" lineWidth={1.3} transparent opacity={0.6} />
          ))}
        </>
      )}

      {annualMesh && toggles.analemmas &&
        annualMesh.analemmas.map((an) => {
          const abovePts = an.points.filter((p) => p.altDeg >= -0.5);
          if (abovePts.length < 2) return null;
          const pts3 = abovePts.map((p) => altAzToTuple(p.altDeg, p.azDeg, DOME_RADIUS - 0.02));
          const topPt = abovePts.reduce((a, b) => (b.altDeg > a.altDeg ? b : a), abovePts[0]);
          const labelPos = altAzToTuple(topPt.altDeg + 2.5, topPt.azDeg, DOME_RADIUS + 0.15);
          return (
            <group key={`an-${an.hour}`}>
              <Line points={pts3} color="#cbd5e1" lineWidth={0.9} transparent opacity={0.24} />
              {topPt.altDeg > 8 && an.hour % 2 === 0 && (
                <Html position={labelPos} center style={{ pointerEvents: 'none' }}>
                  <span className="text-[10px] font-mono text-slate-500 select-none whitespace-nowrap">
                    {`${an.hour.toString().padStart(2, '0')}h`}
                  </span>
                </Html>
              )}
            </group>
          );
        })}

      {/* Current Day Arc: Gold above horizon, Dashed Indigo below horizon */}
      {daySegments.above.map((seg, i) => (
        <Line key={`day-up-${i}`} points={seg} color="#fbbf24" lineWidth={2.6} />
      ))}
      {toggles.belowHorizon &&
        daySegments.below.map((seg, i) => (
          <Line
            key={`day-dn-${i}`}
            points={seg}
            color="#6366f1"
            lineWidth={1.5}
            dashed
            dashSize={0.35}
            gapSize={0.25}
            transparent
            opacity={0.7}
          />
        ))}

      {/* Optional 3D Moon Arc (Hilal Mode) */}
      {toggles.moonArc && moonSegments && (
        <>
          {moonSegments.above.map((seg, i) => (
            <Line key={`moon-up-${i}`} points={seg} color="#7dd3fc" lineWidth={1.8} transparent opacity={0.85} />
          ))}
          {toggles.belowHorizon &&
            moonSegments.below.map((seg, i) => (
              <Line
                key={`moon-dn-${i}`}
                points={seg}
                color="#38bdf8"
                lineWidth={1}
                dashed
                dashSize={0.3}
                gapSize={0.25}
                transparent
                opacity={0.35}
              />
            ))}
        </>
      )}

      {/* Glowing Prayer & Qiblah Event Nodes */}
      {toggles.prayerNodes &&
        eventMarkers
          .filter((m) => PRIMARY_MARKERS.has(m.kind) && (toggles.belowHorizon || m.altDeg >= -1.0))
          .map((m) => {
            const pos = altAzToTuple(m.altDeg, m.azDeg);
            const col = EVENT_COLORS[m.kind] ?? '#fbbf24';
            return (
              <mesh
                key={m.kind}
                position={pos}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredMarker(m);
                }}
                onPointerOut={() => setHoveredMarker(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEventMinute?.(m.minuteOfDay);
                }}
              >
                <sphereGeometry args={[0.2, 16, 16]} />
                <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.8} />
              </mesh>
            );
          })}

      {hoveredMarker && (
        <Html position={altAzToTuple(hoveredMarker.altDeg + 4, hoveredMarker.azDeg)} center>
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-amber-400/40 text-[11px] text-slate-100 shadow-xl whitespace-nowrap pointer-events-none">
            <div className="font-semibold text-amber-300">{hoveredMarker.kind}</div>
            <div className="font-mono text-slate-300">
              {hoveredMarker.localTimeStr} · Alt {hoveredMarker.altDeg.toFixed(1)}° · Az{' '}
              {hoveredMarker.azDeg.toFixed(1)}°
            </div>
          </div>
        </Html>
      )}

      {/* Angle Guides (Sun vector ray, Altitude arc, Azimuth ground ray) */}
      {toggles.angleGuides && (
        <>
          <Line
            points={[
              [0, 0.05, 0],
              sunPos,
            ]}
            color={sunAbove ? '#fde047' : '#818cf8'}
            lineWidth={1.2}
            transparent
            opacity={0.5}
          />
          <Line points={azimuthRay} color="#f59e0b" lineWidth={1.2} transparent opacity={0.45} />
          {altitudeArc && (
            <Line points={altitudeArc} color="#fbbf24" lineWidth={1.3} transparent opacity={0.6} />
          )}
        </>
      )}

      {/* Live Sun Sphere */}
      <group position={sunPos}>
        <mesh>
          <sphereGeometry args={[0.42, 24, 24]} />
          <meshBasicMaterial color={sunAbove ? '#fef08a' : '#818cf8'} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.65, 24, 24]} />
          <meshBasicMaterial
            color={sunAbove ? '#f59e0b' : '#6366f1'}
            transparent
            opacity={0.25}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Live Moon Sphere (when Hilal Moon Arc enabled) */}
      {toggles.moonArc && moonPos && (
        <group position={moonPos}>
          <mesh>
            <sphereGeometry args={[0.28, 20, 20]} />
            <meshBasicMaterial color="#e0f2fe" />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.45, 20, 20]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.25} depthWrite={false} />
          </mesh>
        </group>
      )}
    </>
  );
}

export function SunPathDomeCanvas(props: SunPathDomeCanvasProps) {
  return (
    <div className="w-full h-full rounded-2xl overflow-hidden border border-slate-800/80 bg-[#050814]">
      <Canvas shadows camera={{ position: [15, 11.5, 15], fov: 42 }} dpr={[1, 2]}>
        <CelestialDomeScene {...props} />
      </Canvas>
    </div>
  );
}
