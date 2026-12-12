import * as THREE from 'three';
import type { ComponentEntry } from '@/lib/components/schema';
import {
  attachStandardHelpers,
  type BuilderOptions,
  type BuiltComponent3D,
  PITCH,
  type PinAttachmentPoint,
} from './types';

function createDiscStampTexture(code: string, maxAniso: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#d9822b';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#1c1917';
  ctx.font = 'bold 74px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 128, 122);

  ctx.fillStyle = 'rgba(28,25,23,0.75)';
  ctx.fillRect(62, 166, 132, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createElectrolyticSleeveTexture(
  label: string,
  bodyColor: string,
  maxAniso: number
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bodyColor;
  ctx.fillRect(0, 0, 512, 256);

  // Iconic light grey cathode stripe with minus arrows
  ctx.fillStyle = '#d4dbe4';
  ctx.fillRect(360, 0, 92, 256);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 48px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('−', 406, 62);
  ctx.fillText('−', 406, 132);
  ctx.fillText('−', 406, 202);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 44px "IBM Plex Mono", monospace';
  ctx.fillText(label, 185, 108);
  ctx.font = '600 24px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('25V  105°C', 185, 166);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildCeramicCapacitor(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `cap-ceramic-${component.id}`;

  const code = component.visualParams?.labelCode ?? '104';
  const span = (component.footprint.widthPitch || 2) * PITCH;
  const halfSpan = span / 2;

  const discTex = createDiscStampTexture(code, options.maxAnisotropy ?? 8);
  const discMat = new THREE.MeshStandardMaterial({
    map: discTex ?? undefined,
    color: discTex ? 0xffffff : 0xd9822b,
    roughness: 0.42,
    metalness: 0.04,
  });

  // Flattened ceramic disc
  const discGeo = new THREE.CylinderGeometry(0.74, 0.74, 0.34, 28);
  discGeo.rotateX(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.set(0, 1.35, 0);
  disc.castShadow = true;
  group.add(disc);

  // Dipped epoxy beads at lead roots
  const beadGeo = new THREE.SphereGeometry(0.19, 12, 12);
  const beadMat = new THREE.MeshStandardMaterial({ color: 0xc26e1f, roughness: 0.48 });

  const pins: PinAttachmentPoint[] = [];
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1;
    const x = sign * halfSpan;

    const bead = new THREE.Mesh(beadGeo, beadMat);
    bead.position.set(sign * 0.42, 0.72, 0);
    group.add(bead);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.42, 0.75, 0),
      new THREE.Vector3(x, 0.42, 0),
      new THREE.Vector3(x, -0.25, 0),
    ]);
    const leadMat = new THREE.MeshStandardMaterial({
      color: 0xd4dbe4,
      roughness: 0.24,
      metalness: 0.9,
    });
    const leadMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.065, 8, false), leadMat);
    leadMesh.castShadow = true;
    group.add(leadMesh);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? `C${i + 1}`,
      localPosition: new THREE.Vector3(x, 0, 0),
      mesh: leadMesh,
    });
  }

  return attachStandardHelpers(component, group, pins);
}

export function buildElectrolyticCapacitor(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `cap-elec-${component.id}`;

  const label = component.visualParams?.labelCode ?? '10µF';
  const bodyColor = component.visualParams?.bodyColor ?? '#1e3a5f';
  const span = (component.footprint.widthPitch || 2) * PITCH;
  const halfSpan = span / 2;

  const isLarge = label.includes('470') || label.includes('100');
  const radius = isLarge ? 0.88 : 0.66;
  const height = isLarge ? 2.15 : 1.75;
  const baseY = 0.55;

  const sleeveTex = createElectrolyticSleeveTexture(label, bodyColor, options.maxAnisotropy ?? 8);
  const sleeveMat = new THREE.MeshStandardMaterial({
    map: sleeveTex ?? undefined,
    color: sleeveTex ? 0xffffff : 0x1e3a5f,
    roughness: 0.36,
    metalness: 0.14,
  });

  const canMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 32, 1, true),
    sleeveMat
  );
  canMesh.position.set(0, baseY + height / 2, 0);
  canMesh.castShadow = true;
  group.add(canMesh);

  // Metallic scored aluminum vent cap on top
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ec,
    roughness: 0.22,
    metalness: 0.92,
  });
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius, 0.09, 32), metalMat);
  topCap.position.set(0, baseY + height + 0.02, 0);
  group.add(topCap);

  // K-vent score lines on aluminum top
  const scoreMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 });
  for (let a = 0; a < 3; a++) {
    const score = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.2, 0.02, 0.04), scoreMat);
    score.position.set(0, baseY + height + 0.07, 0);
    score.rotation.y = (a * Math.PI) / 3;
    group.add(score);
  }

  // Rubber bottom bung
  const bung = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, 0.1, 24),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
  );
  bung.position.set(0, baseY, 0);
  group.add(bung);

  // Radial leads (+ on -X, - on +X aligned with cathode stripe)
  const pins: PinAttachmentPoint[] = [];
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1;
    const x = sign * halfSpan;
    const leadMat = new THREE.MeshStandardMaterial({
      color: 0xd4dbe4,
      roughness: 0.22,
      metalness: 0.92,
    });
    const leadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * (radius * 0.42), baseY, 0),
      new THREE.Vector3(x, 0.25, 0),
      new THREE.Vector3(x, -0.25, 0),
    ]);
    const leadMesh = new THREE.Mesh(new THREE.TubeGeometry(leadCurve, 10, 0.07, 8, false), leadMat);
    leadMesh.castShadow = true;
    group.add(leadMesh);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? (i === 0 ? '+' : '−'),
      localPosition: new THREE.Vector3(x, 0, 0),
      mesh: leadMesh,
    });
  }

  return attachStandardHelpers(component, group, pins);
}
