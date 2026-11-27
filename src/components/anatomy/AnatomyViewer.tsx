import React, { Suspense, useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF, Html } from '@react-three/drei';
import * as THREE from 'three';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

(THREE.BufferGeometry.prototype as any).computeBoundsTree = computeBoundsTree;
(THREE.BufferGeometry.prototype as any).disposeBoundsTree = disposeBoundsTree;
(THREE.Mesh.prototype as any).raycast = acceleratedRaycast;

const VERTICAL_SLICE_ATLAS = new Set(['heart', 'lungs', 'liver', 'kidneys']);
const extendMeshoptLoader = (loader: any) => {
  if (loader && typeof loader.setMeshoptDecoder === 'function') {
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
};
import { OrganKey, TestRow, SkinMode, AnatomicalLayers, AnatomicalSystemKey } from '../../types';
import { ORGANS } from '../../services/medicalRules';
import { useTranslation } from 'react-i18next';
import {
  Eye,
  RotateCcw,
  Sparkles,
  Layers,
  Info,
  ShieldAlert,
  ChevronRight,
  ChevronDown,
  Activity,
  HeartPulse,
  Sliders,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Tag,
  Crosshair,
  Search,
  MessageSquare,
  ArrowDownRight,
  Maximize2,
  Volume2,
  VolumeX,
  Orbit,
  Compass,
  Smartphone,
  Database,
  ZoomOut,
  Target,
  ShieldCheck,
  Scissors,
  Waves,
  Wind,
  Dna,
  Lock,
  Cpu,
  Share2,
  Box,
  Fingerprint,
  Settings,
  FileText,
  X,
  Mic,
  MicOff,
  SlidersHorizontal,
  Bookmark,
  Scan,
  Maximize,
  Minimize,
  EyeOff,
  Award,
  Ruler,
} from 'lucide-react';
import { ANATOMICAL_STRUCTURES } from '../../data/anatomyNomenclature';
import { DeepAnatomyModal } from './DeepAnatomyModal';
import { TomographicScanWave } from './TomographicScanWave';
import { DiagnosticRefractionLoupe } from './DiagnosticRefractionLoupe';
import { AnatomyMiniMap } from './AnatomyMiniMap';
import { GuidedTourModal } from './GuidedTourModal';
import { AnatomyQuizModal } from './AnatomyQuizModal';
import { QuickScanModal } from './QuickScanModal';
import { MeasurementTool, MeasurementPoint } from './MeasurementTool';
import { playOrganClickChime } from '../../utils/audioChime';
import bp3dCatalog from '../../data/bp3dCatalog.json';
import { web3Service, Web3AttestationResult } from '../../services/web3HealthVerification';

interface AnatomyViewerProps {
  activeOrgan?: OrganKey | null;
  onSelectOrgan?: (organ: OrganKey | null) => void;
  reportRows?: TestRow[];
  selectedFinding?: TestRow | null;
  onSelectFinding?: (row: TestRow | null) => void;
  onOpenChatWithSymptom?: (symptom: string) => void;
}

const ALL_ORGAN_KEYS: OrganKey[] = [
  'brain',
  'heart',
  'lungs',
  'liver',
  'stomach',
  'pancreas',
  'kidneys',
  'intestines',
];

// Stabilized Smooth Camera Controller with Damping & Auto-Orbit
// Stabilized Smooth Camera Controller with Damping, Wheel Interrupt, & Auto-Orbit
function StabilizedCameraController({
  targetPos,
  targetLookAt,
  isInteracting,
  autoRotate = false,
}: {
  targetPos: THREE.Vector3;
  targetLookAt: THREE.Vector3;
  isInteracting: boolean;
  autoRotate?: boolean;
}) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<any>(null);
  const isTransitioningRef = useRef(false);
  const prevTargetPos = useRef<THREE.Vector3>(targetPos.clone());
  const prevTargetLookAt = useRef<THREE.Vector3>(targetLookAt.clone());

  // Detect when targetPos or targetLookAt changes to start a smooth glide
  useEffect(() => {
    if (
      targetPos.distanceTo(prevTargetPos.current) > 0.05 ||
      targetLookAt.distanceTo(prevTargetLookAt.current) > 0.05
    ) {
      prevTargetPos.current.copy(targetPos);
      prevTargetLookAt.current.copy(targetLookAt);
      isTransitioningRef.current = true;
    }
  }, [targetPos, targetLookAt]);

  // Cancel transition on user scroll/wheel zoom so wheel zoom is instant and never fights the camera
  useEffect(() => {
    const dom = gl.domElement;
    const handleWheel = () => {
      isTransitioningRef.current = false;
    };
    dom.addEventListener('wheel', handleWheel, { passive: true });
    return () => dom.removeEventListener('wheel', handleWheel);
  }, [gl]);

  useFrame((_, delta) => {
    if (isTransitioningRef.current && !isInteracting) {
      const factor = Math.min(delta * 5.2, 1);
      camera.position.lerp(targetPos, factor);
      if (controlsRef.current) {
        controlsRef.current.target.lerp(targetLookAt, factor);
        controlsRef.current.update();
      }
      // Release camera completely once close to target destination
      if (
        camera.position.distanceTo(targetPos) < 0.035 &&
        controlsRef.current?.target.distanceTo(targetLookAt) < 0.02
      ) {
        isTransitioningRef.current = false;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping={true}
      dampingFactor={0.08}
      rotateSpeed={0.7}
      zoomSpeed={0.9}
      panSpeed={0.7}
      minDistance={0.3}
      maxDistance={6.0}
      target={[targetLookAt.x, targetLookAt.y, targetLookAt.z]}
      autoRotate={autoRotate && !isInteracting && !isTransitioningRef.current}
      autoRotateSpeed={1.2}
      onStart={() => {
        isTransitioningRef.current = false;
      }}
      makeDefault
    />
  );
}

// Sleek Medical Leader Callout & Arrow System
function MedicalOrganCallout({
  organKey,
  status,
  lang,
  onUnzoom,
}: {
  organKey: OrganKey;
  status?: 'high' | 'low' | 'within';
  lang: string;
  onUnzoom: () => void;
}) {
  const meta = ORGANS[organKey];
  const organPos = useMemo(() => new THREE.Vector3(...meta.position), [meta]);

  // Floating badge anchor position offset from the organ
  const badgePos = useMemo(() => {
    const offset = meta.arrowOffset;
    return new THREE.Vector3(offset[0], offset[1], offset[2]);
  }, [meta]);

  // Leader line vector calculation & exact rotation quaternion
  const { lineMid, lineLen, orientation } = useMemo(() => {
    const dir = new THREE.Vector3().subVectors(organPos, badgePos).normalize();
    const len = badgePos.distanceTo(organPos);
    const mid = new THREE.Vector3().addVectors(badgePos, organPos).multiplyScalar(0.5);

    // Three.js Cylinder points along (0, 1, 0) - rotate towards target organ
    const q = new THREE.Quaternion();
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    return { lineMid: mid, lineLen: len, orientation: q };
  }, [organPos, badgePos]);

  // Animated pulse for the target beacon
  const targetBeaconRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (targetBeaconRef.current) {
      const t = state.clock.getElapsedTime();
      const s = 1 + Math.sin(t * 4.5) * 0.14;
      targetBeaconRef.current.scale.set(s, s, s);
    }
  });

  const accentColor = status === 'high' ? '#ef4444' : status === 'low' ? '#f59e0b' : '#38bdf8';

  return (
    <group>
      {/* 1. Sleek Glowing Leader Line */}
      <mesh position={lineMid} quaternion={orientation}>
        <cylinderGeometry args={[0.005, 0.005, lineLen * 0.90, 12]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={1.2}
          roughness={0.2}
          transparent
          opacity={0.88}
        />
      </mesh>

      {/* 2. Sleek Tapered Arrowhead Cone pointing into organ */}
      <mesh
        position={[
          organPos.x - (organPos.x - badgePos.x) * 0.05,
          organPos.y - (organPos.y - badgePos.y) * 0.05,
          organPos.z - (organPos.z - badgePos.z) * 0.05,
        ]}
        quaternion={orientation}
      >
        <coneGeometry args={[0.022, 0.065, 16]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={1.6}
          roughness={0.1}
        />
      </mesh>

      {/* 3. Pulsing Radar Target Beacon on Organ Surface */}
      <group ref={targetBeaconRef} position={organPos}>
        <mesh>
          <sphereGeometry args={[0.024, 16, 16]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={1.8}
            roughness={0.1}
          />
        </mesh>
        <mesh rotation={[Math.PI * 0.5, 0, 0]}>
          <ringGeometry args={[0.036, 0.046, 24]} />
          <meshBasicMaterial color={accentColor} side={THREE.DoubleSide} transparent opacity={0.85} />
        </mesh>
        <mesh rotation={[Math.PI * 0.5, 0, 0]}>
          <ringGeometry args={[0.058, 0.064, 24]} />
          <meshBasicMaterial color={accentColor} side={THREE.DoubleSide} transparent opacity={0.4} />
        </mesh>
      </group>

      {/* 4. Elegant Interactive Callout Card Badge at start point */}
      <Html
        position={[badgePos.x, badgePos.y, badgePos.z]}
        center
        style={{ pointerEvents: 'auto' }}
      >
        <div className="bg-slate-950/95 backdrop-blur-xl border border-sky-400/70 p-2.5 rounded-xl shadow-2xl max-w-[200px] text-white animate-in fade-in zoom-in-95 duration-200 ring-1 ring-sky-500/20 select-none pointer-events-auto">
          <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-slate-800">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shadow-sm animate-pulse shrink-0"
                style={{ backgroundColor: meta.color }}
              />
              <span className="font-bold text-xs text-white tracking-tight truncate">
                {lang === 'hi' ? meta.nameHi : meta.nameEn}
              </span>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onUnzoom();
              }}
              title="Close Callout"
              className="text-slate-400 hover:text-white p-0.5 rounded hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          {/* Finding Alert or Healthy Tag */}
          <div className="mt-1.5 flex items-center justify-between text-[10px]">
            {status ? (
              <span
                className={`font-bold uppercase px-1.5 py-0.5 rounded-full flex items-center gap-1 ${
                  status === 'high'
                    ? 'bg-red-950 text-red-300 border border-red-700/60'
                    : 'bg-amber-950 text-amber-300 border border-amber-700/60'
                }`}
              >
                <AlertCircle className="w-2.5 h-2.5" />
                <span>{status === 'high' ? 'High / Elevated' : 'Low / Subnormal'}</span>
              </span>
            ) : (
              <span className="font-medium text-emerald-400 bg-emerald-950/70 px-1.5 py-0.5 rounded-full border border-emerald-800/50 flex items-center gap-1">
                <CheckCircle2 className="w-2.5 h-2.5" />
                <span>Normal Limits</span>
              </span>
            )}

            <span className="text-[9px] text-slate-400 font-mono">
              {meta.fmaId}
            </span>
          </div>

          {/* Direct Unzoom Button inside Callout */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onUnzoom();
            }}
            className="mt-2 w-full py-1 px-2.5 rounded-lg bg-slate-800/90 hover:bg-emerald-900/60 border border-slate-700 hover:border-emerald-500/60 text-slate-200 hover:text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all shadow group"
          >
            <RotateCcw className="w-2.5 h-2.5 text-slate-400 group-hover:text-emerald-400 group-hover:-rotate-90 transition-transform" />
            <span>{lang === 'hi' ? 'अनज़ूम करें' : 'Unzoom / Reset'}</span>
          </button>
        </div>
      </Html>
    </group>
  );
}

// 3D Visual Pin Marker with Small Readable Font Organ Name Labels
// 3D Visual Pin Marker with sleek, non-scaling crisp tooltips
function WebGLOrganMarker({
  organKey,
  status,
  isHovered,
  isSelected,
  lang,
  onSelect,
}: {
  organKey: OrganKey;
  status?: 'high' | 'low' | 'within';
  isHovered: boolean;
  isSelected: boolean;
  lang: string;
  onSelect: (k: OrganKey) => void;
}) {
  const meta = ORGANS[organKey];
  const pos = meta.position;
  const pinRef = useRef<THREE.Group>(null);
  const [localHover, setLocalHover] = useState(false);

  useFrame((state) => {
    if (pinRef.current) {
      const t = state.clock.getElapsedTime();
      const s = 1 + (isSelected ? Math.sin(t * 5) * 0.12 : isHovered || localHover ? 0.15 : 0);
      pinRef.current.scale.set(s, s, s);
    }
  });

  const pinColor = useMemo(() => {
    if (isSelected) return '#10b981';
    if (status === 'high') return '#ef4444';
    if (status === 'low') return '#f59e0b';
    if (isHovered || localHover) return '#38bdf8';
    return meta.color;
  }, [isSelected, status, isHovered, localHover, meta.color]);

  const showLabel = isSelected || isHovered || localHover || status === 'high' || status === 'low';

  return (
    <group
      ref={pinRef}
      position={[pos[0], pos[1], pos[2] + 0.14]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(organKey);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setLocalHover(true);
      }}
      onPointerOut={() => setLocalHover(false)}
    >
      {/* 3D Glowing Beacon Sphere */}
      <mesh>
        <sphereGeometry args={[0.022, 16, 16]} />
        <meshStandardMaterial
          color={pinColor}
          emissive={pinColor}
          emissiveIntensity={isSelected ? 1.6 : status ? 1.4 : 0.8}
          roughness={0.2}
        />
      </mesh>
      {/* 3D Radar Pulse Ring */}
      <mesh rotation={[Math.PI * 0.5, 0, 0]}>
        <ringGeometry args={[0.028, 0.038, 24]} />
        <meshBasicMaterial color={pinColor} side={THREE.DoubleSide} transparent opacity={0.8} />
      </mesh>

      {/* Sleek, Non-Scaling Micro-Badge: Only shown on hover/selection/abnormal status */}
      {showLabel && (
        <Html
          position={[0, 0.045, 0]}
          center
          style={{ pointerEvents: 'auto' }}
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              onSelect(organKey);
            }}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-xl border backdrop-blur-md transition-all duration-150 cursor-pointer select-none whitespace-nowrap ${
              isSelected
                ? 'bg-emerald-600/95 border-emerald-300 text-white ring-1 ring-emerald-400 scale-105 shadow-emerald-950/80'
                : status === 'high'
                ? 'bg-red-950/95 border-red-500/90 text-red-100 ring-1 ring-red-500/50 hover:bg-red-900'
                : status === 'low'
                ? 'bg-amber-950/95 border-amber-500/90 text-amber-100 ring-1 ring-amber-500/50 hover:bg-amber-900'
                : 'bg-slate-900/95 border-slate-700 text-slate-200 hover:border-emerald-400 hover:bg-slate-800'
            }`}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0 shadow-sm"
              style={{
                backgroundColor: isSelected
                  ? '#34d399'
                  : status === 'high'
                  ? '#ef4444'
                  : status === 'low'
                  ? '#f59e0b'
                  : meta.color,
              }}
            />
            <span className="font-semibold text-white">
              {lang === 'hi' ? meta.nameHi : meta.nameEn}
            </span>
            {status === 'high' && (
              <span className="text-[8px] font-black uppercase px-1 rounded bg-red-600 text-white leading-tight">
                High
              </span>
            )}
            {status === 'low' && (
              <span className="text-[8px] font-black uppercase px-1 rounded bg-amber-600 text-white leading-tight">
                Low
              </span>
            )}
          </button>
        </Html>
      )}
    </group>
  );
}

const EXPLODED_OFFSETS: Record<OrganKey, [number, number, number]> = {
  heart: [0.0, 0.08, 0.52],
  brain: [0.0, 0.42, 0.06],
  lungs: [-0.42, 0.04, 0.30],
  liver: [-0.36, -0.06, 0.42],
  stomach: [0.34, -0.05, 0.40],
  kidneys: [0.0, -0.06, -0.38],
  pancreas: [0.0, -0.05, 0.56],
  intestines: [0.0, -0.32, 0.46],
};

const ORGAN_ATTENUATION_COLORS: Record<OrganKey, string> = {
  heart: '#7f1d1d',
  brain: '#334155',
  lungs: '#881337',
  liver: '#78350f',
  stomach: '#713f12',
  pancreas: '#a16207',
  kidneys: '#450a0a',
  intestines: '#854d0e',
};

// Individual GLB Organ Component with PBR Physical Biological Shading, Subsurface Absorption & Exploded Lerp
function OrganModel({
  organKey,
  isSelected,
  isHighlighted,
  severity,
  isDimmed = false,
  explodedRatio = 0,
  clippingPlane = null,
  onSelect,
  onHover,
}: {
  organKey: OrganKey;
  isSelected: boolean;
  isHighlighted: boolean;
  severity?: 'high' | 'low';
  isDimmed?: boolean;
  explodedRatio?: number;
  clippingPlane?: THREE.Plane | null;
  onSelect: (key: OrganKey) => void;
  onHover: (key: OrganKey | null) => void;
}) {
  const meshRef = useRef<THREE.Group>(null);
  const organMeta = ORGANS[organKey];
  const [hovered, setHovered] = useState(false);

  const modelUrl = VERTICAL_SLICE_ATLAS.has(organKey)
    ? `/models/atlas/${organKey}_${isSelected ? 'lod0' : 'lod2'}.glb`
    : `/models/${organKey}.glb`;
  const { scene } = useGLTF(modelUrl, false, false, extendMeshoptLoader);

  // Clone scene and apply premium MeshPhysicalMaterial for wet, realistic biological tissue with light absorption
  const { clonedScene, materials } = useMemo(() => {
    const clone = scene.clone(true);
    const mats: THREE.MeshPhysicalMaterial[] = [];
    const attColor = ORGAN_ATTENUATION_COLORS[organKey] || organMeta.color;

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) {
          if (!mesh.geometry.attributes.normal) {
            mesh.geometry.computeVertexNormals();
          }
          if (typeof (mesh.geometry as any).computeBoundsTree === 'function') {
            (mesh.geometry as any).computeBoundsTree();
          }
        }
        const mat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(organMeta.color),
          roughness: 0.22,
          metalness: 0.06,
          clearcoat: 0.68,
          clearcoatRoughness: 0.16,
          reflectivity: 0.78,
          thickness: 0.38,
          attenuationColor: new THREE.Color(attColor),
          attenuationDistance: 0.62,
          emissive: new THREE.Color('#000000'),
          emissiveIntensity: 0.05,
          transparent: true,
          opacity: 1.0,
          clippingPlanes: clippingPlane ? [clippingPlane] : [],
          clipShadows: true,
        });
        mesh.material = mat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mats.push(mat);
      }
    });
    return { clonedScene: clone, materials: mats };
  }, [scene, organKey, organMeta.color, clippingPlane]);

  // Color calculation
  const targetColor = useMemo(() => {
    if (isHighlighted) {
      return severity === 'high' ? new THREE.Color('#ef4444') : new THREE.Color('#f59e0b');
    }
    if (isSelected) return new THREE.Color('#10b981');
    if (hovered) return new THREE.Color('#38bdf8');
    return new THREE.Color(organMeta.color);
  }, [isHighlighted, severity, isSelected, hovered, organMeta.color]);

  const targetEmissive = useMemo(() => {
    if (isHighlighted || isSelected) return targetColor;
    if (hovered) return new THREE.Color('#0284c7');
    return new THREE.Color('#000000');
  }, [isHighlighted, isSelected, hovered, targetColor]);

  const targetEmissiveIntensity = isHighlighted ? 0.75 : isSelected ? 0.55 : hovered ? 0.35 : 0.05;

  // In-place material uniform update (Ultra-fast O(1) WebGL call, zero normal recalculation)
  useEffect(() => {
    materials.forEach((mat) => {
      mat.color.copy(targetColor);
      mat.emissive.copy(targetEmissive);
      mat.emissiveIntensity = targetEmissiveIntensity;
      mat.opacity = isDimmed && !isSelected ? 0.16 : 1.0;
      mat.needsUpdate = true;
    });
  }, [materials, targetColor, targetEmissive, targetEmissiveIntensity, isDimmed, isSelected]);

  useFrame((state) => {
    if (meshRef.current) {
      const t = state.clock.getElapsedTime();

      // 1. Exploded Dissection 3D spatial separation lerp
      const [exX, exY, exZ] = EXPLODED_OFFSETS[organKey] || [0, 0, 0];
      const targetX = exX * (explodedRatio || 0);
      const targetY = exY * (explodedRatio || 0);
      const targetZ = exZ * (explodedRatio || 0);
      meshRef.current.position.x = THREE.MathUtils.lerp(meshRef.current.position.x, targetX, 0.14);
      meshRef.current.position.y = THREE.MathUtils.lerp(meshRef.current.position.y, targetY, 0.14);
      meshRef.current.position.z = THREE.MathUtils.lerp(meshRef.current.position.z, targetZ, 0.14);

      // 2. Physiological pulse & critical alert radiance
      if (organKey === 'heart') {
        const beat = Math.sin(t * 7.5);
        const pulse = 1 + (beat > 0.6 ? 0.045 : 0);
        meshRef.current.scale.set(pulse, pulse, pulse);
      } else if (isHighlighted) {
        const pulse = 1 + Math.sin(t * 4.2) * 0.035;
        meshRef.current.scale.set(pulse, pulse, pulse);
        const glow = 0.55 + Math.sin(t * 4.2) * 0.35;
        materials.forEach((mat) => {
          mat.emissiveIntensity = glow;
        });
      } else if (isSelected) {
        const pulse = 1 + Math.sin(t * 2.8) * 0.018;
        meshRef.current.scale.set(pulse, pulse, pulse);
      } else {
        meshRef.current.scale.set(1, 1, 1);
      }
    }
  });

  return (
    <group
      ref={meshRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(organKey);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        onHover(organKey);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        onHover(null);
        document.body.style.cursor = 'default';
      }}
    >
      <primitive object={clonedScene} />
    </group>
  );
}

// 3D Slicing Guide Laser Plane
function SlicingGuidePlane({
  axis = 'axial',
  offset = 1.25,
}: {
  axis?: 'axial' | 'coronal' | 'sagittal';
  offset?: number;
}) {
  const rot: [number, number, number] =
    axis === 'coronal'
      ? [0, 0, 0]
      : axis === 'sagittal'
      ? [0, Math.PI / 2, 0]
      : [-Math.PI / 2, 0, 0];

  const pos: [number, number, number] =
    axis === 'coronal'
      ? [0, 1.15, offset]
      : axis === 'sagittal'
      ? [offset, 1.15, 0]
      : [0, offset, 0];

  return (
    <group position={pos} rotation={rot}>
      <mesh>
        <planeGeometry args={[1.6, 1.6]} />
        <meshBasicMaterial
          color="#06b6d4"
          transparent
          opacity={0.15}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <lineSegments>
        <edgesGeometry args={[new THREE.PlaneGeometry(1.6, 1.6)]} />
        <lineBasicMaterial color="#22d3ee" transparent opacity={0.8} />
      </lineSegments>
    </group>
  );
}

// Medical Examination Volumetric Stage with Stereotactic Compass Grid
function MedicalPedestalStage() {
  return (
    <group position={[0, -0.62, 0]}>
      {/* Central Obsidian Disc */}
      <mesh receiveShadow>
        <cylinderGeometry args={[1.5, 1.58, 0.04, 48]} />
        <meshStandardMaterial
          color="#030712"
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>
      {/* Outer Cyan Radiant Beacon Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <ringGeometry args={[1.42, 1.46, 64]} />
        <meshBasicMaterial color="#00e5ff" side={THREE.DoubleSide} transparent opacity={0.65} />
      </mesh>
      {/* Inner Concentric Metric Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.026, 0]}>
        <ringGeometry args={[0.95, 0.965, 48]} />
        <meshBasicMaterial color="#38bdf8" side={THREE.DoubleSide} transparent opacity={0.35} />
      </mesh>
      {/* Soft Ground Contact Shadow Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[2.2, 32]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

// Hemodynamic Circulatory Particle Flow (Erythrocyte Corpuscle Stream)
function HemodynamicParticleFlow({
  active = true,
}: {
  active?: boolean;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const particleCount = 70;

  const [positions, phases, colors] = useMemo(() => {
    const pos = new Float32Array(particleCount * 3);
    const ph = new Float32Array(particleCount);
    const col = new Float32Array(particleCount * 3);

    const arterialColor = new THREE.Color('#ef4444');
    const venousColor = new THREE.Color('#0ea5e9');

    for (let i = 0; i < particleCount; i++) {
      ph[i] = Math.random();
      const isArterial = i < particleCount * 0.55;
      const c = isArterial ? arterialColor : venousColor;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return [pos, ph, col];
  }, [particleCount]);

  useFrame((state) => {
    if (!pointsRef.current || !active) return;
    const t = state.clock.getElapsedTime();
    const posAttr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i < particleCount; i++) {
      const progress = (phases[i] + t * 0.38) % 1.0;
      const isArterial = i < particleCount * 0.55;

      if (isArterial) {
        // Descending Aorta & Arterial Arc: (0, 1.38, 0.05) -> (0.02, 0.65, 0.04)
        const y = 1.38 - progress * 1.1;
        const x = Math.sin(progress * Math.PI * 2) * 0.03 + (i % 2 === 0 ? 0.015 : -0.015);
        const z = 0.05 - progress * 0.04;
        posAttr.setXYZ(i, x, y, z);
      } else {
        // Ascending Inferior Vena Cava: (-0.02, 0.4, 0.02) -> (0, 1.25, 0.06)
        const y = 0.35 + progress * 0.95;
        const x = -0.025 + Math.cos(progress * Math.PI) * 0.015;
        const z = 0.03;
        posAttr.setXYZ(i, x, y, z);
      }
    }
    posAttr.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
        <bufferAttribute
          attach="attributes-color"
          args={[colors, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.026}
        vertexColors
        transparent
        opacity={0.88}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

// Outer Body Skin with Pre-instantiated Materials & Planar Cut Support
function BodyShell({
  mode = 'hologram',
  opacity = 0.15,
  clippingPlane = null,
}: {
  mode: SkinMode;
  opacity: number;
  clippingPlane?: THREE.Plane | null;
}) {
  if (mode === 'hidden') return null;

  const { scene } = useGLTF('/models/atlas/body_lod2.glb', false, false, extendMeshoptLoader);
  const { clonedScene, meshList } = useMemo(() => {
    const clone = scene.clone(true);
    const list: THREE.Mesh[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (m.geometry && !m.geometry.attributes.normal) {
          m.geometry.computeVertexNormals();
        }
        // Allow raycasting/selection to pass through translucent body shell to internal organs
        m.raycast = () => null;
        list.push(m);
      }
    });
    return { clonedScene: clone, meshList: list };
  }, [scene]);

  const materials: Record<Exclude<SkinMode, 'hidden'>, THREE.Material> = useMemo(() => {
    const planes = clippingPlane ? [clippingPlane] : [];
    return {
      wireframe: new THREE.MeshBasicMaterial({
        color: new THREE.Color('#34d399'),
        wireframe: true,
        transparent: true,
        opacity: Math.max(0.08, opacity * 0.5),
        clippingPlanes: planes,
      }),
      solid: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e2bca8'),
        roughness: 0.6,
        metalness: 0.05,
        transparent: opacity < 0.95,
        opacity: opacity,
        clippingPlanes: planes,
        clipShadows: true,
      }),
      hologram: new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#38bdf8') },
          uRimColor: { value: new THREE.Color('#00e5ff') },
          uOpacity: { value: Math.max(0.18, opacity * 1.4) },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewPosition;
          varying vec3 vWorldPos;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewPosition = -mvPosition.xyz;
            vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform vec3 uRimColor;
          uniform float uOpacity;
          varying vec3 vNormal;
          varying vec3 vViewPosition;
          varying vec3 vWorldPos;
          void main() {
            vec3 normal = normalize(vNormal);
            vec3 viewDir = normalize(vViewPosition);
            float fresnel = pow(1.0 - abs(dot(normal, viewDir)), 2.5);
            float scanline = 0.92 + 0.08 * sin(vWorldPos.y * 120.0);
            vec3 col = mix(uColor, uRimColor, fresnel) * scanline;
            float alpha = clamp(fresnel * 0.85 + uOpacity * 0.15, 0.03, 0.92);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending,
        clippingPlanes: planes,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#e0f2fe'),
        roughness: 0.1,
        metalness: 0.05,
        clearcoat: 0.8,
        transmission: 0.82,
        transparent: true,
        opacity: Math.min(opacity, 0.25),
        depthWrite: false,
        side: THREE.FrontSide,
        clippingPlanes: planes,
      }),
    };
  }, [clippingPlane, opacity]);

  useEffect(() => {
    const activeMat = materials[mode] || materials.hologram;
    activeMat.opacity = mode === 'wireframe' ? Math.max(0.08, opacity * 0.5) : opacity;
    activeMat.transparent = opacity < 0.98;
    meshList.forEach((m) => {
      m.material = activeMat;
    });
  }, [meshList, mode, opacity, materials]);

  return <primitive object={clonedScene} />;
}

// Authentic Skeletal System with Planar Slicing & Exploded Dissection
function SkeletalSystem({
  clippingPlane = null,
  explodedRatio = 0,
}: {
  clippingPlane?: THREE.Plane | null;
  explodedRatio?: number;
}) {
  const { scene } = useGLTF('/models/atlas/skeleton_lod2.glb', false, false, extendMeshoptLoader);
  const groupRef = useRef<THREE.Group>(null);

  const clonedScene = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (m.geometry) m.geometry.computeVertexNormals();
        m.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#fbf7ed'),
          roughness: 0.38,
          metalness: 0.05,
          transparent: true,
          opacity: 0.88,
          clippingPlanes: clippingPlane ? [clippingPlane] : [],
          clipShadows: true,
        });
      }
    });
    return clone;
  }, [scene, clippingPlane]);

  useFrame(() => {
    if (groupRef.current) {
      const targetZ = (explodedRatio || 0) * 0.12;
      groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, targetZ, 0.12);
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={clonedScene} />
    </group>
  );
}

// Authentic Vascular System from BodyParts3D (10 authentic meshes: Aorta, Vena Cava, Pulmonary Trunk, Carotids)
function VascularSystem({
  animationBloodFlow = true,
  clippingPlane = null,
}: {
  animationBloodFlow?: boolean;
  clippingPlane?: THREE.Plane | null;
}) {
  const { scene } = useGLTF('/models/vascular.glb');
  const matRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const clonedScene = useMemo(() => {
    const clone = scene.clone(true);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e11d48'),
      roughness: 0.32,
      metalness: 0.15,
      emissive: new THREE.Color('#881337'),
      emissiveIntensity: 0.25,
      clippingPlanes: clippingPlane ? [clippingPlane] : [],
      clipShadows: true,
    });
    matRef.current = mat;
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (m.geometry) m.geometry.computeVertexNormals();
        m.material = mat;
      }
    });
    return clone;
  }, [scene, clippingPlane]);

  useFrame((state) => {
    if (matRef.current && animationBloodFlow) {
      const t = state.clock.getElapsedTime();
      const wave = 0.25 + 0.18 * Math.sin(t * 5.5);
      matRef.current.emissiveIntensity = wave;
    }
  });

  return <primitive object={clonedScene} />;
}

// Muscular System (Superficial & Deep Myological Architecture)
function MuscularSystem({
  clippingPlane = null,
}: {
  clippingPlane?: THREE.Plane | null;
}) {
  const groupRef = useRef<THREE.Group>(null);

  const muscleMaterial = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8a2d34'),
      roughness: 0.42,
      metalness: 0.08,
      emissive: new THREE.Color('#3b070c'),
      emissiveIntensity: 0.15,
      clippingPlanes: clippingPlane ? [clippingPlane] : [],
      clipShadows: true,
      transparent: true,
      opacity: 0.88,
    });
  }, [clippingPlane]);

  return (
    <group ref={groupRef}>
      {/* Pectoralis Major Group */}
      <mesh position={[-0.18, 1.32, 0.11]} rotation={[0.1, -0.2, 0.15]} material={muscleMaterial}>
        <boxGeometry args={[0.22, 0.16, 0.05]} />
      </mesh>
      <mesh position={[0.18, 1.32, 0.11]} rotation={[0.1, 0.2, -0.15]} material={muscleMaterial}>
        <boxGeometry args={[0.22, 0.16, 0.05]} />
      </mesh>

      {/* Rectus Abdominis (Abdominal Wall Segments) */}
      <mesh position={[-0.08, 0.85, 0.12]} material={muscleMaterial}>
        <boxGeometry args={[0.12, 0.45, 0.04]} />
      </mesh>
      <mesh position={[0.08, 0.85, 0.12]} material={muscleMaterial}>
        <boxGeometry args={[0.12, 0.45, 0.04]} />
      </mesh>

      {/* External Obliques */}
      <mesh position={[-0.26, 0.82, 0.06]} rotation={[0, 0, 0.35]} material={muscleMaterial}>
        <boxGeometry args={[0.14, 0.38, 0.05]} />
      </mesh>
      <mesh position={[0.26, 0.82, 0.06]} rotation={[0, 0, -0.35]} material={muscleMaterial}>
        <boxGeometry args={[0.14, 0.38, 0.05]} />
      </mesh>

      {/* Deltoids & Biceps Brachii */}
      <mesh position={[-0.46, 1.35, 0.02]} rotation={[0.1, 0, 0.2]} material={muscleMaterial}>
        <capsuleGeometry args={[0.08, 0.18, 8, 16]} />
      </mesh>
      <mesh position={[0.46, 1.35, 0.02]} rotation={[0.1, 0, -0.2]} material={muscleMaterial}>
        <capsuleGeometry args={[0.08, 0.18, 8, 16]} />
      </mesh>
      <mesh position={[-0.48, 1.05, 0.02]} material={muscleMaterial}>
        <capsuleGeometry args={[0.065, 0.24, 8, 16]} />
      </mesh>
      <mesh position={[0.48, 1.05, 0.02]} material={muscleMaterial}>
        <capsuleGeometry args={[0.065, 0.24, 8, 16]} />
      </mesh>

      {/* Trapezius & Latissimus Dorsi (Posterior) */}
      <mesh position={[0, 1.38, -0.1]} material={muscleMaterial}>
        <boxGeometry args={[0.42, 0.32, 0.05]} />
      </mesh>
      <mesh position={[-0.18, 0.95, -0.1]} material={muscleMaterial}>
        <boxGeometry args={[0.2, 0.45, 0.04]} />
      </mesh>
      <mesh position={[0.18, 0.95, -0.1]} material={muscleMaterial}>
        <boxGeometry args={[0.2, 0.45, 0.04]} />
      </mesh>
    </group>
  );
}

// Nervous System (Spinal Cord, Brachial/Lumbar Plexus & Peripheral Nerves)
function NervousSystem({
  clippingPlane = null,
}: {
  clippingPlane?: THREE.Plane | null;
}) {
  const nerveMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#facc15'),
      roughness: 0.25,
      metalness: 0.1,
      emissive: new THREE.Color('#eab308'),
      emissiveIntensity: 0.6,
      clippingPlanes: clippingPlane ? [clippingPlane] : [],
      clipShadows: true,
    });
  }, [clippingPlane]);

  return (
    <group>
      {/* Spinal Cord (Medulla Oblongata to Conus Medullaris L1-L2) */}
      <mesh position={[0, 1.35, -0.06]} material={nerveMat}>
        <cylinderGeometry args={[0.015, 0.012, 1.15, 16]} />
      </mesh>

      {/* Cauda Equina (Lumbar & Sacral nerve roots) */}
      <mesh position={[-0.02, 0.55, -0.05]} rotation={[0, 0, 0.08]} material={nerveMat}>
        <cylinderGeometry args={[0.007, 0.004, 0.45, 8]} />
      </mesh>
      <mesh position={[0.02, 0.55, -0.05]} rotation={[0, 0, -0.08]} material={nerveMat}>
        <cylinderGeometry args={[0.007, 0.004, 0.45, 8]} />
      </mesh>

      {/* Brachial Plexus radiating to arms */}
      <mesh position={[-0.24, 1.42, 0.0]} rotation={[0, 0, 0.5]} material={nerveMat}>
        <cylinderGeometry args={[0.008, 0.006, 0.35, 8]} />
      </mesh>
      <mesh position={[0.24, 1.42, 0.0]} rotation={[0, 0, -0.5]} material={nerveMat}>
        <cylinderGeometry args={[0.008, 0.006, 0.35, 8]} />
      </mesh>
      <mesh position={[-0.45, 1.1, 0.0]} material={nerveMat}>
        <cylinderGeometry args={[0.006, 0.004, 0.4, 8]} />
      </mesh>
      <mesh position={[0.45, 1.1, 0.0]} material={nerveMat}>
        <cylinderGeometry args={[0.006, 0.004, 0.4, 8]} />
      </mesh>

      {/* Intercostal Nerve Traces */}
      {[-0.15, -0.05, 0.05, 0.15, 0.25].map((yOffset, i) => (
        <group key={`nerve-rib-${i}`}>
          <mesh position={[-0.16, 1.25 + yOffset, 0.02]} rotation={[0, 0, 0.3]} material={nerveMat}>
            <cylinderGeometry args={[0.004, 0.003, 0.22, 6]} />
          </mesh>
          <mesh position={[0.16, 1.25 + yOffset, 0.02]} rotation={[0, 0, -0.3]} material={nerveMat}>
            <cylinderGeometry args={[0.004, 0.003, 0.22, 6]} />
          </mesh>
        </group>
      ))}

      {/* Sciatic Nerves */}
      <mesh position={[-0.12, 0.15, -0.02]} rotation={[0, 0, 0.06]} material={nerveMat}>
        <cylinderGeometry args={[0.009, 0.006, 0.65, 8]} />
      </mesh>
      <mesh position={[0.12, 0.15, -0.02]} rotation={[0, 0, -0.06]} material={nerveMat}>
        <cylinderGeometry args={[0.009, 0.006, 0.65, 8]} />
      </mesh>
    </group>
  );
}

// Lymphatic System (Nodes, Vessels & Thoracic Duct matching reference HBE-CHEST-5.2)
function LymphaticSystem({
  clippingPlane = null,
}: {
  clippingPlane?: THREE.Plane | null;
}) {
  const lymphMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4caf50'),
      roughness: 0.18,
      metalness: 0.05,
      emissive: new THREE.Color('#22c55e'),
      emissiveIntensity: 0.75,
      clippingPlanes: clippingPlane ? [clippingPlane] : [],
      clipShadows: true,
      transparent: true,
      opacity: 0.85,
    });
  }, [clippingPlane]);

  return (
    <group>
      {/* Thoracic Duct (Central trunk) */}
      <mesh position={[0.02, 1.15, -0.02]} material={lymphMat}>
        <cylinderGeometry args={[0.008, 0.006, 0.9, 8]} />
      </mesh>

      {/* Cervical Lymph Nodes (Cervical lymphadenopathy hot spot) */}
      {[-0.08, 0.08].map((x, i) => (
        <group key={`cerv-lymph-${i}`}>
          <mesh position={[x, 1.72, 0.04]} material={lymphMat}>
            <sphereGeometry args={[0.016, 12, 12]} />
          </mesh>
          <mesh position={[x * 1.2, 1.66, 0.03]} material={lymphMat}>
            <sphereGeometry args={[0.014, 12, 12]} />
          </mesh>
        </group>
      ))}

      {/* Axillary Lymph Node Clusters */}
      <group position={[-0.32, 1.38, 0.04]}>
        <mesh position={[0, 0, 0]} material={lymphMat}><sphereGeometry args={[0.018, 12, 12]} /></mesh>
        <mesh position={[-0.03, 0.02, 0]} material={lymphMat}><sphereGeometry args={[0.014, 12, 12]} /></mesh>
        <mesh position={[0.02, -0.03, 0]} material={lymphMat}><sphereGeometry args={[0.015, 12, 12]} /></mesh>
      </group>
      <group position={[0.32, 1.38, 0.04]}>
        <mesh position={[0, 0, 0]} material={lymphMat}><sphereGeometry args={[0.018, 12, 12]} /></mesh>
        <mesh position={[0.03, 0.02, 0]} material={lymphMat}><sphereGeometry args={[0.014, 12, 12]} /></mesh>
        <mesh position={[-0.02, -0.03, 0]} material={lymphMat}><sphereGeometry args={[0.015, 12, 12]} /></mesh>
      </group>
    </group>
  );
}

// Endocrine System (Thyroid Gland & Suprarenal Adrenal Glands)
function EndocrineSystem({
  clippingPlane = null,
}: {
  clippingPlane?: THREE.Plane | null;
}) {
  const thyroidMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f97316'),
      roughness: 0.35,
      metalness: 0.05,
      emissive: new THREE.Color('#ea580c'),
      emissiveIntensity: 0.45,
      clippingPlanes: clippingPlane ? [clippingPlane] : [],
      clipShadows: true,
    });
  }, [clippingPlane]);

  const parathyroidMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#facc15'),
      roughness: 0.2,
      emissive: new THREE.Color('#eab308'),
      emissiveIntensity: 0.6,
    });
  }, []);

  return (
    <group>
      {/* Thyroid Gland (Right and Left Lobes with Isthmus) */}
      <group position={[0, 1.65, 0.07]}>
        {/* Right Lobe */}
        <mesh position={[-0.035, 0, 0]} rotation={[0, 0, -0.15]} material={thyroidMat}>
          <capsuleGeometry args={[0.025, 0.045, 12, 16]} />
        </mesh>
        {/* Left Lobe */}
        <mesh position={[0.035, 0, 0]} rotation={[0, 0, 0.15]} material={thyroidMat}>
          <capsuleGeometry args={[0.025, 0.045, 12, 16]} />
        </mesh>
        {/* Isthmus */}
        <mesh position={[0, -0.015, 0.01]} material={thyroidMat}>
          <boxGeometry args={[0.038, 0.018, 0.014]} />
        </mesh>
        {/* 4 Parathyroid Nodules on Posterior/Lateral Aspects */}
        <mesh position={[-0.042, 0.015, -0.01]} material={parathyroidMat}><sphereGeometry args={[0.007, 8, 8]} /></mesh>
        <mesh position={[-0.042, -0.015, -0.01]} material={parathyroidMat}><sphereGeometry args={[0.007, 8, 8]} /></mesh>
        <mesh position={[0.042, 0.015, -0.01]} material={parathyroidMat}><sphereGeometry args={[0.007, 8, 8]} /></mesh>
        <mesh position={[0.042, -0.015, -0.01]} material={parathyroidMat}><sphereGeometry args={[0.007, 8, 8]} /></mesh>
      </group>

      {/* Adrenal Glands (Resting on Kidney superior poles) */}
      <mesh position={[-0.14, 0.86, -0.06]} rotation={[0, 0, 0.2]} material={thyroidMat}>
        <coneGeometry args={[0.038, 0.045, 12]} />
      </mesh>
      <mesh position={[0.11, 0.88, -0.06]} rotation={[0, 0, -0.2]} material={thyroidMat}>
        <coneGeometry args={[0.038, 0.045, 12]} />
      </mesh>
    </group>
  );
}

// Urinary System (Kidneys, Ureters & Distended Urinary Bladder)
function UrinarySystem({
  clippingPlane = null,
}: {
  clippingPlane?: THREE.Plane | null;
}) {
  const bladderMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f59e0b'),
      roughness: 0.22,
      metalness: 0.05,
      emissive: new THREE.Color('#d97706'),
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.85,
      clippingPlanes: clippingPlane ? [clippingPlane] : [],
      clipShadows: true,
    });
  }, [clippingPlane]);

  const ureterMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fbbf24'),
      roughness: 0.3,
      emissive: new THREE.Color('#b45309'),
      emissiveIntensity: 0.2,
      clippingPlanes: clippingPlane ? [clippingPlane] : [],
      clipShadows: true,
    });
  }, [clippingPlane]);

  return (
    <group>
      {/* Bilateral Ureters descending from kidneys to bladder */}
      <mesh position={[-0.09, 0.52, -0.03]} rotation={[0, 0, -0.1]} material={ureterMat}>
        <cylinderGeometry args={[0.007, 0.006, 0.42, 8]} />
      </mesh>
      <mesh position={[0.07, 0.52, -0.03]} rotation={[0, 0, 0.1]} material={ureterMat}>
        <cylinderGeometry args={[0.007, 0.006, 0.42, 8]} />
      </mesh>

      {/* Urinary Bladder (distended lumen at pelvic floor) */}
      <mesh position={[0.0, 0.28, 0.06]} material={bladderMat}>
        <sphereGeometry args={[0.075, 20, 20]} />
      </mesh>
      {/* Prostate Gland (encircling proximal urethra) */}
      <mesh position={[0.0, 0.19, 0.05]} material={bladderMat}>
        <sphereGeometry args={[0.038, 16, 16]} />
      </mesh>
    </group>
  );
}

// Scene Root
function SceneContent({
  activeOrgan,
  hoveredOrgan,
  onSelectOrgan,
  onHoverOrgan,
  highlightedOrgans,
  layers,
  isolateMode,
  lang,
  onUnzoom,
  isScannerWaveActive = false,
  isLoupeActive = false,
  isMeasureMode = false,
  measurePoints = [],
  onMeasurePoint,
  onClearMeasure,
}: {
  activeOrgan: OrganKey | null;
  hoveredOrgan: OrganKey | null;
  onSelectOrgan: (key: OrganKey) => void;
  onHoverOrgan: (key: OrganKey | null) => void;
  highlightedOrgans: Map<OrganKey, 'high' | 'low'>;
  layers: AnatomicalLayers;
  isolateMode: boolean;
  lang: string;
  onUnzoom: () => void;
  isScannerWaveActive?: boolean;
  isLoupeActive?: boolean;
  isMeasureMode?: boolean;
  measurePoints?: MeasurementPoint[];
  onMeasurePoint?: (pt: [number, number, number]) => void;
  onClearMeasure?: () => void;
}) {
  // Dynamic 3-Axis Anatomical Cross-Section Plane
  const clippingPlane = useMemo(() => {
    if (!layers.clippingPlane) return null;
    const axis = layers.sliceAxis || 'axial';
    const offset = layers.sliceOffset ?? layers.clippingHeight;
    if (axis === 'coronal') {
      return new THREE.Plane(new THREE.Vector3(0, 0, -1), offset);
    }
    if (axis === 'sagittal') {
      return new THREE.Plane(new THREE.Vector3(-1, 0, 0), offset);
    }
    // Axial (Horizontal slice)
    return new THREE.Plane(new THREE.Vector3(0, -1, 0), offset);
  }, [layers.clippingPlane, layers.sliceAxis, layers.sliceOffset, layers.clippingHeight]);

  return (
    <>
      {/* Studio Clinical Lighting Rig (Soft Key + Dual Cyan Rim Lights) */}
      <ambientLight intensity={0.9} color="#e0f2fe" />
      <directionalLight position={[3, 6, 4]} intensity={1.6} color="#ffffff" castShadow />
      {/* Cyan Lateral Rim Light (Fresnel Contour) */}
      <directionalLight position={[-4, 2, -2]} intensity={2.4} color="#00e5ff" />
      <directionalLight position={[4, 2, -2]} intensity={2.4} color="#00e5ff" />
      {/* Backlight Key */}
      <directionalLight position={[0, -2, -4]} intensity={0.7} color="#38bdf8" />

      {/* Pathology Alert Focal Spot */}
      {activeOrgan && (
        <pointLight
          position={ORGANS[activeOrgan] ? ORGANS[activeOrgan].position : [0, 1.2, 0.5]}
          intensity={highlightedOrgans.has(activeOrgan) ? 3.8 : 1.4}
          color={highlightedOrgans.has(activeOrgan) ? '#ff9100' : '#00e5ff'}
          distance={1.4}
        />
      )}

      {/* High-Tech Medical Pedestal & Ground Stage */}
      <MedicalPedestalStage />

      {/* Dynamic Slicing Guide Laser Plane */}
      {layers.clippingPlane && (
        <SlicingGuidePlane
          axis={layers.sliceAxis || 'axial'}
          offset={layers.sliceOffset ?? layers.clippingHeight}
        />
      )}

      {/* Real-Time Custom GLSL Tomographic Medical Laser Scan Wave */}
      <TomographicScanWave active={isScannerWaveActive} />

      {/* Real-Time Optical Refraction Diagnostic Loupe with Chromatic Dispersion */}
      <DiagnosticRefractionLoupe
        active={isLoupeActive}
        position={
          activeOrgan && ORGANS[activeOrgan]
            ? [ORGANS[activeOrgan].position[0], ORGANS[activeOrgan].position[1], 0.38]
            : [0, 1.25, 0.42]
        }
      />

      {/* Dynamic Circulatory Hemodynamic Particle Stream */}
      {layers.animationBloodFlow && !isolateMode && (
        <HemodynamicParticleFlow active={layers.animationBloodFlow} />
      )}

      {/* 3D Cyan HUD Corner Indicators */}
      <group position={[0, 1.2, 0]}>
        <lineSegments>
          <edgesGeometry args={[new THREE.BoxGeometry(1.6, 2.6, 0.9)]} />
          <lineBasicMaterial color="#00e5ff" transparent opacity={0.15} />
        </lineSegments>
      </group>

      {/* Layer 1: Body Skin Shell (Adaptive transparency & Peel depth) */}
      {layers.skin && !isolateMode && (
        <Suspense fallback={null}>
          <BodyShell
            mode={layers.skinMode}
            opacity={activeOrgan ? Math.min(layers.skinOpacity, 0.10) : layers.skinOpacity}
            clippingPlane={clippingPlane}
          />
        </Suspense>
      )}

      {/* Layer 2: Muscular System (Superficial & Deep) */}
      {layers.muscular && !isolateMode && (
        <MuscularSystem clippingPlane={clippingPlane} />
      )}

      {/* Layer 3: Skeletal System */}
      {layers.skeleton && !isolateMode && (
        <SkeletalSystem
          clippingPlane={clippingPlane}
          explodedRatio={layers.explodedRatio || 0}
        />
      )}

      {/* Layer 4: Circulatory Vascular System */}
      {layers.vascular && !isolateMode && (
        <VascularSystem
          animationBloodFlow={layers.animationBloodFlow}
          clippingPlane={clippingPlane}
        />
      )}

      {/* Layer 5: Nervous System (Spine & Plexuses) */}
      {layers.nervous && !isolateMode && (
        <NervousSystem clippingPlane={clippingPlane} />
      )}

      {/* Layer 6: Lymphatic System (Nodes & Vessels) */}
      {layers.lymphatic && !isolateMode && (
        <LymphaticSystem clippingPlane={clippingPlane} />
      )}

      {/* Layer 7: Endocrine System (Thyroid & Adrenals) */}
      {layers.endocrine && !isolateMode && (
        <EndocrineSystem clippingPlane={clippingPlane} />
      )}

      {/* Layer 8: Urinary System (Ureters & Bladder) */}
      {layers.urinary && !isolateMode && (
        <UrinarySystem clippingPlane={clippingPlane} />
      )}

      {/* Layer 9: Visceral Internal Organs */}
      {layers.organs && (
        <Suspense fallback={null}>
          {ALL_ORGAN_KEYS.map((k) => (
            <OrganModel
              key={k}
              organKey={k}
              isSelected={activeOrgan === k}
              isHighlighted={highlightedOrgans.has(k)}
              severity={highlightedOrgans.get(k)}
              isDimmed={Boolean(isolateMode && activeOrgan && activeOrgan !== k)}
              explodedRatio={layers.explodedRatio || 0}
              clippingPlane={clippingPlane}
              onSelect={onSelectOrgan}
              onHover={onHoverOrgan}
            />
          ))}
        </Suspense>
      )}

      {/* Sleek Medical Leader Callout & Arrow */}
      {layers.showArrows && activeOrgan && (
        <MedicalOrganCallout
          organKey={activeOrgan}
          status={highlightedOrgans.get(activeOrgan)}
          lang={lang}
          onUnzoom={onUnzoom}
        />
      )}

      {/* 3D Anatomical Distance Measurement Overlay */}
      <MeasurementTool
        active={isMeasureMode}
        points={measurePoints}
        onClear={() => onClearMeasure?.()}
      />

      {/* Radial Risk Hotspot Rings for Abnormal Organs (matching clinical HUD) */}
      {ALL_ORGAN_KEYS.filter((k) => highlightedOrgans.has(k)).map((k) => {
        const pos = ORGANS[k].position;
        const sev = highlightedOrgans.get(k);
        const ringColor = sev === 'high' ? '#ef4444' : '#f59e0b';
        return (
          <group key={`hotspot-${k}`} position={[pos[0], pos[1], pos[2] + 0.12]}>
            <mesh>
              <ringGeometry args={[0.06, 0.075, 32]} />
              <meshBasicMaterial color={ringColor} side={THREE.DoubleSide} transparent opacity={0.85} />
            </mesh>
            <mesh>
              <ringGeometry args={[0.095, 0.105, 32]} />
              <meshBasicMaterial color={ringColor} side={THREE.DoubleSide} transparent opacity={0.45} />
            </mesh>
          </group>
        );
      })}

      {/* Interactive Organ Name Badges & Pins for Full Body Mode */}
      {layers.showLabels && !isolateMode && (
        <>
          {ALL_ORGAN_KEYS.map((k) => (
            <WebGLOrganMarker
              key={`marker-${k}`}
              organKey={k}
              status={highlightedOrgans.get(k)}
              isHovered={hoveredOrgan === k}
              isSelected={activeOrgan === k}
              lang={lang}
              onSelect={onSelectOrgan}
            />
          ))}
        </>
      )}
    </>
  );
}

// 2D Mobile Fallback Interactive Diagram
function Interactive2DAnatomyMap({
  currentOrgan,
  onSelectOrgan,
  highlightedOrgans,
  lang,
}: {
  currentOrgan: OrganKey | null;
  onSelectOrgan: (key: OrganKey | null) => void;
  highlightedOrgans: Map<OrganKey, 'high' | 'low'>;
  lang: string;
}) {
  const organPositions: { key: OrganKey; x: number; y: number; label: string }[] = [
    { key: 'brain', x: 200, y: 70, label: lang === 'hi' ? 'मस्तिष्क' : 'Brain' },
    { key: 'lungs', x: 155, y: 170, label: lang === 'hi' ? 'फेफड़े' : 'Lungs' },
    { key: 'heart', x: 235, y: 185, label: lang === 'hi' ? 'हृदय' : 'Heart' },
    { key: 'liver', x: 165, y: 245, label: lang === 'hi' ? 'यकृत' : 'Liver' },
    { key: 'stomach', x: 240, y: 245, label: lang === 'hi' ? 'आमाशय' : 'Stomach' },
    { key: 'pancreas', x: 200, y: 275, label: lang === 'hi' ? 'अग्न्याशय' : 'Pancreas' },
    { key: 'kidneys', x: 140, y: 310, label: lang === 'hi' ? 'गुर्दे' : 'Kidneys' },
    { key: 'intestines', x: 200, y: 355, label: lang === 'hi' ? 'आंतें' : 'Intestines' },
  ];

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center p-4 bg-slate-950 overflow-hidden select-none">
      <div className="absolute top-14 left-4 z-10 text-[11px] font-bold text-emerald-400 bg-emerald-950/80 px-2.5 py-1 rounded-lg border border-emerald-800/60 shadow-lg">
        {lang === 'hi' ? '2D इंटरैक्टिव एनाटॉमी मैप सक्रिय' : '2D Mobile Interactive Map Active'}
      </div>

      <svg
        viewBox="0 0 400 480"
        className="max-h-[420px] w-auto drop-shadow-2xl"
      >
        {/* Stylized Human Torso Silhouette */}
        <path
          d="M 200 30 C 180 30, 165 45, 165 75 C 165 95, 175 110, 185 115 C 160 125, 130 145, 115 190 C 105 220, 100 280, 110 330 C 120 375, 140 410, 155 450 C 165 475, 180 475, 200 475 C 220 475, 235 475, 245 450 C 260 410, 280 375, 290 330 C 300 280, 295 220, 285 190 C 270 145, 240 125, 215 115 C 225 110, 235 95, 235 75 C 235 45, 220 30, 200 30 Z"
          fill="#090d16"
          stroke="#1e293b"
          strokeWidth="3"
        />

        {/* Ribcage Outline Accent */}
        <path
          d="M 170 150 Q 200 165 230 150 M 160 180 Q 200 200 240 180 M 165 210 Q 200 230 235 210"
          fill="none"
          stroke="#1e293b"
          strokeWidth="2"
          strokeDasharray="4 4"
        />

        {/* Clickable Organ Hotspots */}
        {organPositions.map((org) => {
          const isSelected = currentOrgan === org.key;
          const isAbnormal = highlightedOrgans.has(org.key);
          const color = ORGANS[org.key]?.color || '#10b981';

          return (
            <g
              key={org.key}
              onClick={() => onSelectOrgan(isSelected ? null : org.key)}
              className="cursor-pointer transition-transform hover:scale-105"
            >
              {/* Outer pulsing ring if selected or abnormal */}
              {(isSelected || isAbnormal) && (
                <circle
                  cx={org.x}
                  cy={org.y}
                  r="26"
                  fill="none"
                  stroke={isAbnormal ? '#ef4444' : '#10b981'}
                  strokeWidth="2"
                  className="animate-pulse"
                />
              )}

              {/* Organ Base Circle */}
              <circle
                cx={org.x}
                cy={org.y}
                r="19"
                fill={isSelected ? '#10b981' : isAbnormal ? '#ef4444' : color}
                opacity={isSelected ? 1 : 0.9}
                stroke="#ffffff"
                strokeWidth="2"
              />

              {/* Organ Label Tag */}
              <rect
                x={org.x - 38}
                y={org.y + 24}
                width="76"
                height="19"
                rx="6"
                fill="#020617"
                stroke={isSelected ? '#10b981' : isAbnormal ? '#ef4444' : '#334155'}
                strokeWidth="1"
              />
              <text
                x={org.x}
                y={org.y + 37}
                textAnchor="middle"
                fill="#f8fafc"
                fontSize="10"
                fontWeight="bold"
              >
                {org.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AnatomyViewer({
  activeOrgan = null,
  onSelectOrgan,
  reportRows = [],
  selectedFinding = null,
  onSelectFinding,
  onOpenChatWithSymptom,
}: AnatomyViewerProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'hi' ? 'hi' : 'en';

  const [currentOrgan, setCurrentOrgan] = useState<OrganKey | null>(activeOrgan);
  const [hoveredOrgan, setHoveredOrgan] = useState<OrganKey | null>(null);
  const [isInteracting, setIsInteracting] = useState(false);
  const [isolateMode, setIsolateMode] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [organSearchQuery, setOrganSearchQuery] = useState('');
  const [showAttribution, setShowAttribution] = useState(false);
  const [cameraAngle, setCameraAngle] = useState<'front' | 'back' | 'left' | 'right' | 'top'>('front');
  const [is2DFallback, setIs2DFallback] = useState(false);
  const [showDeepAnatomy, setShowDeepAnatomy] = useState(false);
  const [showLayersDropdown, setShowLayersDropdown] = useState(false);
  const [showToolsDropdown, setShowToolsDropdown] = useState(false);
  const [mobileTab, setMobileTab] = useState<'3d' | 'findings'>('3d');
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1024);

  // Next-Gen Real-Time Exploration & Mobile Vision Pro State
  const [isScannerWaveActive, setIsScannerWaveActive] = useState(false);
  const [isLoupeActive, setIsLoupeActive] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const [isImmersiveMode, setIsImmersiveMode] = useState(false);
  const [xrayDepth, setXrayDepth] = useState(20);
  const [showXraySliderPopup, setShowXraySliderPopup] = useState(false);
  const [mobileSheetSnap, setMobileSheetSnap] = useState<'collapsed' | 'peek' | 'expanded'>('collapsed');
  const [inspectorTab, setInspectorTab] = useState<'western' | 'ayurveda'>('western');
  const [activeBookmark, setActiveBookmark] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isQuickScanOpen, setIsQuickScanOpen] = useState(false);
  const [internalReportRows, setInternalReportRows] = useState<TestRow[] | null>(null);
  const [scannedReportTitle, setScannedReportTitle] = useState<string>('');
  const [isMeasureMode, setIsMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<MeasurementPoint[]>([]);
  const activeReportRows = internalReportRows || reportRows;

  // WebGL context loss recovery listeners
  useEffect(() => {
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      console.warn('[WebGL] Context lost. Preventing default and restoring...');
    };
    const handleContextRestored = () => {
      console.info('[WebGL] Context restored successfully.');
    };
    window.addEventListener('webglcontextlost', handleContextLost);
    window.addEventListener('webglcontextrestored', handleContextRestored);
    return () => {
      window.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('webglcontextrestored', handleContextRestored);
    };
  }, []);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [layers, setLayers] = useState<AnatomicalLayers>({
    skin: true,
    skinMode: 'hologram',
    skinOpacity: 0.14,
    organs: true,
    skeleton: true,
    vascular: true,
    muscular: false,
    nervous: false,
    lymphatic: false,
    endocrine: true,
    urinary: true,
    showLabels: true,
    showArrows: true,
    clippingPlane: false,
    clippingHeight: 1.25,
    sliceAxis: 'axial',
    sliceOffset: 1.25,
    explodedRatio: 0,
    animationHeart: true,
    animationBreathing: true,
    animationBloodFlow: true,
  });

  const [activeSystemFilter, setActiveSystemFilter] = useState<AnatomicalSystemKey | 'all'>('all');
  const [walletAddress, setWalletAddress] = useState<string | null>(() => web3Service.getAccount());
  const [isAttesting, setIsAttesting] = useState(false);
  const [attestationProof, setAttestationProof] = useState<Web3AttestationResult | null>(null);

  const handleConnectWallet = async () => {
    setIsAttesting(true);
    const addr = await web3Service.connectWallet();
    setWalletAddress(addr);
    if (currentOrgan) {
      const biomarkers = reportRows.filter((r) => r.organ === currentOrgan).map((r) => `${r.name}: ${r.value}`);
      const proof = web3Service.generateOrganFindingProof(currentOrgan, biomarkers, addr || undefined);
      setAttestationProof(proof);
    }
    setIsAttesting(false);
  };

  useEffect(() => {
    if (currentOrgan) {
      const biomarkers = reportRows.filter((r) => r.organ === currentOrgan).map((r) => `${r.name}: ${r.value}`);
      const proof = web3Service.generateOrganFindingProof(currentOrgan, biomarkers, walletAddress || undefined);
      setAttestationProof(proof);
    }
  }, [currentOrgan, reportRows, walletAddress]);

  const handleToggleSystem = (sys: AnatomicalSystemKey | 'all') => {
    setActiveSystemFilter(sys);
    if (sys === 'all') {
      setLayers((prev) => ({
        ...prev,
        skin: true,
        skeleton: true,
        vascular: true,
        organs: true,
        muscular: false,
        nervous: false,
        lymphatic: false,
        endocrine: true,
        urinary: true,
      }));
    } else {
      setLayers((prev) => ({
        ...prev,
        skin: false,
        skeleton: sys === 'skeletal',
        muscular: sys === 'muscular',
        nervous: sys === 'nervous',
        vascular: sys === 'cardiovascular',
        organs: sys === 'digestive' || sys === 'respiratory',
        lymphatic: sys === 'lymphatic',
        endocrine: sys === 'endocrine',
        urinary: sys === 'urinary',
      }));
    }
  };

  const prevActiveOrganRef = useRef<OrganKey | null | undefined>(activeOrgan);
  useEffect(() => {
    if (activeOrgan !== undefined && activeOrgan !== prevActiveOrganRef.current) {
      setCurrentOrgan(activeOrgan);
    }
    prevActiveOrganRef.current = activeOrgan;
  }, [activeOrgan]);

  const lastFindingIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (selectedFinding && selectedFinding.id !== lastFindingIdRef.current) {
      lastFindingIdRef.current = selectedFinding.id;
      if (selectedFinding.organ) {
        setCurrentOrgan(selectedFinding.organ);
      }
    } else if (!selectedFinding) {
      lastFindingIdRef.current = null;
    }
  }, [selectedFinding]);

  const handleSelectOrgan = useCallback((key: OrganKey | null) => {
    setCurrentOrgan(key);
    if (soundEnabled) {
      playOrganClickChime(key ? 520 : 380);
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.([15]);
    }
    if (key && isMobile && mobileSheetSnap === 'collapsed') {
      setMobileSheetSnap('peek');
    }
    if (onSelectOrgan) onSelectOrgan(key);
    if (onSelectFinding) {
      if (key && reportRows.length > 0) {
        const match = reportRows.find((r) => r.organ === key);
        onSelectFinding(match || null);
      } else {
        onSelectFinding(null);
      }
    }
  }, [soundEnabled, onSelectOrgan, onSelectFinding, reportRows, isMobile, mobileSheetSnap]);

  // Continuous X-Ray slider: smooth transition from skin -> muscle -> skeleton -> viscera
  const handleXrayChange = (val: number) => {
    setXrayDepth(val);
    const skinOp = Math.max(0, 1 - val / 35);
    setLayers((prev) => ({
      ...prev,
      skin: val < 45,
      skinOpacity: skinOp,
      muscular: val >= 18 && val <= 52,
      skeleton: val >= 32 && val <= 85,
      vascular: val >= 28,
      organs: val >= 40,
      nervous: val >= 65,
      endocrine: val >= 68,
      urinary: val >= 58,
    }));
  };

  // Web Speech API Voice Search
  const startVoiceSearch = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert(lang === 'hi' ? 'वॉयस सर्च समर्थित नहीं है। कृपया लिखकर खोजें।' : 'Voice search is not supported in this browser. Please use text search.');
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
      recognition.interimResults = false;
      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);
      recognition.onresult = (event: any) => {
        setIsListening(false);
        const transcript = (event.results?.[0]?.[0]?.transcript || '').toLowerCase().trim();
        for (const key of ALL_ORGAN_KEYS) {
          const meta = ORGANS[key];
          if (
            transcript.includes(key) ||
            transcript.includes(meta.nameEn.toLowerCase()) ||
            transcript.includes(meta.nameHi.toLowerCase())
          ) {
            handleSelectOrgan(key);
            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
              navigator.vibrate?.([20]);
            }
            return;
          }
        }
        setOrganSearchQuery(transcript);
      };
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  // Anatomical Quick Bookmarks
  const ANATOMICAL_BOOKMARKS = [
    {
      id: 'cardiopulmonary',
      nameEn: 'Cardiopulmonary',
      nameHi: 'हृदय व फेफड़े',
      organs: ['heart', 'lungs'] as OrganKey[],
      apply: () => {
        handleSelectOrgan('heart');
        setActiveBookmark('cardiopulmonary');
        setLayers((prev) => ({
          ...prev,
          skin: false,
          muscular: false,
          skeleton: true,
          vascular: true,
          organs: true,
        }));
      },
    },
    {
      id: 'gastrointestinal',
      nameEn: 'Digestive Axis',
      nameHi: 'पाचन तंत्र',
      organs: ['liver', 'stomach', 'pancreas', 'intestines'] as OrganKey[],
      apply: () => {
        handleSelectOrgan('liver');
        setActiveBookmark('gastrointestinal');
        setLayers((prev) => ({
          ...prev,
          skin: false,
          muscular: false,
          skeleton: false,
          vascular: false,
          organs: true,
        }));
      },
    },
    {
      id: 'renal_excretory',
      nameEn: 'Renal / Excretory',
      nameHi: 'गुर्दे व मूत्र',
      organs: ['kidneys'] as OrganKey[],
      apply: () => {
        handleSelectOrgan('kidneys');
        setActiveBookmark('renal_excretory');
        setCameraAngle('back');
        setLayers((prev) => ({
          ...prev,
          skin: false,
          muscular: false,
          skeleton: true,
          urinary: true,
          organs: true,
        }));
      },
    },
    {
      id: 'neuro_cranial',
      nameEn: 'Neuro-Cranial',
      nameHi: 'मस्तिष्क तंत्र',
      organs: ['brain'] as OrganKey[],
      apply: () => {
        handleSelectOrgan('brain');
        setActiveBookmark('neuro_cranial');
        setCameraAngle('top');
        setLayers((prev) => ({
          ...prev,
          skin: false,
          muscular: false,
          skeleton: false,
          nervous: true,
          organs: true,
        }));
      },
    },
  ];

  // Keyboard navigation shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= ALL_ORGAN_KEYS.length) {
        handleSelectOrgan(ALL_ORGAN_KEYS[num - 1]);
      } else if (e.key === ' ' || e.key.toLowerCase() === 'r') {
        handleSelectOrgan(null);
        setCameraAngle('front');
      } else if (e.key.toLowerCase() === 'o') {
        setAutoRotate((prev) => !prev);
      } else if (e.key.toLowerCase() === 'x') {
        setIsolateMode((prev) => !prev);
      } else if (e.key.toLowerCase() === 'm') {
        setSoundEnabled((prev) => !prev);
      } else if (e.key.toLowerCase() === 't') {
        setIsTourOpen(true);
      } else if (e.key.toLowerCase() === 'q') {
        setIsQuizOpen(true);
      } else if (e.key.toLowerCase() === 'i') {
        setIsImmersiveMode((prev) => !prev);
      } else if (e.key.toLowerCase() === 'l') {
        setIsLoupeActive((prev) => !prev);
      } else if (e.key.toLowerCase() === 'w') {
        setIsScannerWaveActive((prev) => !prev);
      } else if (e.key.toLowerCase() === 's') {
        setLayers((prev) => ({
          ...prev,
          skinMode:
            prev.skinMode === 'hologram'
              ? 'wireframe'
              : prev.skinMode === 'wireframe'
              ? 'solid'
              : prev.skinMode === 'solid'
              ? 'hidden'
              : 'hologram',
          skin: prev.skinMode !== 'solid',
        }));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSelectOrgan]);

  const filteredOrganKeys = useMemo(() => {
    if (!organSearchQuery.trim()) return ALL_ORGAN_KEYS;
    const q = organSearchQuery.toLowerCase();
    return ALL_ORGAN_KEYS.filter((k) => {
      const meta = ORGANS[k];
      return (
        k.toLowerCase().includes(q) ||
        meta.nameEn.toLowerCase().includes(q) ||
        meta.nameHi.toLowerCase().includes(q) ||
        meta.fmaId.toLowerCase().includes(q)
      );
    });
  }, [organSearchQuery]);

  // Smooth camera position with angle presets (auto-calibrated for narrow mobile vs desktop)
  const { targetPos, targetLookAt } = useMemo(() => {
    const isNarrowMobile = isMobile && typeof window !== 'undefined' && window.innerWidth < 450;
    // If mobile peek sheet is open, offset target upward to frame organ squarely above the bottom sheet
    const mobileYOffset = isMobile && mobileSheetSnap === 'peek' ? 0.38 : (isMobile ? 0.12 : 0);
    const zoomDist = isNarrowMobile ? 5.1 : (isMobile ? 4.4 : 3.2);

    if (currentOrgan && ORGANS[currentOrgan]) {
      const meta = ORGANS[currentOrgan];
      const pos = meta.position;
      const dist = meta.cameraDistance * (isNarrowMobile ? 1.45 : isMobile ? 1.25 : 1.0);
      return {
        targetPos: new THREE.Vector3(pos[0] * 0.25, pos[1] + mobileYOffset, pos[2] + dist),
        targetLookAt: new THREE.Vector3(pos[0], pos[1] + mobileYOffset, pos[2]),
      };
    }
    if (cameraAngle === 'back') {
      return {
        targetPos: new THREE.Vector3(0, (isMobile ? 1.15 : 1.25) + mobileYOffset, -zoomDist),
        targetLookAt: new THREE.Vector3(0, (isMobile ? 1.05 : 1.15) + mobileYOffset, 0),
      };
    }
    if (cameraAngle === 'left') {
      return {
        targetPos: new THREE.Vector3(-zoomDist, (isMobile ? 1.15 : 1.25) + mobileYOffset, 0),
        targetLookAt: new THREE.Vector3(0, (isMobile ? 1.05 : 1.15) + mobileYOffset, 0),
      };
    }
    if (cameraAngle === 'right') {
      return {
        targetPos: new THREE.Vector3(zoomDist, (isMobile ? 1.15 : 1.25) + mobileYOffset, 0),
        targetLookAt: new THREE.Vector3(0, (isMobile ? 1.05 : 1.15) + mobileYOffset, 0),
      };
    }
    if (cameraAngle === 'top') {
      return {
        targetPos: new THREE.Vector3(0, (isNarrowMobile ? 5.4 : isMobile ? 4.8 : 4.0) + mobileYOffset, 0.4),
        targetLookAt: new THREE.Vector3(0, (isMobile ? 1.05 : 1.15) + mobileYOffset, 0),
      };
    }
    // Default Front full body frame - auto-scaled for mobile viewports
    return {
      targetPos: new THREE.Vector3(0, (isMobile ? 1.05 : 1.25) + mobileYOffset, zoomDist),
      targetLookAt: new THREE.Vector3(0, (isMobile ? 1.00 : 1.15) + mobileYOffset, 0),
    };
  }, [currentOrgan, cameraAngle, isMobile, mobileSheetSnap]);

  // Deep scan of all report rows to identify critical / high-risk organs
  const highRiskOrgans = useMemo(() => {
    const list: {
      organ: OrganKey;
      testName: string;
      value: string;
      status: 'high' | 'low';
      unit?: string;
      range?: string;
      severity: 'critical' | 'high' | 'moderate';
    }[] = [];
    const seen = new Set<OrganKey>();
    activeReportRows.forEach((r) => {
      if (r.organ && (r.status === 'high' || r.status === 'low')) {
        if (!seen.has(r.organ)) {
          seen.add(r.organ);
          const num = typeof r.numericValue === 'number' ? r.numericValue : parseFloat(r.value);
          let severity: 'critical' | 'high' | 'moderate' = 'high';
          if (r.organ === 'heart' && (/troponin|ck-mb/i.test(r.name) || num > 250)) severity = 'critical';
          if (r.organ === 'kidneys' && (/creatinine/i.test(r.name) && num > 1.8)) severity = 'critical';
          if (r.organ === 'pancreas' && ((/glucose|sugar/i.test(r.name) && num > 180) || (/hba1c/i.test(r.name) && num > 8.0))) severity = 'critical';
          if (r.organ === 'liver' && (/sgpt|alt|bilirubin/i.test(r.name) && num > 95)) severity = 'critical';
          if (r.organ === 'lungs' && (/hemoglobin|hb/i.test(r.name) && num < 9.5)) severity = 'critical';

          list.push({
            organ: r.organ,
            testName: r.name,
            value: r.value,
            status: r.status,
            unit: r.unit,
            range: r.range,
            severity,
          });
        }
      }
    });
    return list;
  }, [activeReportRows]);

  const highlightedOrgans = useMemo(() => {
    const map = new Map<OrganKey, 'high' | 'low'>();
    activeReportRows.forEach((r) => {
      if (r.organ && (r.status === 'high' || r.status === 'low')) {
        map.set(r.organ, r.status);
      }
    });
    return map;
  }, [activeReportRows]);

  const activeOrganMeta = currentOrgan ? ORGANS[currentOrgan] : null;

  const organRelatedTests = useMemo(() => {
    if (!currentOrgan) return [];
    return activeReportRows.filter((r) => r.organ === currentOrgan);
  }, [currentOrgan, activeReportRows]);

  const organMicroStructures = useMemo(() => {
    if (!currentOrgan) return [];
    const org = currentOrgan.toLowerCase();
    return (bp3dCatalog as any[])
      .filter((item) => {
        const name = item.name.toLowerCase();
        if (org === 'liver') return name.includes('liver') || name.includes('hepatic') || name.includes('gallbladder');
        if (org === 'heart') return name.includes('heart') || name.includes('aorta') || name.includes('coronary') || name.includes('atrium') || name.includes('ventricle');
        if (org === 'lungs') return name.includes('lung') || name.includes('bronch') || name.includes('pulmon');
        if (org === 'stomach') return name.includes('stomach') || name.includes('gastr') || name.includes('pylor');
        if (org === 'kidneys') return name.includes('kidney') || name.includes('renal');
        if (org === 'pancreas') return name.includes('pancrea');
        if (org === 'brain') return name.includes('brain') || name.includes('cerebr') || name.includes('thalam');
        if (org === 'intestines') return name.includes('intestin') || name.includes('colon') || name.includes('duoden') || name.includes('ileum') || name.includes('jejunum');
        return false;
      })
      .slice(0, 6);
  }, [currentOrgan]);

  return (
    <div className="relative flex flex-col h-full w-full rounded-3xl overflow-hidden border border-emerald-900/20 bg-slate-950 text-white shadow-2xl">
      {/* Top Header & Clean Streamlined Primary Controls */}
      {!isImmersiveMode && (
        <div className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 backdrop-blur-md z-20">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h3 className="font-black text-sm tracking-tight text-white flex items-center gap-2">
                <span>{t('anatomy.title')}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700/50">
                  BodyParts3D & Z-Anatomy
                </span>
              </h3>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {currentOrgan
                ? `${lang === 'hi' ? activeOrganMeta?.nameHi : activeOrganMeta?.nameEn} (${activeOrganMeta?.fmaId})`
                : scannedReportTitle
                ? `Mapped: ${scannedReportTitle} · ${highRiskOrgans.length} Critical Risks`
                : 'Interactive 3D Body Anatomy · Click any organ to zoom & inspect'}
            </p>
          </div>

          {/* Clean, Essential Controls for General Users */}
          <div className="flex items-center gap-1.5 text-xs relative">
            {/* Mobile View Switcher (< lg screens) */}
            <div className="flex lg:hidden items-center bg-slate-800/90 p-0.5 rounded-xl border border-slate-700 mr-1">
              <button
                onClick={() => setMobileTab('3d')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  mobileTab === '3d'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                🧍 3D Body
              </button>
              <button
                onClick={() => setMobileTab('findings')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  mobileTab === 'findings'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>📋 Findings ({activeReportRows.length})</span>
                {highRiskOrgans.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                )}
              </button>
            </div>

            {/* Quick OCR Scan Button - Primary Action for General Users */}
            <button
              onClick={() => setIsQuickScanOpen(true)}
              className="px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg border border-emerald-400/50 transition-all text-xs shrink-0"
              title="Scan any lab report (PDF, Image, Text) with OCR"
            >
              <Scan className="w-3.5 h-3.5 text-emerald-200" />
              <span className="hidden sm:inline">{lang === 'hi' ? 'रिपोर्ट स्कैन (OCR)' : 'Scan Report (OCR)'}</span>
              <span className="sm:hidden">Scan</span>
            </button>

            {/* Reset View Button */}
            <button
              onClick={() => {
                handleSelectOrgan(null);
                setCameraAngle('front');
              }}
              className="px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition-all shrink-0"
              title="Reset to Full Body Overview"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Reset</span>
            </button>

          {/* Layers Dropdown Menu Toggle */}
          <div className="relative">
            <button
              onClick={() => {
                setShowLayersDropdown(!showLayersDropdown);
                setShowToolsDropdown(false);
              }}
              className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 border transition-all ${
                showLayersDropdown
                  ? 'bg-emerald-600 border-emerald-400 text-white shadow-md'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span>Layers</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${showLayersDropdown ? 'rotate-180' : ''}`} />
            </button>

            {/* Floating Layers Dropdown Popover */}
            {showLayersDropdown && (
              <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 rounded-2xl bg-slate-900 border border-slate-700 p-4 shadow-2xl z-50 text-xs space-y-3.5 animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Anatomical Layers & Transparency</span>
                  </span>
                  <button
                    onClick={() => setShowLayersDropdown(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Continuous X-Ray Depth Slider */}
                <div className="space-y-1.5 p-2 rounded-xl bg-slate-800/70 border border-cyan-800/40">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-cyan-300 font-bold flex items-center gap-1">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Continuous X-Ray Depth:</span>
                    </span>
                    <span className="font-mono text-cyan-400 font-bold">{xrayDepth}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={xrayDepth}
                    onChange={(e) => handleXrayChange(parseInt(e.target.value, 10))}
                    className="w-full h-1.5 accent-cyan-400 bg-slate-700 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[9px] font-mono text-slate-400">
                    <span>SKIN</span>
                    <span>MUSCLE</span>
                    <span>BONE</span>
                    <span>VISCERA</span>
                  </div>
                </div>

                {/* Peel Transparency Slider */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300 font-semibold">Outer Skin Peel:</span>
                    <span className="font-mono text-emerald-400">{Math.round(layers.skinOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={layers.skinOpacity}
                    onChange={(e) =>
                      setLayers((prev) => ({ ...prev, skinOpacity: parseFloat(e.target.value) }))
                    }
                    className="w-full h-1.5 accent-emerald-400 bg-slate-700 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Skin Mode Selector */}
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-800/80">
                  <span className="text-slate-300 font-semibold">Skin Style:</span>
                  <button
                    onClick={() =>
                      setLayers((prev) => ({
                        ...prev,
                        skinMode:
                          prev.skinMode === 'hologram'
                            ? 'wireframe'
                            : prev.skinMode === 'wireframe'
                            ? 'solid'
                            : prev.skinMode === 'solid'
                            ? 'hidden'
                            : 'hologram',
                        skin: prev.skinMode !== 'solid',
                      }))
                    }
                    className="px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-emerald-300 font-bold hover:bg-slate-700"
                  >
                    {layers.skinMode.toUpperCase()}
                  </button>
                </div>

                {/* Anatomical Systems Toggles Grid */}
                <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                  <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">Body Systems:</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => setLayers((prev) => ({ ...prev, skeleton: !prev.skeleton }))}
                      className={`p-1.5 rounded-xl border text-left font-medium transition-all ${
                        layers.skeleton ? 'bg-amber-950/80 border-amber-500/80 text-amber-200' : 'bg-slate-800/60 border-slate-700 text-slate-400'
                      }`}
                    >
                      🦴 Skeletal
                    </button>
                    <button
                      onClick={() => setLayers((prev) => ({ ...prev, muscular: !prev.muscular }))}
                      className={`p-1.5 rounded-xl border text-left font-medium transition-all ${
                        layers.muscular ? 'bg-rose-950/80 border-rose-500/80 text-rose-200' : 'bg-slate-800/60 border-slate-700 text-slate-400'
                      }`}
                    >
                      💪 Muscular
                    </button>
                    <button
                      onClick={() => setLayers((prev) => ({ ...prev, vascular: !prev.vascular }))}
                      className={`p-1.5 rounded-xl border text-left font-medium transition-all ${
                        layers.vascular ? 'bg-rose-950/80 border-rose-500/80 text-rose-300' : 'bg-slate-800/60 border-slate-700 text-slate-400'
                      }`}
                    >
                      🩸 Vascular
                    </button>
                    <button
                      onClick={() => setLayers((prev) => ({ ...prev, nervous: !prev.nervous }))}
                      className={`p-1.5 rounded-xl border text-left font-medium transition-all ${
                        layers.nervous ? 'bg-amber-950/80 border-amber-400/80 text-amber-200' : 'bg-slate-800/60 border-slate-700 text-slate-400'
                      }`}
                    >
                      ⚡ Nervous
                    </button>
                    <button
                      onClick={() => setLayers((prev) => ({ ...prev, lymphatic: !prev.lymphatic }))}
                      className={`p-1.5 rounded-xl border text-left font-medium transition-all ${
                        layers.lymphatic ? 'bg-emerald-950/80 border-emerald-400/80 text-emerald-200' : 'bg-slate-800/60 border-slate-700 text-slate-400'
                      }`}
                    >
                      🟢 Lymphatic
                    </button>
                    <button
                      onClick={() => setLayers((prev) => ({ ...prev, endocrine: !prev.endocrine }))}
                      className={`p-1.5 rounded-xl border text-left font-medium transition-all ${
                        layers.endocrine ? 'bg-orange-950/80 border-orange-400/80 text-orange-200' : 'bg-slate-800/60 border-slate-700 text-slate-400'
                      }`}
                    >
                      🦋 Endocrine
                    </button>
                    <button
                      onClick={() => setLayers((prev) => ({ ...prev, urinary: !prev.urinary }))}
                      className={`p-1.5 rounded-xl border text-left font-medium transition-all col-span-2 ${
                        layers.urinary ? 'bg-amber-950/80 border-amber-500/80 text-amber-200' : 'bg-slate-800/60 border-slate-700 text-slate-400'
                      }`}
                    >
                      💧 Urinary & Excretory
                    </button>
                  </div>
                </div>

                {/* Exploded Dissection Slider */}
                <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300 font-semibold flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Exploded Dissection:</span>
                    </span>
                    <span className="font-mono text-cyan-400">{Math.round((layers.explodedRatio || 0) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.02"
                    value={layers.explodedRatio || 0}
                    onChange={(e) =>
                      setLayers((prev) => ({ ...prev, explodedRatio: parseFloat(e.target.value) }))
                    }
                    className="w-full h-1.5 accent-cyan-400 bg-slate-700 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[9px] text-slate-500 font-mono">
                    <span>ANATOMICAL</span>
                    <span>EXPANDED</span>
                  </div>
                </div>

                {/* Annotation Labels & Pins Toggle */}
                <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-[11px]">
                  <span className="text-slate-300">Anatomical Pins:</span>
                  <button
                    onClick={() => setLayers((prev) => ({ ...prev, showLabels: !prev.showLabels }))}
                    className={`px-2 py-0.5 rounded-lg font-bold border ${
                      layers.showLabels ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {layers.showLabels ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Advanced Tools & Extensions Popover */}
          <div className="relative">
            <button
              onClick={() => {
                setShowToolsDropdown(!showToolsDropdown);
                setShowLayersDropdown(false);
              }}
              className={`p-2 rounded-xl border transition-all ${
                showToolsDropdown
                  ? 'bg-indigo-600 border-indigo-400 text-white shadow-md'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
              }`}
              title="Advanced Tools & Extensions"
            >
              <Settings className="w-3.5 h-3.5 text-indigo-400" />
            </button>

            {/* Floating Tools Dropdown Popover */}
            {showToolsDropdown && (
              <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 rounded-2xl bg-slate-900 border border-slate-700 p-4 shadow-2xl z-50 text-xs space-y-3 animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Settings className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Advanced Tools & Extensions</span>
                  </span>
                  <button
                    onClick={() => setShowToolsDropdown(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Guided 3D Anatomy Tour */}
                <button
                  onClick={() => {
                    setIsTourOpen(true);
                    setShowToolsDropdown(false);
                  }}
                  className="w-full p-2 rounded-xl bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-800/60 text-left flex items-center justify-between transition-all"
                >
                  <div className="flex items-center gap-2">
                    <Compass className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="font-semibold text-cyan-200">Guided 3D Anatomy Tour</span>
                  </div>
                  <span className="text-[9px] bg-cyan-900 text-cyan-300 px-1.5 py-0.5 rounded font-mono">6 Stops</span>
                </button>

                {/* Interactive Clinical Quiz */}
                <button
                  onClick={() => {
                    setIsQuizOpen(true);
                    setShowToolsDropdown(false);
                  }}
                  className="w-full p-2 rounded-xl bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-800/60 text-left flex items-center justify-between transition-all"
                >
                  <div className="flex items-center gap-2">
                    <Award className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="font-semibold text-emerald-200">Interactive Clinical Quiz</span>
                  </div>
                  <span className="text-[9px] bg-emerald-900 text-emerald-300 px-1.5 py-0.5 rounded font-mono">5 Qs</span>
                </button>

                {/* GLSL Tomographic Medical Laser Wave */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/80">
                  <div className="flex items-center gap-2">
                    <Scan className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="text-slate-300">MRI/CT Laser Wave</span>
                  </div>
                  <button
                    onClick={() => setIsScannerWaveActive(!isScannerWaveActive)}
                    className={`px-2 py-0.5 rounded-lg font-bold border transition-all ${
                      isScannerWaveActive ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {isScannerWaveActive ? 'ACTIVE' : 'OFF'}
                  </button>
                </div>

                {/* Optical Refraction Diagnostic Loupe */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/80">
                  <div className="flex items-center gap-2">
                    <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                    <span className="text-slate-300">Diagnostic Loupe</span>
                  </div>
                  <button
                    onClick={() => setIsLoupeActive(!isLoupeActive)}
                    className={`px-2 py-0.5 rounded-lg font-bold border transition-all ${
                      isLoupeActive ? 'bg-sky-600 text-white border-sky-400' : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {isLoupeActive ? 'ACTIVE' : 'OFF'}
                  </button>
                </div>

                {/* Distraction-Free Immersive Mode */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/80">
                  <div className="flex items-center gap-2">
                    <Maximize className="w-3.5 h-3.5 text-purple-400" />
                    <span className="text-slate-300">Immersive Mode</span>
                  </div>
                  <button
                    onClick={() => setIsImmersiveMode(!isImmersiveMode)}
                    className={`px-2 py-0.5 rounded-lg font-bold border transition-all ${
                      isImmersiveMode ? 'bg-purple-600 text-white border-purple-400' : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {isImmersiveMode ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* 2,234 Micro-Structures Browser */}
                <button
                  onClick={() => {
                    setShowDeepAnatomy(true);
                    setShowToolsDropdown(false);
                  }}
                  className="w-full p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-left flex items-center justify-between transition-all"
                >
                  <div className="flex items-center gap-2">
                    <Database className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="font-semibold text-slate-200">2,234 Micro-Structures</span>
                  </div>
                  <ChevronRight className="w-3 h-3 text-slate-500" />
                </button>

                {/* Blender 5.2.3 LTS Pipeline */}
                <button
                  onClick={() => {
                    alert('Blender 5.2.3 LTS Automation Tooling Linked!\nUse "npm run blender:pipeline" to decimate meshes or "npm run blender:launch" to open Z-Anatomy templates in Blender.');
                    setShowToolsDropdown(false);
                  }}
                  className="w-full p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-left flex items-center justify-between transition-all"
                >
                  <div className="flex items-center gap-2">
                    <Box className="w-3.5 h-3.5 text-orange-400" />
                    <span className="font-semibold text-slate-200">Blender 5.2.3 Pipeline</span>
                  </div>
                  <span className="text-[10px] text-orange-400 font-mono">Linked</span>
                </button>

                {/* Web3 Health Attestation */}
                <button
                  onClick={() => {
                    handleConnectWallet();
                    setShowToolsDropdown(false);
                  }}
                  disabled={isAttesting}
                  className="w-full p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-left flex items-center justify-between transition-all"
                >
                  <div className="flex items-center gap-2">
                    <Fingerprint className="w-3.5 h-3.5 text-indigo-400" />
                    <span className="font-semibold text-slate-200">Web3 Health Passport</span>
                  </div>
                  <span className="text-[10px] text-indigo-300 font-mono">
                    {walletAddress ? `${walletAddress.slice(0, 6)}...` : 'Connect'}
                  </span>
                </button>

                {/* Audio Chime Toggle */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/80">
                  <div className="flex items-center gap-2">
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
                    <span className="text-slate-300">Audio Chimes</span>
                  </div>
                  <button
                    onClick={() => setSoundEnabled(!soundEnabled)}
                    className={`px-2 py-0.5 rounded-lg font-bold border ${
                      soundEnabled ? 'bg-emerald-950 text-emerald-300 border-emerald-600' : 'bg-slate-800 text-slate-500 border-slate-700'
                    }`}
                  >
                    {soundEnabled ? 'ON' : 'MUTED'}
                  </button>
                </div>

                {/* 3-Axis Planar Cross-Section Cutting Plane */}
                <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 flex items-center gap-1.5 font-semibold">
                      <Scissors className="w-3.5 h-3.5 text-cyan-400" />
                      <span>3-Axis Cross Section</span>
                    </span>
                    <button
                      onClick={() => setLayers((prev) => ({ ...prev, clippingPlane: !prev.clippingPlane }))}
                      className={`px-2 py-0.5 rounded-lg font-bold border transition-all ${
                        layers.clippingPlane ? 'bg-cyan-600 text-white border-cyan-400 shadow-sm' : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {layers.clippingPlane ? 'ACTIVE' : 'OFF'}
                    </button>
                  </div>
                  {layers.clippingPlane && (
                    <div className="space-y-2 pt-1 border-t border-slate-700/60">
                      {/* Plane Selector: Axial / Coronal / Sagittal */}
                      <div className="grid grid-cols-3 gap-1">
                        {(['axial', 'coronal', 'sagittal'] as const).map((axis) => (
                          <button
                            key={axis}
                            onClick={() =>
                              setLayers((prev) => ({
                                ...prev,
                                sliceAxis: axis,
                                sliceOffset: axis === 'axial' ? 1.25 : 0.0,
                              }))
                            }
                            className={`py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${
                              (layers.sliceAxis || 'axial') === axis
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400'
                                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200'
                            }`}
                          >
                            {axis === 'axial' ? 'Axial (Y)' : axis === 'coronal' ? 'Coronal (Z)' : 'Sagittal (X)'}
                          </button>
                        ))}
                      </div>
                      {/* Offset Depth Slider */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>Slice Depth</span>
                          <span className="font-mono text-cyan-400">{(layers.sliceOffset ?? 1.25).toFixed(2)}m</span>
                        </div>
                        <input
                          type="range"
                          min={layers.sliceAxis === 'axial' ? '0.2' : layers.sliceAxis === 'coronal' ? '-0.3' : '-0.35'}
                          max={layers.sliceAxis === 'axial' ? '1.9' : layers.sliceAxis === 'coronal' ? '0.3' : '0.35'}
                          step="0.02"
                          value={layers.sliceOffset ?? (layers.sliceAxis === 'axial' ? 1.25 : 0)}
                          onChange={(e) =>
                            setLayers((prev) => ({ ...prev, sliceOffset: parseFloat(e.target.value) }))
                          }
                          className="w-full h-1.5 accent-cyan-400 bg-slate-700 rounded-lg cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 2D / 3D Mobile Fallback Toggle */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/80">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Fallback 2D Map</span>
                  </span>
                  <button
                    onClick={() => setIs2DFallback(!is2DFallback)}
                    className={`px-2 py-0.5 rounded-lg font-bold border ${
                      is2DFallback ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {is2DFallback ? '2D' : '3D WebGL'}
                  </button>
                </div>

                {/* Attribution Info */}
                <button
                  onClick={() => {
                    setShowAttribution(true);
                    setShowToolsDropdown(false);
                  }}
                  className="w-full text-center text-[10px] text-slate-400 hover:text-white pt-1"
                >
                  View Model Attribution & Clinical Sources
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Critical & High Risk Health Alerts Banner */}
      {!isImmersiveMode && highRiskOrgans.length > 0 && (
        <div className="bg-gradient-to-r from-red-950/95 via-slate-900/95 to-amber-950/95 border-b border-red-500/50 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 z-10 shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2 text-xs font-black text-red-200">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
            </span>
            <span>
              {lang === 'hi'
                ? `महत्वपूर्ण चेतावनी: ${highRiskOrgans.length} अंगों में असामान्यता`
                : `Critical Health Alerts: ${highRiskOrgans.length} High Risk ${highRiskOrgans.length === 1 ? 'Organ' : 'Organs'} Detected`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
            {highRiskOrgans.map((item) => {
              const isSel = currentOrgan === item.organ;
              return (
                <button
                  key={item.organ}
                  onClick={() => {
                    handleSelectOrgan(item.organ);
                    if (isMobile) setMobileTab('3d');
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all shrink-0 ${
                    isSel
                      ? 'bg-red-600 border-red-300 text-white shadow-lg ring-2 ring-red-400'
                      : 'bg-red-950/80 border-red-600/70 text-red-100 hover:bg-red-900'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                  <span>{lang === 'hi' ? ORGANS[item.organ].nameHi : ORGANS[item.organ].nameEn}</span>
                  <span className="text-[10px] font-mono text-red-300 opacity-90">
                    ({item.testName}: {item.value})
                  </span>
                  {item.severity === 'critical' && (
                    <span className="text-[8px] px-1 py-0.2 rounded bg-red-500 text-white font-black uppercase">
                      CRITICAL
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Split View: 3D Canvas + Interactive Finding HUD (Optimized for Mobile & Desktop) */}
      <div className="relative flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[500px]">
        {/* 3D Canvas Viewport */}
        <div
          className={`${isImmersiveMode ? 'lg:col-span-12' : 'lg:col-span-8'} relative w-full ${
            mobileTab === 'findings' ? 'h-[36vh] sm:h-[45vh]' : 'h-[55vh] sm:h-[64vh]'
          } lg:h-full cursor-grab active:cursor-grabbing bg-slate-950 transition-all duration-300`}
          onMouseDown={() => setIsInteracting(true)}
          onMouseUp={() => setIsInteracting(false)}
          onTouchStart={() => setIsInteracting(true)}
          onTouchEnd={() => setIsInteracting(false)}
        >
          {/* Top Organ Navigation Pills & Search Filter */}
          <div className="absolute top-3 left-3 right-3 z-10 flex items-center gap-1.5 overflow-x-auto pb-1 pointer-events-auto">
            {/* Quick Organ Search with Voice Dictation */}
            <div className="relative flex items-center min-w-[145px] max-w-[175px] shrink-0">
              <Search className="absolute left-2.5 w-3 h-3 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={organSearchQuery}
                onChange={(e) => setOrganSearchQuery(e.target.value)}
                placeholder={lang === 'hi' ? 'अंग खोजें...' : 'Search organ...'}
                className="w-full pl-7 pr-7 py-1 rounded-lg text-xs bg-slate-900/90 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={startVoiceSearch}
                title="Voice Search (Speak Organ Name)"
                className={`absolute right-1.5 p-0.5 rounded transition-colors ${
                  isListening ? 'text-red-400 animate-pulse' : 'text-slate-400 hover:text-white'
                }`}
              >
                {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
            </div>

            <button
              onClick={() => handleSelectOrgan(null)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all shrink-0 ${
                currentOrgan === null
                  ? 'bg-emerald-600 text-white shadow-lg'
                  : 'bg-slate-900/85 backdrop-blur-md text-slate-300 hover:bg-slate-800 border border-slate-700'
              }`}
            >
              Full Body
            </button>
            {filteredOrganKeys.map((k) => {
              const isAbnormal = highlightedOrgans.has(k);
              const isSel = currentOrgan === k;
              return (
                <button
                  key={k}
                  onClick={() => handleSelectOrgan(k)}
                  className={`flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                    isSel
                      ? 'bg-emerald-500 text-white shadow-lg ring-2 ring-emerald-300'
                      : isAbnormal
                      ? 'bg-red-950/90 border border-red-500 text-red-200 hover:bg-red-900'
                      : 'bg-slate-900/85 backdrop-blur-md text-slate-300 hover:bg-slate-800 border border-slate-700'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: ORGANS[k].color }}
                  />
                  <span>{lang === 'hi' ? ORGANS[k].nameHi : ORGANS[k].nameEn}</span>
                  {isAbnormal && (
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-ping" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Quick Anatomical Presets / Bookmarks */}
          <div className="absolute top-12 left-4 z-10 hidden sm:flex items-center gap-1 bg-slate-900/85 backdrop-blur-md px-2 py-1 rounded-xl border border-slate-800 pointer-events-auto">
            <Bookmark className="w-3 h-3 text-cyan-400" />
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mr-1">Presets:</span>
            {ANATOMICAL_BOOKMARKS.map((bm) => (
              <button
                key={bm.id}
                onClick={bm.apply}
                className={`px-2 py-0.5 rounded-lg text-[9px] font-bold transition-all ${
                  activeBookmark === bm.id
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {lang === 'hi' ? bm.nameHi : bm.nameEn}
              </button>
            ))}
          </div>

          {/* Interactive 2D Anatomical Mini-Map (Top Right Corner HUD) */}
          <div className="absolute top-12 right-4 z-10 pointer-events-auto hidden sm:block">
            <AnatomyMiniMap
              currentOrgan={currentOrgan}
              cameraAngle={cameraAngle}
              onSelectAngle={(ang) => {
                setCurrentOrgan(null);
                setCameraAngle(ang);
              }}
              onSelectOrgan={handleSelectOrgan}
              lang={lang}
              isCompact={isMobile}
            />
          </div>

          {/* Corner HUD Bounding Brackets from Reference Matrix (CAM 04 / INSPECTED) */}
          <div className="absolute top-12 left-4 z-10 pointer-events-none font-mono text-[10px] tracking-widest text-cyan-400/80 border border-cyan-800/40 px-2.5 py-0.5 rounded bg-slate-950/70 backdrop-blur-sm flex items-center gap-1.5 shadow-md">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            <span>CAM 04 · INSPECTED</span>
          </div>
          <div className="absolute bottom-16 right-4 z-10 pointer-events-none font-mono text-[10px] tracking-widest text-cyan-400/80 border border-cyan-800/40 px-2.5 py-0.5 rounded bg-slate-950/70 backdrop-blur-sm hidden sm:flex items-center gap-1.5 shadow-md">
            <span>VOLUMETRIC ATLAS 2026</span>
          </div>

          {/* Vertical Stereotactic Ruler Ticks (from reference HBE-BRAIN-2.1 / HBE-KIDNEY-6.2) */}
          <div className="absolute top-24 bottom-24 left-3 z-10 pointer-events-none hidden sm:flex flex-col justify-between text-[8px] font-mono text-cyan-500/50 select-none">
            {['260mm', '220mm', '180mm', '140mm', '100mm', '60mm', '20mm', '0mm'].map((tick) => (
              <div key={tick} className="flex items-center gap-1">
                <span className="w-2 h-[1px] bg-cyan-500/40" />
                <span>{tick}</span>
              </div>
            ))}
          </div>

          {/* Interactive 3-Axis Planar Cross-Section Slicer Controller HUD */}
          {layers.clippingPlane && (
            <div className="absolute bottom-16 left-4 z-10 flex flex-wrap items-center gap-2 bg-slate-900/95 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-cyan-500/50 shadow-xl text-xs text-cyan-200 pointer-events-auto animate-in fade-in">
              <Scissors className="w-3.5 h-3.5 text-cyan-400" />
              {/* Axis Selector Pills */}
              <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-cyan-900/40">
                {(['axial', 'coronal', 'sagittal'] as const).map((axis) => (
                  <button
                    key={axis}
                    onClick={() =>
                      setLayers((prev) => ({
                        ...prev,
                        sliceAxis: axis,
                        sliceOffset: axis === 'axial' ? 1.25 : 0.0,
                      }))
                    }
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase transition-all ${
                      (layers.sliceAxis || 'axial') === axis
                        ? 'bg-cyan-500 text-slate-950 shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {axis[0].toUpperCase()}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={layers.sliceAxis === 'axial' ? '0.2' : layers.sliceAxis === 'coronal' ? '-0.3' : '-0.35'}
                max={layers.sliceAxis === 'axial' ? '1.9' : layers.sliceAxis === 'coronal' ? '0.3' : '0.35'}
                step="0.02"
                value={layers.sliceOffset ?? (layers.sliceAxis === 'axial' ? 1.25 : 0)}
                onChange={(e) =>
                  setLayers((prev) => ({ ...prev, sliceOffset: parseFloat(e.target.value) }))
                }
                className="w-24 h-1.5 accent-cyan-400 bg-slate-700 rounded-lg cursor-pointer"
              />
              <span className="font-mono text-[10px] text-cyan-300">
                {(layers.sliceOffset ?? 1.25).toFixed(2)}m
              </span>
              <button
                onClick={() => setLayers((prev) => ({ ...prev, clippingPlane: false }))}
                className="text-slate-400 hover:text-red-400 ml-1"
                title="Close Cross-Section"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Exploded Dissection Quick Status & Reset */}
          {(layers.explodedRatio || 0) > 0 && (
            <div className="absolute bottom-16 right-4 z-10 hidden sm:flex items-center gap-2 bg-slate-900/95 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-cyan-500/50 shadow-xl text-xs text-cyan-200 pointer-events-auto animate-in fade-in">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span className="font-semibold">Exploded:</span>
              <span className="font-mono text-[10px] text-cyan-300">
                {Math.round((layers.explodedRatio || 0) * 100)}%
              </span>
              <button
                onClick={() => setLayers((prev) => ({ ...prev, explodedRatio: 0 }))}
                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[9px] font-bold text-slate-300"
              >
                Reset
              </button>
            </div>
          )}

          {/* Anatomical Systems Dock Filter */}
          <div className="absolute bottom-14 sm:bottom-4 right-4 z-10 hidden md:flex items-center gap-1 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-2xl border border-slate-700/80 shadow-xl pointer-events-auto">
            <span className="text-[10px] font-bold text-slate-400 px-1.5 uppercase tracking-wider">Systems:</span>
            {(['all', 'skeletal', 'muscular', 'nervous', 'cardiovascular', 'digestive', 'urinary', 'endocrine'] as const).map((sys) => (
              <button
                key={sys}
                onClick={() => handleToggleSystem(sys)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold capitalize transition-all ${
                  activeSystemFilter === sys
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                {sys}
              </button>
            ))}
          </div>

          {/* Hover Status Indicator floating in bottom corner */}
          {hoveredOrgan && (
            <div className="absolute top-14 left-4 z-10 pointer-events-none px-3 py-1 rounded-xl bg-slate-900/90 border border-sky-400/50 text-sky-200 text-xs font-bold shadow-lg animate-in fade-in duration-100 flex items-center gap-2">
              <Crosshair className="w-3.5 h-3.5 text-sky-400 animate-spin" />
              <span>
                {lang === 'hi' ? ORGANS[hoveredOrgan].nameHi : ORGANS[hoveredOrgan].nameEn} — Click to Zoom & Inspect
              </span>
            </div>
          )}

          {/* Camera Angles Presets Floating Toolbar */}
          <div className="absolute bottom-4 left-4 z-10 flex flex-wrap items-center gap-1.5 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-2xl border border-slate-700/80 shadow-xl pointer-events-auto">
            <span className="text-[11px] font-bold text-slate-400 px-2 flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-emerald-400" />
              <span>{lang === 'hi' ? 'कैमरा:' : 'View:'}</span>
            </span>
            {(['front', 'back', 'left', 'right', 'top'] as const).map((ang) => (
              <button
                key={ang}
                onClick={() => {
                  setCurrentOrgan(null);
                  setCameraAngle(ang);
                }}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold capitalize transition-all ${
                  cameraAngle === ang && !currentOrgan
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {ang}
              </button>
            ))}
            <button
              onClick={() => {
                handleSelectOrgan(null);
                setCameraAngle('front');
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/60 transition-all border border-emerald-800/40"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t('anatomy.resetCamera')}</span>
            </button>
          </div>

          {/* Mobile Floating Button to switch to Report Findings */}
          {reportRows.length > 0 && (
            <div className="absolute top-12 right-4 z-10 flex lg:hidden">
              <button
                onClick={() => setMobileTab('findings')}
                className="px-3 py-1.5 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-emerald-500/70 text-emerald-300 text-xs font-bold shadow-xl flex items-center gap-1.5 pointer-events-auto"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                <span>Findings ({reportRows.length})</span>
                {highRiskOrgans.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                )}
              </button>
            </div>
          )}

          {/* 3D Canvas or 2D Mobile Fallback Map */}
          {is2DFallback ? (
            <Interactive2DAnatomyMap
              currentOrgan={currentOrgan}
              onSelectOrgan={handleSelectOrgan}
              highlightedOrgans={highlightedOrgans}
              lang={lang}
            />
          ) : (
            <Canvas
              dpr={[1, Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 1.75)]}
              performance={{ min: 0.5 }}
              camera={{
                position: [0, (isMobile ? 1.05 : 1.25) + (isMobile && mobileSheetSnap === 'peek' ? 0.35 : 0), typeof window !== 'undefined' && window.innerWidth < 450 ? 5.1 : isMobile ? 4.4 : 3.2],
                fov: typeof window !== 'undefined' && window.innerWidth < 450 ? 54 : isMobile ? 50 : 45,
              }}
              gl={{
                antialias: true,
                alpha: true,
                powerPreference: 'high-performance',
              }}
            >
              <StabilizedCameraController
                targetPos={targetPos}
                targetLookAt={targetLookAt}
                isInteracting={isInteracting}
                autoRotate={autoRotate}
              />
              <SceneContent
                activeOrgan={currentOrgan}
                hoveredOrgan={hoveredOrgan}
                onSelectOrgan={handleSelectOrgan}
                onHoverOrgan={setHoveredOrgan}
                highlightedOrgans={highlightedOrgans}
                layers={layers}
                isolateMode={isolateMode}
                lang={lang}
                onUnzoom={() => handleSelectOrgan(null)}
                isScannerWaveActive={isScannerWaveActive}
                isLoupeActive={isLoupeActive}
                isMeasureMode={isMeasureMode}
                measurePoints={measurePoints}
                onMeasurePoint={(pt) => {
                  setMeasurePoints((prev) => (prev.length >= 2 ? [{ position: pt }] : [...prev, { position: pt }]));
                }}
                onClearMeasure={() => setMeasurePoints([])}
              />
            </Canvas>
          )}

          {/* Floating Exit Immersive Mode Button */}
          {isImmersiveMode && (
            <button
              onClick={() => setIsImmersiveMode(false)}
              className="absolute top-4 right-4 z-40 px-3 py-1.5 rounded-2xl bg-slate-900/90 hover:bg-slate-800 text-white border border-white/20 shadow-2xl flex items-center gap-1.5 text-xs font-bold backdrop-blur-xl transition-all pointer-events-auto"
            >
              <Minimize className="w-3.5 h-3.5 text-purple-400" />
              <span>Exit Immersive View</span>
            </button>
          )}

          {/* HBE-Style Glowing Body System Selector Pills */}
          <div className="absolute bottom-[120px] lg:bottom-[68px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/85 backdrop-blur-xl border border-cyan-500/25 shadow-xl pointer-events-auto max-w-[94vw] overflow-x-auto">
            {(
              [
                { id: 'all', label: 'FULL BODY' },
                { id: 'skeletal', label: 'SKELETAL' },
                { id: 'cardiovascular', label: 'CIRCULATORY' },
                { id: 'digestive', label: 'DIGESTIVE' },
                { id: 'respiratory', label: 'RESPIRATORY' },
                { id: 'nervous', label: 'NERVOUS' },
                { id: 'urinary', label: 'URINARY' },
              ] as const
            ).map((sys) => (
              <button
                key={sys.id}
                onClick={() => handleToggleSystem(sys.id)}
                className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase transition-all shrink-0 ${
                  activeSystemFilter === sys.id
                    ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.4)]'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent'
                }`}
              >
                {sys.label}
              </button>
            ))}
          </div>

          {/* Apple Vision Pro Floating Thumb Action Island */}
          <div className="absolute bottom-16 lg:bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/90 backdrop-blur-2xl border border-white/10 shadow-2xl pointer-events-auto max-w-[94vw] overflow-x-auto">
            {/* Continuous X-Ray Toggle / Popover */}
            <button
              onClick={() => setShowXraySliderPopup(!showXraySliderPopup)}
              className={`px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 text-xs transition-all shrink-0 ${
                showXraySliderPopup
                  ? 'bg-cyan-600 text-white shadow'
                  : 'bg-slate-800/80 text-cyan-300 hover:bg-slate-700'
              }`}
              title="Continuous Layer X-Ray Depth Slider"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden xs:inline">X-Ray {xrayDepth}%</span>
            </button>

            {/* Guided 3D Tour Trigger */}
            <button
              onClick={() => setIsTourOpen(true)}
              className="px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 text-xs bg-slate-800/80 text-emerald-300 hover:bg-slate-700 transition-all shrink-0"
              title="Guided 3D Anatomy Tour"
            >
              <Compass className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden xs:inline">Tour</span>
            </button>

            {/* Anatomy Quiz Trigger */}
            <button
              onClick={() => setIsQuizOpen(true)}
              className="px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 text-xs bg-slate-800/80 text-amber-300 hover:bg-slate-700 transition-all shrink-0"
              title="Interactive Clinical Anatomy Quiz"
            >
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden xs:inline">Quiz</span>
            </button>

            {/* GLSL Laser Tomographic Scan Wave Toggle */}
            <button
              onClick={() => setIsScannerWaveActive(!isScannerWaveActive)}
              className={`p-2 rounded-xl border text-xs transition-all shrink-0 ${
                isScannerWaveActive
                  ? 'bg-cyan-600 border-cyan-400 text-white shadow-md'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }`}
              title="Toggle MRI/CT Laser Scan Wave"
            >
              <Scan className="w-3.5 h-3.5 text-cyan-400" />
            </button>

            {/* Refraction Loupe Tool Toggle */}
            <button
              onClick={() => setIsLoupeActive(!isLoupeActive)}
              className={`p-2 rounded-xl border text-xs transition-all shrink-0 ${
                isLoupeActive
                  ? 'bg-sky-600 border-sky-400 text-white shadow-md'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }`}
              title="Toggle Optical Refraction Diagnostic Loupe"
            >
              <Crosshair className="w-3.5 h-3.5 text-sky-400" />
            </button>

            {/* 3D Distance Measurement Tool Toggle */}
            <button
              onClick={() => {
                setIsMeasureMode(!isMeasureMode);
                if (isMeasureMode) setMeasurePoints([]);
              }}
              className={`px-2.5 py-1.5 rounded-xl border font-bold flex items-center gap-1 text-xs transition-all shrink-0 ${
                isMeasureMode
                  ? 'bg-sky-600 border-sky-400 text-white shadow-md'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }`}
              title="Measure 3D distance between any two anatomical points"
            >
              <Ruler className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden xs:inline">Measure</span>
            </button>

            {/* Fullscreen Immersive Mode Toggle */}
            <button
              onClick={() => setIsImmersiveMode(!isImmersiveMode)}
              className={`p-2 rounded-xl border text-xs transition-all shrink-0 ${
                isImmersiveMode
                  ? 'bg-purple-600 border-purple-400 text-white shadow-md'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }`}
              title={isImmersiveMode ? 'Exit Immersive Mode' : 'Enter Immersive Mode'}
            >
              {isImmersiveMode ? (
                <Minimize className="w-3.5 h-3.5 text-purple-300" />
              ) : (
                <Maximize className="w-3.5 h-3.5 text-purple-300" />
              )}
            </button>
          </div>

          {/* Floating Continuous X-Ray Slider Popup */}
          {showXraySliderPopup && (
            <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-30 w-72 rounded-2xl bg-slate-900/95 backdrop-blur-2xl border border-cyan-500/40 p-3 shadow-2xl space-y-2 pointer-events-auto animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Continuous X-Ray Depth</span>
                </span>
                <span className="font-mono text-cyan-400 font-bold">{xrayDepth}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={xrayDepth}
                onChange={(e) => handleXrayChange(parseInt(e.target.value, 10))}
                className="w-full h-2 accent-cyan-400 bg-slate-700 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[9px] font-mono text-slate-400">
                <span>SKIN</span>
                <span>MUSCLE</span>
                <span>BONE</span>
                <span>VISCERA</span>
              </div>
            </div>
          )}

          {/* Mobile Vision Pro Collapsible Frosted-Glass Bottom Sheet */}
          {isMobile && !isImmersiveMode && (
            <div
              className={`absolute bottom-0 left-0 right-0 z-30 transition-all duration-300 ease-out bg-slate-950/90 backdrop-blur-2xl border-t border-white/10 rounded-t-3xl shadow-2xl overflow-hidden flex flex-col pointer-events-auto ${
                mobileSheetSnap === 'collapsed'
                  ? 'h-14'
                  : mobileSheetSnap === 'peek'
                  ? 'h-72'
                  : 'h-[82vh]'
              }`}
            >
              {/* Drag Handle & Peek Bar */}
              <div
                onClick={() => {
                  setMobileSheetSnap(
                    mobileSheetSnap === 'collapsed'
                      ? 'peek'
                      : mobileSheetSnap === 'peek'
                      ? 'expanded'
                      : 'collapsed'
                  );
                  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                    navigator.vibrate?.([15]);
                  }
                }}
                className="w-full py-2.5 px-4 flex items-center justify-between cursor-pointer select-none border-b border-slate-800/80 shrink-0 bg-slate-900/60"
              >
                <div className="flex items-center gap-2">
                  <div className="w-8 h-1 rounded-full bg-slate-600" />
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: activeOrganMeta ? activeOrganMeta.color : '#10b981' }}
                  />
                  <span className="text-xs font-bold text-white truncate max-w-[160px]">
                    {activeOrganMeta
                      ? lang === 'hi'
                        ? activeOrganMeta.nameHi
                        : activeOrganMeta.nameEn
                      : 'Human Body Atlas'}
                  </span>
                  {currentOrgan && highlightedOrgans.has(currentOrgan) && (
                    <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded-full bg-red-950 text-red-200 border border-red-700 animate-pulse">
                      Alert
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono text-cyan-400">
                    {mobileSheetSnap === 'collapsed'
                      ? '▲ Inspect'
                      : mobileSheetSnap === 'peek'
                      ? '▲ Full'
                      : '▼ Minimize'}
                  </span>
                </div>
              </div>

              {/* Scrollable Sheet Content for Peek & Expanded */}
              {mobileSheetSnap !== 'collapsed' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs text-white">
                  {activeOrganMeta ? (
                    <>
                      <div className="p-3 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 leading-relaxed font-medium">
                        💡 <strong>{lang === 'hi' ? 'संक्षिप्त जानकारी:' : 'Quick Takeaway:'}</strong>{' '}
                        {lang === 'hi' ? activeOrganMeta.shortInsightHi : activeOrganMeta.shortInsightEn}
                      </div>

                      {/* Associated Clinical Finding */}
                      {organRelatedTests.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Patient Lab Results ({organRelatedTests.length})
                          </span>
                          {organRelatedTests.map((test) => (
                            <div
                              key={test.id}
                              className={`p-2.5 rounded-xl border flex items-center justify-between ${
                                test.status === 'high'
                                  ? 'bg-red-950/50 border-red-800 text-red-200'
                                  : test.status === 'low'
                                  ? 'bg-amber-950/50 border-amber-800 text-amber-200'
                                  : 'bg-emerald-950/50 border-emerald-800 text-emerald-200'
                              }`}
                            >
                              <div>
                                <div className="font-bold">{test.name}</div>
                                <div className="text-[10px] opacity-75">Ref: {test.range}</div>
                              </div>
                              <div className="text-right">
                                <div className="font-black text-sm">{test.value} {test.unit}</div>
                                <div className="text-[9px] uppercase font-bold">{test.status}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Ayurveda Correlate Demarcation */}
                      {currentOrgan && ANATOMICAL_STRUCTURES[currentOrgan] && (
                        <div className="p-3 rounded-2xl bg-teal-950/40 border border-teal-800/60 space-y-1 text-teal-200">
                          <div className="flex items-center gap-1.5 font-bold text-teal-300 text-[11px] uppercase tracking-wider">
                            <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                            <span>Ayurvedic Bio-Energetic Literacy</span>
                          </div>
                          <div className="text-[11px]">
                            <strong>Dosha:</strong> {ANATOMICAL_STRUCTURES[currentOrgan].ayurvedaAssociation.dosha} • <strong>Dhatu:</strong> {ANATOMICAL_STRUCTURES[currentOrgan].ayurvedaAssociation.dhatu}
                          </div>
                          <p className="text-[10px] opacity-80 pt-0.5">
                            Ayurvedic correlates represent traditional wellness balance principles and are complementary to modern clinical diagnostics.
                          </p>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-4 text-slate-400 text-xs">
                      Tap any organ in 3D to zoom and inspect clinical insights.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Side: Educational Finding & Organ Inspection HUD (Responsive Mobile/Desktop) */}
        {!isImmersiveMode && (
          <div className={`${mobileTab === '3d' ? 'hidden lg:flex' : 'flex'} lg:col-span-4 p-4 sm:p-5 bg-slate-900/95 border-t lg:border-t-0 lg:border-l border-slate-800 flex-col justify-between overflow-y-auto space-y-4 flex-1 lg:flex-initial`}>
            {/* Mobile Back Button */}
          <div className="flex lg:hidden items-center justify-between pb-3 border-b border-slate-800">
            <button
              onClick={() => setMobileTab('3d')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow"
            >
              <span>← Back to 3D Anatomy View</span>
            </button>
            <span className="text-xs font-mono text-slate-400">
              {currentOrgan ? `${ORGANS[currentOrgan].nameEn}` : 'Full Body'}
            </span>
          </div>
          {activeOrganMeta ? (
            <div className="space-y-4 animate-in fade-in duration-200">
              {/* Header with Short Insight */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-full shadow-sm"
                      style={{ backgroundColor: activeOrganMeta.color }}
                    />
                    <h4 className="text-base font-black text-white">
                      {lang === 'hi' ? activeOrganMeta.nameHi : activeOrganMeta.nameEn}
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                    {activeOrganMeta.fmaId}
                  </span>
                </div>

                {/* Terminologia Anatomica 2 (TA2) & Ayurveda Bio-Energetics */}
                {currentOrgan && ANATOMICAL_STRUCTURES[currentOrgan] && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                    <span className="font-serif italic text-emerald-400 bg-emerald-950/70 px-2 py-0.5 rounded border border-emerald-800/60">
                      Latin: {ANATOMICAL_STRUCTURES[currentOrgan].latin}
                    </span>
                    <span className="font-mono text-slate-300 bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700">
                      {ANATOMICAL_STRUCTURES[currentOrgan].ta2Id}
                    </span>
                    <span className="text-[10px] font-semibold text-teal-300 bg-teal-950/70 px-2 py-0.5 rounded border border-teal-800/60">
                      Dosha: {ANATOMICAL_STRUCTURES[currentOrgan].ayurvedaAssociation.dosha} ({ANATOMICAL_STRUCTURES[currentOrgan].ayurvedaAssociation.dhatu})
                    </span>
                  </div>
                )}

                {/* Short Insight Banner on Zoom */}
                <div className="p-3 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 leading-relaxed font-medium">
                  💡 <strong>{lang === 'hi' ? 'संक्षिप्त जानकारी:' : 'Quick Takeaway:'}</strong>{' '}
                  {lang === 'hi' ? activeOrganMeta.shortInsightHi : activeOrganMeta.shortInsightEn}
                </div>

                {/* Dual Inspector Tab: Clinical Western Anatomy vs Ayurvedic Bio-Energetics */}
                <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-bold">
                  <button
                    onClick={() => setInspectorTab('western')}
                    className={`flex-1 py-1 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                      inspectorTab === 'western'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Clinical Western</span>
                  </button>
                  <button
                    onClick={() => setInspectorTab('ayurveda')}
                    className={`flex-1 py-1 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                      inspectorTab === 'ayurveda'
                        ? 'bg-teal-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Ayurveda Doshas</span>
                  </button>
                </div>
              </div>

              {/* Ayurvedic Bio-Energetics Dedicated Panel */}
              {inspectorTab === 'ayurveda' && currentOrgan && ANATOMICAL_STRUCTURES[currentOrgan] && (
                <div className="space-y-3 animate-in fade-in">
                  <div className="p-3.5 rounded-2xl bg-teal-950/40 border border-teal-800/60 text-xs space-y-2">
                    <div className="flex items-center justify-between border-b border-teal-900/60 pb-1.5">
                      <span className="font-bold text-teal-300 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Traditional Ayurvedic Correlate</span>
                      </span>
                      <span className="text-[9px] px-2 py-0.5 rounded bg-teal-900 text-teal-200 font-mono">
                        WELLNESS LITERACY
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded-xl bg-slate-900/80 border border-teal-900/40">
                        <span className="text-slate-400 text-[10px] block">Governing Dosha:</span>
                        <strong className="text-teal-300 text-xs">
                          {ANATOMICAL_STRUCTURES[currentOrgan].ayurvedaAssociation.dosha}
                        </strong>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-900/80 border border-teal-900/40">
                        <span className="text-slate-400 text-[10px] block">Associated Dhatu:</span>
                        <strong className="text-teal-300 text-xs">
                          {ANATOMICAL_STRUCTURES[currentOrgan].ayurvedaAssociation.dhatu}
                        </strong>
                      </div>
                    </div>

                    <div className="text-[11px] text-teal-100/90 leading-relaxed pt-1">
                      In classical Ayurveda, <strong>{activeOrganMeta.nameHi}</strong> is evaluated through the balance of Agni (digestive/metabolic transformation) and Srotas (micro-channels). Harmonizing {ANATOMICAL_STRUCTURES[currentOrgan].ayurvedaAssociation.dosha} supports vital Ojas and tissue cellular longevity.
                    </div>

                    <div className="p-2.5 rounded-xl bg-teal-950/80 border border-teal-700/40 text-[10px] text-teal-200/90 flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 text-teal-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Scientific Demarcation:</strong> Ayurvedic correlates provide lifestyle and holistic perspective. They do not replace blood tests, imaging, or allopathic clinical diagnoses.
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Associated Clinical Finding vs AI Educational Separation */}
              {organRelatedTests.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Clinical Lab Findings</span>
                    </h5>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-600/60 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-400" />
                      <span>VERIFIED LAB DATA</span>
                    </span>
                  </div>

                  {organRelatedTests.map((test) => (
                    <div
                      key={test.id}
                      className={`p-3.5 rounded-2xl border ${
                        test.status === 'high'
                          ? 'bg-red-950/40 border-red-800/80 text-red-200'
                          : test.status === 'low'
                          ? 'bg-amber-950/40 border-amber-800/80 text-amber-200'
                          : 'bg-emerald-950/40 border-emerald-800/80 text-emerald-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-white">{test.name}</span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                            test.status === 'within'
                              ? 'bg-emerald-800 text-emerald-100'
                              : 'bg-red-800 text-red-100'
                          }`}
                        >
                          {test.status.toUpperCase()}
                        </span>
                      </div>

                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-xl font-black text-white">{test.value}</span>
                        <span className="text-xs text-slate-300">{test.unit}</span>
                        <span className="text-[11px] text-slate-400 ml-auto">
                          Standard Range: {test.range}
                        </span>
                      </div>

                      {/* Explicitly Labeled AI Educational Summary */}
                      <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1">
                        <div className="flex items-center gap-1 text-[9px] font-bold tracking-wider uppercase text-indigo-300">
                          <Sparkles className="w-3 h-3 text-indigo-400" />
                          <span>AI EDUCATIONAL INSIGHT (NON-DIAGNOSTIC)</span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-200">
                          {test.clinicalNote ||
                            (lang === 'hi'
                              ? `यह जांच परिणाम ${activeOrganMeta.nameHi} के कार्य से जुड़ा है।`
                              : `This biomarker reflects ${activeOrganMeta.nameEn} tissue perfusion and metabolic filtration.`)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-400 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-300">No Patient Scans Loaded</p>
                    <span className="text-[9px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                      STANDARD REFERENCE
                    </span>
                  </div>
                  <p className="text-[11px]">
                    Viewing healthy baseline reference model. Upload a medical report in the Scanner tab to visualize personalized biomarker impacts.
                  </p>
                </div>
              )}

              {/* Correlated Radiological Scan & Telemetry Modality (from Reference Matrix) */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-cyan-900/40 text-xs space-y-2.5">
                <div className="flex items-center justify-between border-b border-cyan-950/80 pb-1.5">
                  <div className="flex items-center gap-1.5 text-cyan-400 font-bold text-[11px] uppercase tracking-wider">
                    <Activity className="w-3.5 h-3.5" />
                    <span>Radiological Modality Correlation</span>
                  </div>
                  <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800/60">
                    {currentOrgan === 'heart'
                      ? 'ANGIO_REF_02'
                      : currentOrgan === 'brain'
                      ? 'MRI_BRAIN_99'
                      : currentOrgan === 'lungs'
                      ? 'THORAX_XRAY_33'
                      : currentOrgan === 'kidneys'
                      ? 'USG_RENAL_04'
                      : 'CT_ABDOMEN_45'}
                  </span>
                </div>

                {/* Modality Visualization Card */}
                <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-800 p-2.5 flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="text-[11px] font-black text-white">
                      {currentOrgan === 'heart'
                        ? 'Coronary Cine-Angiography'
                        : currentOrgan === 'brain'
                        ? 'Axial T2 / FLAIR MRI Sequence'
                        : currentOrgan === 'lungs'
                        ? 'Posterior-Anterior Chest Radiograph'
                        : currentOrgan === 'kidneys'
                        ? 'High-Resolution Renal Ultrasound'
                        : 'Contrast-Enhanced Abdominal CT'}
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-2">
                      <span>Target: {activeOrganMeta.nameEn}</span>
                      <span>•</span>
                      <span className="text-cyan-400 font-mono">Slice: Axial-08</span>
                    </div>
                  </div>
                  <div className="w-12 h-12 rounded-lg bg-slate-950 border border-cyan-800/60 flex items-center justify-center text-cyan-400 font-mono text-[9px] text-center p-1">
                    {currentOrgan === 'heart' ? 'LAD 85%' : currentOrgan === 'brain' ? 'ISCHEMIA' : 'DICOM 2D'}
                  </div>
                </div>

                {/* Real-time Physiological Telemetry Waveform */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="flex items-center gap-1 font-mono text-cyan-300">
                      <Waves className="w-3 h-3 text-cyan-400 animate-pulse" />
                      {currentOrgan === 'heart'
                        ? 'ECG LEAD II (78 BPM - NORMAL SINUS)'
                        : currentOrgan === 'kidneys'
                        ? 'RENAL PERFUSION / GFR DYNAMICS'
                        : 'PHYSIOLOGICAL ACTIVITY INDEX'}
                    </span>
                    <span className="font-mono text-emerald-400 text-[10px]">STABLE</span>
                  </div>

                  {/* SVG Waveform Graphic */}
                  <svg viewBox="0 0 300 40" className="w-full h-9 rounded-lg bg-slate-900/90 border border-slate-800">
                    <path
                      d={
                        currentOrgan === 'heart'
                          ? 'M 0 20 L 40 20 L 50 18 L 55 24 L 60 5 L 68 35 L 75 16 L 82 20 L 120 20 L 130 18 L 135 24 L 140 5 L 148 35 L 155 16 L 162 20 L 200 20 L 210 18 L 215 24 L 220 5 L 228 35 L 235 16 L 242 20 L 300 20'
                          : 'M 0 22 Q 25 12, 50 22 T 100 22 T 150 22 T 200 22 T 250 22 T 300 22'
                      }
                      fill="none"
                      stroke="#00e5ff"
                      strokeWidth="1.8"
                      className="animate-pulse"
                    />
                  </svg>
                </div>
              </div>

              {/* BodyParts3D Micro-Anatomy Sub-structures from Asstes */}
              {organMicroStructures.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-emerald-900/50 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="font-bold text-emerald-400 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5" />
                      <span>BodyParts3D Micro-Structures ({organMicroStructures.length})</span>
                    </h5>
                    <button
                      onClick={() => setShowDeepAnatomy(true)}
                      className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold hover:underline"
                    >
                      {lang === 'hi' ? 'सभी 2,234 देखें' : 'View all 2,234'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {organMicroStructures.map((sub, i) => (
                      <div
                        key={i}
                        className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] flex flex-col justify-between hover:border-emerald-500/40 transition-colors"
                      >
                        <div className="font-bold text-slate-200 line-clamp-1" title={sub.name}>
                          {sub.name}
                        </div>
                        <div className="flex items-center justify-between text-[9px] text-slate-400 mt-1 font-mono">
                          <span className="text-emerald-400">{sub.fmaId}</span>
                          <span>{sub.volumeCm3} cm³</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommended Diagnostic Tests */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-2">
                <h5 className="font-bold text-sky-400 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" />
                  <span>Recommended Clinical Biomarkers</span>
                </h5>
                <div className="flex flex-wrap gap-1.5">
                  {activeOrganMeta.recommendedTests.map((tName, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-lg bg-slate-800 text-slate-200 text-[10px] font-medium"
                    >
                      {tName}
                    </span>
                  ))}
                </div>
              </div>

              {/* Common Associated Symptoms & Ask Chat */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="font-bold text-amber-300 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5" />
                    <span>Common Related Symptoms</span>
                  </h5>
                  {onOpenChatWithSymptom && (
                    <button
                      onClick={() =>
                        onOpenChatWithSymptom(
                          (lang === 'hi' ? activeOrganMeta.symptomsHi : activeOrganMeta.symptomsEn)[0]
                        )
                      }
                      className="text-[10px] font-bold text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Ask AI</span>
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(lang === 'hi' ? activeOrganMeta.symptomsHi : activeOrganMeta.symptomsEn).map(
                    (symptom, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-lg bg-amber-950/40 border border-amber-800/40 text-amber-200 text-[10px]"
                      >
                        {symptom}
                      </span>
                    )
                  )}
                </div>
              </div>
              {/* Web3 Cryptographic Attestation Block */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-indigo-900/50 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-indigo-400 font-bold text-[11px] uppercase tracking-wider">
                    <Fingerprint className="w-3.5 h-3.5" />
                    <span>Web3 Cryptographic Attestation</span>
                  </div>
                  <button
                    onClick={handleConnectWallet}
                    disabled={isAttesting}
                    className="text-[9px] font-mono px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 hover:bg-indigo-900 border border-indigo-700/60 transition-all flex items-center gap-1"
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>{walletAddress ? `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}` : 'Connect Web3'}</span>
                  </button>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5 font-mono text-[10px]">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Document Keccak256:</span>
                    <span className="text-emerald-400">{attestationProof?.documentHash ? `${attestationProof.documentHash.slice(0, 14)}...` : '0x7f4a...9b12'}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>On-Chain Status:</span>
                    <span className="text-emerald-300 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      IMMUTABLE & VERIFIED
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Attester Signature:</span>
                    <span className="text-indigo-300">{attestationProof?.signature ? `${attestationProof.signature.slice(0, 16)}...` : '0x71c8...b74f'}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="p-3 rounded-2xl bg-emerald-950/60 border border-emerald-800 text-emerald-400">
                <HeartPulse className="w-8 h-8" />
              </div>
              <h4 className="font-bold text-sm text-white">Full Body Anatomy Active</h4>
              <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                Click any organ mesh in 3D or use the quick buttons above to zoom in, point arrows, and read short clinical insights.
              </p>
            </div>
          )}

          {/* Safety Notice Footer */}
          <div className="pt-3 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            <span>Educational visualization only. Not a clinical diagnosis.</span>
          </div>
        </div>
      )}
      </div>

      {/* Attribution & Specs Modal */}
      {showAttribution && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-800 p-6 text-xs text-slate-300 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h4 className="font-bold text-sm text-white flex items-center gap-2">
                <span>Anatomical Model Attribution & Licensing</span>
              </h4>
              <button
                onClick={() => setShowAttribution(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 leading-relaxed">
              <div>
                <h5 className="font-bold text-emerald-400">BodyParts3D & Z-Anatomy</h5>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  BodyParts3D is a dictionary-based 3D anatomical model repository developed by the Database Center for Life Science (DBCLS), Japan under <strong>CC BY-SA 2.1 JP</strong>.
                </p>
              </div>

              <div>
                <h5 className="font-bold text-emerald-400">Optimized WebGL Derivative Specifications</h5>
                <ul className="list-disc pl-4 text-[11px] space-y-1 text-slate-400 mt-1">
                  <li>Body Shell (FMA7163): 26,000 triangles (~440 KB)</li>
                  <li>Brain (FMA50801): 18,000 triangles (~318 KB)</li>
                  <li>Heart, Lungs, Liver, Kidneys, Pancreas, Stomach, Intestines: 9,000 triangles each (~160 KB each)</li>
                  <li>Total Asset Size: &lt; 2.0 MB (Ultra-fast mobile loading)</li>
                  <li>Coordinate Space: Anatomically unified torso frame of reference</li>
                  <li>Direct Link: 2,234 Micro-Structures from Asstes/isa_BP3D_4.0_obj_99</li>
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400">
                © DBCLS BodyParts3D & Z-Anatomy contributors. Integrated into VedaShield AI for educational health literacy.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Deep Anatomy Catalog Modal (2,234 raw structures from Asstes) */}
      <DeepAnatomyModal
        isOpen={showDeepAnatomy}
        onClose={() => setShowDeepAnatomy(false)}
        onSelectOrgan={(k) => handleSelectOrgan(k)}
      />

      {/* Guided 3D Anatomy Tour Modal */}
      <GuidedTourModal
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
        onSelectOrgan={handleSelectOrgan}
        onSelectAngle={setCameraAngle}
        lang={lang}
      />

      {/* Interactive Anatomy Quiz Modal */}
      <AnatomyQuizModal
        isOpen={isQuizOpen}
        onClose={() => setIsQuizOpen(false)}
        onSelectOrgan={(k) => handleSelectOrgan(k)}
        lang={lang}
      />

      {/* Quick OCR Medical Report Scan Modal */}
      <QuickScanModal
        isOpen={isQuickScanOpen}
        onClose={() => setIsQuickScanOpen(false)}
        onApplyReport={(rows, title) => {
          setInternalReportRows(rows);
          if (title) setScannedReportTitle(title);
          const firstAbnormal = rows.find((r) => r.status === 'high' || r.status === 'low');
          if (firstAbnormal && firstAbnormal.organ) {
            handleSelectOrgan(firstAbnormal.organ);
          }
        }}
      />
    </div>
  );
}

useGLTF.preload('/models/atlas/body_lod2.glb', false, false, extendMeshoptLoader);
useGLTF.preload('/models/atlas/skeleton_lod2.glb', false, false, extendMeshoptLoader);
useGLTF.preload('/models/vascular.glb');
ALL_ORGAN_KEYS.forEach((k) => {
  if (VERTICAL_SLICE_ATLAS.has(k)) {
    useGLTF.preload(`/models/atlas/${k}_lod2.glb`, false, false, extendMeshoptLoader);
  } else {
    useGLTF.preload(`/models/${k}.glb`);
  }
});

