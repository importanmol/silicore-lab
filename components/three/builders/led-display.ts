import * as THREE from 'three';
import type { ComponentEntry } from '@/lib/components/schema';
import {
  attachStandardHelpers,
  type BuilderOptions,
  type BuiltComponent3D,
  PITCH,
  type PinAttachmentPoint,
} from './types';

export function buildLed5mm(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `led-${component.id}`;

  const hex = new THREE.Color(component.visualParams?.ledColor ?? '#ef4444');
  const energized = options.energized ?? true;
  const halfSpan = ((component.footprint.widthPitch || 2) * PITCH) / 2;

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: energized ? 0.72 : 0.06,
    roughness: 0.16,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.88,
  });

  // Flange base ring (with subtle cathode flat side)
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.22, 24), lensMat);
  flange.position.set(0, 0.82, 0);
  group.add(flange);

  // Cylindrical body
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.92, 24), lensMat);
  barrel.position.set(0, 1.38, 0);
  barrel.castShadow = true;
  group.add(barrel);

  // Hemispherical top dome
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    lensMat
  );
  dome.position.set(0, 1.84, 0);
  group.add(dome);

  // Internal metallic anvil/post cup visible through lens
  const anvilMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.92,
  });
  const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.08), anvilMat);
  anvil.position.set(0.14, 1.3, 0);
  group.add(anvil);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.08), anvilMat);
  post.position.set(-0.18, 1.28, 0);
  group.add(post);

  // Soft emissive halo sphere when lit
  if (energized) {
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.84, 18, 14),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );
    halo.position.set(0, 1.72, 0);
    group.add(halo);
  }

  // Two leads: Anode (+) on -X, Cathode (-) on +X
  const pins: PinAttachmentPoint[] = [];
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1;
    const x = sign * halfSpan;
    const leadMat = new THREE.MeshStandardMaterial({
      color: 0xd4dbe4,
      roughness: 0.22,
      metalness: 0.92,
    });
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.26, 0.78, 0),
      new THREE.Vector3(x, 0.36, 0),
      new THREE.Vector3(x, -0.26, 0),
    ]);
    const leadMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.068, 8, false), leadMat);
    leadMesh.castShadow = true;
    group.add(leadMesh);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? (i === 0 ? 'A (+)' : 'K (−)'),
      localPosition: new THREE.Vector3(x, 0, 0),
      mesh: leadMesh,
    });
  }

  return attachStandardHelpers(component, group, pins);
}

function createSevenSegFaceTexture(
  color: string,
  energized: boolean,
  labelCode: string,
  maxAniso: number
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#181a20';
  ctx.fillRect(0, 0, 256, 384);

  const onFill = energized ? color : '#3b2020';
  const offFill = '#2a2d36';
  const drawH = (x: number, y: number, w: number, active: boolean) => {
    ctx.fillStyle = active ? onFill : offFill;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12, y - 12);
    ctx.lineTo(x + w - 12, y - 12);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - 12, y + 12);
    ctx.lineTo(x + 12, y + 12);
    ctx.closePath();
    ctx.fill();
  };
  const drawV = (x: number, y: number, h: number, active: boolean) => {
    ctx.fillStyle = active ? onFill : offFill;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12, y + 12);
    ctx.lineTo(x + 12, y + h - 12);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x - 12, y + h - 12);
    ctx.lineTo(x - 12, y + 12);
    ctx.closePath();
    ctx.fill();
  };

  // Display classic "8" (all 7 segments lit when energized)
  drawH(58, 56, 130, true); // a
  drawV(194, 62, 118, true); // b
  drawV(194, 196, 118, true); // c
  drawH(58, 320, 130, true); // d
  drawV(52, 196, 118, true); // e
  drawV(52, 62, 118, true); // f
  drawH(58, 188, 130, true); // g

  // Decimal point
  ctx.fillStyle = energized ? onFill : offFill;
  ctx.beginPath();
  ctx.arc(222, 318, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(labelCode, 14, 368);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildSevenSegmentDisplay(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `seven-seg-${component.id}`;

  const color = component.visualParams?.ledColor ?? '#ef4444';
  const code = component.visualParams?.labelCode ?? 'CC';
  const energized = options.energized ?? true;

  const w = 4.9;
  const d = 6.8;
  const h = 1.6;
  const baseY = 0.52;

  const sideMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.65, metalness: 0.04 });
  const faceTex = createSevenSegFaceTexture(color, energized, code, options.maxAnisotropy ?? 8);
  const topMat = new THREE.MeshStandardMaterial({
    map: faceTex ?? undefined,
    color: faceTex ? 0xffffff : 0x181a20,
    emissive: new THREE.Color(color),
    emissiveIntensity: energized ? 0.25 : 0.0,
    roughness: 0.35,
  });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
  );
  body.position.set(0, baseY + h / 2, 0);
  body.castShadow = true;
  group.add(body);

  // 10 pins: 5 on +Z (pins 1..5 left->right), 5 on -Z (pins 6..10 right->left)
  const pins: PinAttachmentPoint[] = [];
  const legGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.9, 8);
  for (let i = 0; i < 10; i++) {
    const isBottom = i < 5;
    const idxX = isBottom ? i : 9 - i;
    const x = -2 * PITCH + idxX * PITCH;
    const z = isBottom ? 3 * PITCH : -3 * PITCH;

    const legMat = new THREE.MeshStandardMaterial({
      color: 0xd4dbe4,
      roughness: 0.22,
      metalness: 0.92,
    });
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(x, 0.2, z);
    group.add(leg);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? `P${i + 1}`,
      localPosition: new THREE.Vector3(x, 0, z),
      mesh: leg,
    });
  }

  return attachStandardHelpers(component, group, pins);
}

export function buildLedBarGraph(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `led-bar-${component.id}`;

  const energized = options.energized ?? true;
  const w = 10 * PITCH;
  const d = 2.6;
  const h = 1.25;
  const baseY = 0.5;

  const casing = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.62, metalness: 0.08 })
  );
  casing.position.set(0, baseY + h / 2, 0);
  casing.castShadow = true;
  group.add(casing);

  // 10 illuminated bars (green -> yellow -> red gradient like real lab VU/logic bars)
  for (let i = 0; i < 10; i++) {
    const barColor = i < 6 ? 0x22c55e : i < 8 ? 0xeab308 : 0xef4444;
    const barLit = energized && i < 7;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.14, 1.75),
      new THREE.MeshStandardMaterial({
        color: barColor,
        emissive: barColor,
        emissiveIntensity: barLit ? 0.85 : 0.08,
        roughness: 0.28,
      })
    );
    bar.position.set(-4.5 + i * PITCH, baseY + h + 0.02, 0);
    group.add(bar);
  }

  // 20 DIP legs
  const pins: PinAttachmentPoint[] = [];
  const legGeo = new THREE.BoxGeometry(0.14, 0.85, 0.08);
  for (let i = 0; i < 20; i++) {
    const isBottom = i < 10;
    const idxX = isBottom ? i : 19 - i;
    const x = -4.5 + idxX * PITCH;
    const z = isBottom ? PITCH : -PITCH;
    const legMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.24, metalness: 0.9 });
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(x, 0.25, z);
    group.add(leg);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? `P${i + 1}`,
      localPosition: new THREE.Vector3(x, 0, z),
      mesh: leg,
    });
  }

  return attachStandardHelpers(component, group, pins);
}
