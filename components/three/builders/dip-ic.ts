import * as THREE from 'three';
import type { ComponentEntry } from '@/lib/components/schema';
import {
  attachStandardHelpers,
  type BuilderOptions,
  type BuiltComponent3D,
  PITCH,
  type PinAttachmentPoint,
} from './types';

function createDipLaserTexture(
  partNumber: string,
  shortName: string,
  family: string,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Molded matte black epoxy surface with subtle micro-grain
  ctx.fillStyle = '#1b1e24';
  ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = 'rgba(255,255,255,0.015)';
  for (let i = 0; i < 650; i++) {
    ctx.fillRect((i * 73) % 512, (i * 41) % 192, 2, 2);
  }

  // Semicircular orientation notch on left edge
  ctx.fillStyle = '#0d0f13';
  ctx.beginPath();
  ctx.arc(0, 96, 30, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Molded Pin-1 recessed dimple (bottom-left)
  ctx.fillStyle = '#0e1015';
  ctx.beginPath();
  ctx.arc(54, 150, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Laser-etched manufacturer & part number
  const prefix = family === 'TTL' && /^74/.test(partNumber) ? `SN${partNumber.replace(/^74/, '74LS')}N` : partNumber;
  ctx.fillStyle = '#d4dbe4';
  ctx.font = 'bold 46px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(prefix, 272, 74);

  ctx.fillStyle = '#9aa5b4';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText(shortName.toUpperCase().slice(0, 20), 272, 126);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('SILICORE MALAYSIA 2642', 490, 166);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Parametric DIP-8 / DIP-14 / DIP-16 / DIP-18 / DIP-24 builder.
 * Pin 1 is at bottom-left (+Z, -X); pins run counter-clockwise 1..N.
 * Bottom-center pivot sits at Y = 0 (breadboard top surface).
 */
export function buildDipIC(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `ic-${component.partNumber}`;

  const pinCount = Math.max(8, component.footprint.pinCount || 14);
  const perSide = pinCount / 2;
  const isWide = pinCount >= 24;
  const rowSpanZ = isWide ? 6 * PITCH : 2 * PITCH; // 0.6" wide DIP-24 or 0.3" standard DIP straddling e/f
  const bodyLength = (perSide - 1) * PITCH + 0.85;
  const bodyWidth = isWide ? 4.8 : 2.35;
  const bodyHeight = 0.92;
  const bodyBaseY = 0.56;

  // 1. Main molded matte epoxy package with chamfered bevel top
  const epoxyMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f26,
    roughness: 0.72,
    metalness: 0.08,
  });
  const topTex = createDipLaserTexture(
    component.partNumber,
    component.shortName,
    component.electrical.family,
    options.maxAnisotropy ?? 8
  );
  const topMat = new THREE.MeshStandardMaterial({
    map: topTex ?? undefined,
    color: topTex ? 0xffffff : 0x20242c,
    roughness: 0.65,
    metalness: 0.08,
  });

  const lowerBody = new THREE.Mesh(
    new THREE.BoxGeometry(bodyLength, bodyHeight * 0.55, bodyWidth),
    epoxyMat
  );
  lowerBody.position.set(0, bodyBaseY + bodyHeight * 0.275, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  group.add(lowerBody);

  const upperBody = new THREE.Mesh(
    new THREE.BoxGeometry(bodyLength - 0.14, bodyHeight * 0.45, bodyWidth - 0.16),
    [epoxyMat, epoxyMat, topMat, epoxyMat, epoxyMat, epoxyMat]
  );
  upperBody.position.set(0, bodyBaseY + bodyHeight * 0.775, 0);
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  group.add(upperBody);

  // 2. Molded left notch lip & recessed Pin-1 dimple ring
  const notchMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, bodyHeight * 0.48, 16, 1, false, -Math.PI / 2, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x0d0f13, roughness: 0.9, metalness: 0.04 })
  );
  notchMesh.position.set(-bodyLength / 2 + 0.08, bodyBaseY + bodyHeight * 0.78, 0);
  group.add(notchMesh);

  const dimpleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.16, 16),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide })
  );
  dimpleRing.rotation.x = -Math.PI / 2;
  dimpleRing.position.set(-bodyLength / 2 + 0.55, bodyBaseY + bodyHeight + 0.012, bodyWidth / 2 - 0.42);
  group.add(dimpleRing);

  // 3. Individual metallic bent tin-plated DIP legs with pin attachment points
  const pins: PinAttachmentPoint[] = [];
  const halfSpanX = ((perSide - 1) * PITCH) / 2;
  const shoulderGeo = new THREE.BoxGeometry(0.24, 0.16, 0.34);
  const legGeo = new THREE.BoxGeometry(0.16, 0.96, 0.09);

  for (let i = 0; i < pinCount; i++) {
    const pinNum = i + 1;
    const isBottomRow = i < perSide;
    const idxAlongX = isBottomRow ? i : pinCount - 1 - i;
    const x = -halfSpanX + idxAlongX * PITCH;
    const zSign = isBottomRow ? 1 : -1;
    const pinZ = zSign * (rowSpanZ / 2);

    // Individual material per leg so single-pin highlight works cleanly without affecting siblings
    const legMat = new THREE.MeshStandardMaterial({
      color: 0xd0d7e2,
      roughness: 0.24,
      metalness: 0.9,
    });

    const legGroup = new THREE.Group();

    const shoulder = new THREE.Mesh(shoulderGeo, legMat);
    shoulder.position.set(x, bodyBaseY + 0.34, zSign * (bodyWidth / 2 + 0.04));
    legGroup.add(shoulder);

    const verticalLeg = new THREE.Mesh(legGeo, legMat);
    verticalLeg.position.set(x, 0.36, pinZ);
    verticalLeg.castShadow = true;
    verticalLeg.userData = { pinNumber: pinNum, componentId: component.id };
    legGroup.add(verticalLeg);

    group.add(legGroup);

    const pinMeta = component.pins[i];
    pins.push({
      number: pinNum,
      name: pinMeta?.name ?? `P${pinNum}`,
      localPosition: new THREE.Vector3(x, 0, pinZ),
      mesh: verticalLeg,
    });
  }

  return attachStandardHelpers(component, group, pins);
}
