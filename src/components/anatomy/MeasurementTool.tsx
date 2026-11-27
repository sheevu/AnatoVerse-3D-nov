import React from 'react';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';

export interface MeasurementPoint {
  position: [number, number, number];
}

interface MeasurementToolProps {
  active: boolean;
  points: MeasurementPoint[];
  onClear: () => void;
}

/**
 * 3D Anatomical Distance Measurement Overlay
 * Renders two 3D anchor spheres, a connecting laser line, and a floating cm/mm badge.
 * 1 Three.js unit ≈ 100 cm (calibrated to 1.72m human torso scale).
 */
export function MeasurementTool({ active, points, onClear }: MeasurementToolProps) {
  if (!active || points.length === 0) return null;

  const p1 = new THREE.Vector3(...points[0].position);
  const p2 = points.length > 1 ? new THREE.Vector3(...points[1].position) : null;

  const distanceCm = p2 ? (p1.distanceTo(p2) * 100).toFixed(1) : null;
  const midPoint: [number, number, number] | null = p2
    ? [(p1.x + p2.x) / 2, (p1.y + p2.y) / 2 + 0.06, (p1.z + p2.z) / 2]
    : null;

  return (
    <group>
      {/* First Anchor Point */}
      <mesh position={points[0].position}>
        <sphereGeometry args={[0.018, 16, 16]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.5} />
      </mesh>

      {/* Second Anchor Point & Connecting Line */}
      {p2 && (
        <>
          <mesh position={points[1].position}>
            <sphereGeometry args={[0.018, 16, 16]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.5} />
          </mesh>

          <Line
            points={[points[0].position, points[1].position]}
            color="#38bdf8"
            lineWidth={2.5}
            dashed
            dashSize={0.03}
            gapSize={0.015}
          />

          {midPoint && distanceCm && (
            <Html position={midPoint} center style={{ pointerEvents: 'auto' }}>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/95 border border-sky-400/80 text-sky-200 text-[11px] font-mono font-bold shadow-xl backdrop-blur-md whitespace-nowrap">
                <span>📏 {distanceCm} cm</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onClear();
                  }}
                  className="ml-1 px-1.5 py-0.5 rounded-full bg-sky-500/20 hover:bg-sky-500/40 text-sky-300 text-[9px]"
                  title="Clear measurement"
                >
                  ✕
                </button>
              </div>
            </Html>
          )}
        </>
      )}
    </group>
  );
}
