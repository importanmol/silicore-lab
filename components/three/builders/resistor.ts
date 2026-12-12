import * as THREE from 'three';
import type { ComponentEntry } from '@/lib/components/schema';
import {
  attachStandardHelpers,
  type BuilderOptions,
  type BuiltComponent3D,
  PITCH,
  type PinAttachmentPoint,
} from './types';

export interface ResistorColorBand {
  name: string;
  hex: number;
}

const DIGIT_COLORS: ResistorColorBand[] = [
  { name: 'Black', hex: 0x18181b },
  { name: 'Brown', hex: 0x7c3a1a },
  { name: 'Red', hex: 0xdc2626 },
  { name: 'Orange', hex: 0xf97316 },
  { name: 'Yellow', hex: 0xfacc15 },
  { name: 'Green', hex: 0x16a34a },
  { name: 'Blue', hex: 0x2563eb },
  { name: 'Violet', hex: 0x9333ea },
  { name: 'Grey', hex: 0x6b7280 },
  { name: 'White', hex: 0xf8fafc },
];

const GOLD_BAND: ResistorColorBand = { name: 'Gold', hex: 0xd4af37 };
const SILVER_BAND: ResistorColorBand = { name: 'Silver', hex: 0xcbd5e1 };

/**
 * Computes exact IEC 60062 resistor color bands from an ohm value.
 * Supports both 4-band (±5% Gold) and 5-band (±1% Brown) color codes.
 */
export function computeResistorBands(
  ohms: number,
  bandCount: 4 | 5 = 4
): ResistorColorBand[] {
  const safeOhms = Math.max(0.1, ohms);
  const sigDigits = bandCount === 5 ? 3 : 2;
  const minMantissa = bandCount === 5 ? 100 : 10;
  const maxMantissa = bandCount === 5 ? 999 : 99;

  let mantissa = safeOhms;
  let exp = 0;

  while (mantissa >= maxMantissa + 0.5) {
    mantissa /= 10;
    exp++;
  }
  while (mantissa < minMantissa) {
    mantissa *= 10;
    exp--;
  }

  const rounded = Math.round(mantissa);
  const digitsStr = String(rounded).padStart(sigDigits, '0').slice(0, sigDigits);
  const bands: ResistorColorBand[] = [];
  for (let i = 0; i < sigDigits; i++) {
    const d = Number(digitsStr[i]) || 0;
    bands.push(DIGIT_COLORS[d]);
  }

  // Multiplier band
  if (exp === -1) bands.push(GOLD_BAND);
  else if (exp === -2) bands.push(SILVER_BAND);
  else bands.push(DIGIT_COLORS[Math.max(0, Math.min(9, exp))]);

  // Tolerance band: Gold (±5%) for 4-band carbon film, Brown (±1%) for 5-band metal film
  bands.push(bandCount === 5 ? DIGIT_COLORS[1] : GOLD_BAND);
  return bands;
}

/**
 * Parametric axial resistor builder with LatheGeometry dog-bone ceramic body,
 * computed IEC 60062 4-band or 5-band color rings, and bent tinned axial leads.
 */
export function buildAxialResistor(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `resistor-${component.id}`;

  const ohms = component.visualParams?.resistanceOhms ?? 330;
  const bandCount = options.resistorBands ?? component.visualParams?.bandCount ?? 4;
  const bands = computeResistorBands(ohms, bandCount);
  const span = (component.footprint.widthPitch || 4) * PITCH;
  const bodyY = 0.85;

  // Dog-bone ceramic resistor body via LatheGeometry (rotated along X axis)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -1.12),
    new THREE.Vector2(0.32, -1.08),
    new THREE.Vector2(0.42, -0.92),
    new THREE.Vector2(0.41, -0.68),
    new THREE.Vector2(0.35, -0.45),
    new THREE.Vector2(0.35, 0.45),
    new THREE.Vector2(0.41, 0.68),
    new THREE.Vector2(0.42, 0.92),
    new THREE.Vector2(0.32, 1.08),
    new THREE.Vector2(0.01, 1.12),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 24);
  bodyGeo.rotateZ(-Math.PI / 2);

  // Metal-film resistors (5-band) use classic turquoise-blue coat; 4-band carbon film uses warm tan
  const bodyColor = bandCount === 5 ? 0x3b82b6 : 0xdcb47e;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.48,
    metalness: 0.05,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.position.set(0, bodyY, 0);
  bodyMesh.castShadow = true;
  group.add(bodyMesh);

  // Precision color bands wrapped cleanly around body waist
  const bandXPositions =
    bandCount === 5 ? [-0.74, -0.34, 0.0, 0.34, 0.78] : [-0.68, -0.26, 0.16, 0.74];

  bands.forEach((b, idx) => {
    const x = bandXPositions[idx];
    const r = Math.abs(x) > 0.62 ? 0.418 : 0.358;
    const bandGeo = new THREE.CylinderGeometry(r, r, 0.16, 24, 1, true);
    bandGeo.rotateZ(-Math.PI / 2);
    const bandMat = new THREE.MeshStandardMaterial({
      color: b.hex,
      roughness: b.name === 'Gold' || b.name === 'Silver' ? 0.28 : 0.52,
      metalness: b.name === 'Gold' || b.name === 'Silver' ? 0.85 : 0.08,
    });
    const bandMesh = new THREE.Mesh(bandGeo, bandMat);
    bandMesh.position.set(x, bodyY, 0);
    group.add(bandMesh);
  });

  // Bent tinned copper axial leads entering breadboard holes at ±span/2
  const halfSpan = span / 2;
  const pins: PinAttachmentPoint[] = [];

  for (let side = 0; side < 2; side++) {
    const sign = side === 0 ? -1 : 1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 1.08, bodyY, 0),
      new THREE.Vector3(sign * (halfSpan - 0.12), bodyY, 0),
      new THREE.Vector3(sign * halfSpan, bodyY - 0.15, 0),
      new THREE.Vector3(sign * halfSpan, -0.25, 0),
    ]);
    const leadGeo = new THREE.TubeGeometry(curve, 16, 0.075, 10, false);
    const leadMat = new THREE.MeshStandardMaterial({
      color: 0xd4dbe4,
      roughness: 0.22,
      metalness: 0.92,
    });
    const leadMesh = new THREE.Mesh(leadGeo, leadMat);
    leadMesh.castShadow = true;
    group.add(leadMesh);

    pins.push({
      number: side + 1,
      name: component.pins[side]?.name ?? `L${side + 1}`,
      localPosition: new THREE.Vector3(sign * halfSpan, 0, 0),
      mesh: leadMesh,
    });
  }

  return attachStandardHelpers(component, group, pins);
}
