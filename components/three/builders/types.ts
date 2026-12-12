import * as THREE from 'three';
import type { ComponentEntry } from '@/lib/components/schema';

/**
 * Standard breadboard pitch in world units (1.0 unit = 2.54 mm = 0.1 inch),
 * matching /lib/kit-geometry.ts so every built model snaps directly onto DL-ADTKP holes.
 */
export const PITCH = 1.0;

export interface PinAttachmentPoint {
  number: number;
  name: string;
  /** Local attachment coordinate relative to group pivot (bottom-center at Y = 0) */
  localPosition: THREE.Vector3;
  /** Optional physical pin mesh for hover highlighting */
  mesh?: THREE.Mesh;
}

export interface BuiltComponent3D {
  componentId: string;
  group: THREE.Group;
  pins: PinAttachmentPoint[];
  /** Returns current world-space attachment points for all pins after group transforms */
  getWorldPinPositions: () => Array<{ number: number; name: string; worldPosition: THREE.Vector3 }>;
  /** Highlights a specific pin number on the 3D model (or clears highlight when null) */
  highlightPin: (pinNumber: number | null) => void;
  /** Disposes all GPU geometries, materials, and procedural textures owned by this model */
  dispose: () => void;
}

export interface BuilderOptions {
  /** Override 4-band or 5-band resistor rendering */
  resistorBands?: 4 | 5;
  /** Illuminate LED / 7-segment preview */
  energized?: boolean;
  /** Anisotropy cap for CanvasTextures */
  maxAnisotropy?: number;
}

export function disposeThreeGroup(root: THREE.Object3D): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeo.has(mesh.geometry)) {
      seenGeo.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const m of mats) {
      if (seenMat.has(m)) continue;
      seenMat.add(m);
      const std = m as THREE.MeshStandardMaterial;
      if (std.map && !seenTex.has(std.map)) {
        seenTex.add(std.map);
        std.map.dispose();
      }
      if (std.emissiveMap && !seenTex.has(std.emissiveMap)) {
        seenTex.add(std.emissiveMap);
        std.emissiveMap.dispose();
      }
      m.dispose();
    }
  });
}

export function attachStandardHelpers(
  component: ComponentEntry,
  group: THREE.Group,
  pins: PinAttachmentPoint[]
): BuiltComponent3D {
  const defaultPinMat = new Map<THREE.Mesh, { color: number; emissive: number; ei: number }>();

  for (const p of pins) {
    if (p.mesh && p.mesh.material instanceof THREE.MeshStandardMaterial) {
      defaultPinMat.set(p.mesh, {
        color: p.mesh.material.color.getHex(),
        emissive: p.mesh.material.emissive.getHex(),
        ei: p.mesh.material.emissiveIntensity,
      });
    }
  }

  const highlightPin = (pinNumber: number | null) => {
    for (const p of pins) {
      if (!p.mesh) continue;
      const mat = p.mesh.material as THREE.MeshStandardMaterial;
      const orig = defaultPinMat.get(p.mesh);
      if (!orig) continue;
      if (pinNumber !== null && p.number === pinNumber) {
        mat.color.setHex(0xfbbf24);
        mat.emissive.setHex(0xf97316);
        mat.emissiveIntensity = 1.65;
        p.mesh.scale.set(1.45, 1.15, 1.45);
      } else {
        mat.color.setHex(orig.color);
        mat.emissive.setHex(orig.emissive);
        mat.emissiveIntensity = orig.ei;
        p.mesh.scale.set(1, 1, 1);
      }
    }
  };

  const getWorldPinPositions = () => {
    group.updateMatrixWorld(true);
    return pins.map((p) => ({
      number: p.number,
      name: p.name,
      worldPosition: p.localPosition.clone().applyMatrix4(group.matrixWorld),
    }));
  };

  return {
    componentId: component.id,
    group,
    pins,
    getWorldPinPositions,
    highlightPin,
    dispose: () => disposeThreeGroup(group),
  };
}
