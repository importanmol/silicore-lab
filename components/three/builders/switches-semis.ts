import * as THREE from 'three';
import type { ComponentEntry } from '@/lib/components/schema';
import {
  attachStandardHelpers,
  type BuilderOptions,
  type BuiltComponent3D,
  PITCH,
  type PinAttachmentPoint,
} from './types';

function createFlatLabelTexture(
  bg: string,
  fg: string,
  text: string,
  maxAniso: number
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = fg;
  ctx.font = 'bold 42px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildToggleSwitch(component: ComponentEntry): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `toggle-${component.id}`;

  // Blue bakelite switch housing
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.2, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55, metalness: 0.1 })
  );
  housing.position.set(0, 1.1, 0);
  housing.castShadow = true;
  group.add(housing);

  // Chrome threaded bushing & hex nut
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.94 });
  const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.85, 20), chrome);
  bushing.position.set(0, 2.05, 0);
  group.add(bushing);

  const hexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.24, 6), chrome);
  hexNut.position.set(0, 1.85, 0);
  group.add(hexNut);

  // Angled chrome bat handle
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 1.65, 16), chrome);
  lever.position.set(0, 3.05, -0.32);
  lever.rotation.x = -0.38;
  lever.castShadow = true;
  group.add(lever);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), chrome);
  tip.position.set(0, 3.82, -0.62);
  group.add(tip);

  // 3 solder lug pins along X
  const pins: PinAttachmentPoint[] = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * PITCH;
    const lugMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.24, metalness: 0.9 });
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.9, 0.12), lugMat);
    lug.position.set(x, 0.25, 0);
    group.add(lug);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? `P${i + 1}`,
      localPosition: new THREE.Vector3(x, 0, 0),
      mesh: lug,
    });
  }

  return attachStandardHelpers(component, group, pins);
}

export function buildDipSwitchBank(component: ComponentEntry): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `dip-sw-${component.id}`;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 1.0, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.48, metalness: 0.08 })
  );
  body.position.set(0, 0.95, 0);
  body.castShadow = true;
  group.add(body);

  const actuatorMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  for (let i = 0; i < 8; i++) {
    const x = -3.5 + i * PITCH;
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.12, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.85 })
    );
    slot.position.set(x, 1.44, 0);
    group.add(slot);

    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.52), actuatorMat);
    rocker.position.set(x, 1.62, i % 2 === 0 ? -0.26 : 0.26);
    group.add(rocker);
  }

  const pins: PinAttachmentPoint[] = [];
  const legGeo = new THREE.BoxGeometry(0.15, 0.85, 0.09);
  for (let i = 0; i < 16; i++) {
    const isBottom = i < 8;
    const idxX = isBottom ? i : 15 - i;
    const x = -3.5 + idxX * PITCH;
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

export function buildPushButton(component: ComponentEntry): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `push-${component.id}`;

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.95, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.65 })
  );
  base.position.set(0, 0.82, 0);
  base.castShadow = true;
  group.add(base);

  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.14, 2.15),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.88 })
  );
  bezel.position.set(0, 1.32, 0);
  group.add(bezel);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.72, 0.65, 24),
    new THREE.MeshStandardMaterial({
      color: component.modelKey === 'pulser' ? 0xdc2626 : 0xf97316,
      roughness: 0.35,
    })
  );
  cap.position.set(0, 1.66, 0);
  cap.castShadow = true;
  group.add(cap);

  const coords: [number, number][] = [
    [-PITCH, PITCH],
    [PITCH, PITCH],
    [PITCH, -PITCH],
    [-PITCH, -PITCH],
  ];
  const pins: PinAttachmentPoint[] = coords.map(([x, z], i) => {
    const legMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.22, metalness: 0.92 });
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.12), legMat);
    leg.position.set(x, 0.24, z);
    group.add(leg);
    return {
      number: i + 1,
      name: component.pins[i]?.name ?? `P${i + 1}`,
      localPosition: new THREE.Vector3(x, 0, z),
      mesh: leg,
    };
  });

  return attachStandardHelpers(component, group, pins);
}

export function buildTransistorTO92(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `to92-${component.id}`;

  // D-shaped TO-92 epoxy body using ExtrudeGeometry
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.78, 0, Math.PI, false);
  shape.lineTo(-0.78, -0.35);
  shape.lineTo(0.78, -0.35);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.55,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 2,
  });
  bodyGeo.rotateX(Math.PI / 2);

  const epoxyMat = new THREE.MeshStandardMaterial({
    color: 0x181b21,
    roughness: 0.65,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(bodyGeo, epoxyMat);
  body.position.set(0, 2.38, 0);
  body.castShadow = true;
  group.add(body);

  // Laser-printed front flat face label
  const labelTex = createFlatLabelTexture(
    '#181b21',
    '#d8dee9',
    component.visualParams?.labelCode ?? component.partNumber,
    options.maxAnisotropy ?? 8
  );
  if (labelTex) {
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 0.75),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.6 })
    );
    face.position.set(0, 1.62, 0.415);
    group.add(face);
  }

  // Three splayed TO-92 leads into adjacent columns (-1, 0, +1)
  const pins: PinAttachmentPoint[] = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * PITCH;
    const topX = (i - 1) * 0.42;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(topX, 0.84, 0),
      new THREE.Vector3(x, 0.42, 0),
      new THREE.Vector3(x, -0.25, 0),
    ]);
    const legMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.22, metalness: 0.92 });
    const leg = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.068, 8, false), legMat);
    leg.castShadow = true;
    group.add(leg);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? `P${i + 1}`,
      localPosition: new THREE.Vector3(x, 0, 0),
      mesh: leg,
    });
  }

  return attachStandardHelpers(component, group, pins);
}

export function buildPotentiometer(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `pot-${component.id}`;

  const isRotary = component.modelKey === 'rotary-switch';

  // Blue trimmer housing
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.5, 2.2),
    new THREE.MeshStandardMaterial({
      color: isRotary ? 0x334155 : 0x1d4ed8,
      roughness: 0.46,
      metalness: 0.08,
    })
  );
  body.position.set(0, 1.2, 0);
  body.castShadow = true;
  group.add(body);

  // Knurled white/silver rotary dial shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.74, 1.35, 24),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.2 })
  );
  shaft.position.set(0, 2.55, 0);
  shaft.castShadow = true;
  group.add(shaft);

  // Pointer indicator bar on dial
  const indicator = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.12, 0.62),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
  );
  indicator.position.set(0, 3.24, -0.2);
  group.add(indicator);

  const labelTex = createFlatLabelTexture(
    isRotary ? '#334155' : '#1d4ed8',
    '#f8fafc',
    component.visualParams?.labelCode ?? '10K',
    options.maxAnisotropy ?? 8
  );
  if (labelTex) {
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.8),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.5 })
    );
    face.position.set(0, 1.2, 1.12);
    group.add(face);
  }

  const count = component.footprint.pinCount || 3;
  const pins: PinAttachmentPoint[] = [];
  const half = ((count - 1) * PITCH) / 2;
  for (let i = 0; i < count; i++) {
    const x = -half + i * PITCH;
    const legMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.22, metalness: 0.92 });
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 0.1), legMat);
    leg.position.set(x, 0.24, 0);
    group.add(leg);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? `P${i + 1}`,
      localPosition: new THREE.Vector3(x, 0, 0),
      mesh: leg,
    });
  }

  return attachStandardHelpers(component, group, pins);
}

export function buildAxialDiode(component: ComponentEntry): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `diode-${component.id}`;

  const polarity = component.visualParams?.polarity ?? 'rectifier';
  const span = (component.footprint.widthPitch || 4) * PITCH;
  const halfSpan = span / 2;
  const bodyY = 0.82;

  const isGlass = polarity === 'signal' || polarity === 'zener';
  const bodyMat = isGlass
    ? new THREE.MeshPhysicalMaterial({
        color: polarity === 'zener' ? 0xdc2626 : 0xf59e0b,
        roughness: 0.14,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
      })
    : new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.65, metalness: 0.08 });

  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.65, 22), bodyMat);
  cyl.rotation.z = Math.PI / 2;
  cyl.position.set(0, bodyY, 0);
  cyl.castShadow = true;
  group.add(cyl);

  // Cathode polarity band on +X end
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.372, 0.372, 0.28, 22),
    new THREE.MeshStandardMaterial({
      color: isGlass ? 0x111827 : 0xe2e8f0,
      roughness: isGlass ? 0.5 : 0.24,
      metalness: isGlass ? 0.1 : 0.85,
    })
  );
  band.rotation.z = Math.PI / 2;
  band.position.set(0.52, bodyY, 0);
  group.add(band);

  const pins: PinAttachmentPoint[] = [];
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.8, bodyY, 0),
      new THREE.Vector3(sign * (halfSpan - 0.12), bodyY, 0),
      new THREE.Vector3(sign * halfSpan, bodyY - 0.15, 0),
      new THREE.Vector3(sign * halfSpan, -0.25, 0),
    ]);
    const leadMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.22, metalness: 0.92 });
    const lead = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.072, 8, false), leadMat);
    lead.castShadow = true;
    group.add(lead);

    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? (i === 0 ? 'A' : 'K'),
      localPosition: new THREE.Vector3(sign * halfSpan, 0, 0),
      mesh: lead,
    });
  }

  return attachStandardHelpers(component, group, pins);
}

export function buildInductor(component: ComponentEntry): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `inductor-${component.id}`;

  const span = (component.footprint.widthPitch || 3) * PITCH;
  const halfSpan = span / 2;

  // Ferrite drum core + copper wire windings
  const ferriteMat = new THREE.MeshStandardMaterial({ color: 0x262a33, roughness: 0.72, metalness: 0.25 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 1.55, 22), ferriteMat);
  core.position.set(0, 1.32, 0);
  core.castShadow = true;
  group.add(core);

  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.22, 22), ferriteMat);
  capTop.position.set(0, 2.02, 0);
  group.add(capTop);

  const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.22, 22), ferriteMat);
  capBot.position.set(0, 0.62, 0);
  group.add(capBot);

  const copperMat = new THREE.MeshStandardMaterial({ color: 0xc26d35, roughness: 0.26, metalness: 0.88 });
  for (let i = 0; i < 6; i++) {
    const turn = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.085, 10, 24), copperMat);
    turn.rotation.x = Math.PI / 2;
    turn.position.set(0, 0.82 + i * 0.2, 0);
    group.add(turn);
  }

  const pins: PinAttachmentPoint[] = [];
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1;
    const x = sign * halfSpan;
    const legMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.22, metalness: 0.92 });
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.9, 10), legMat);
    leg.position.set(x, 0.24, 0);
    group.add(leg);
    pins.push({
      number: i + 1,
      name: component.pins[i]?.name ?? `L${i + 1}`,
      localPosition: new THREE.Vector3(x, 0, 0),
      mesh: leg,
    });
  }

  return attachStandardHelpers(component, group, pins);
}

export function buildSourceOrTool(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  const group = new THREE.Group();
  group.name = `misc-${component.id}`;

  if (component.modelKey === 'jumper-wire') {
    const hex = new THREE.Color(component.visualParams?.wireColor ?? '#eab308');
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2, 0, 0),
      new THREE.Vector3(-2, 0.9, 0),
      new THREE.Vector3(-0.9, 2.2, 0),
      new THREE.Vector3(0.9, 2.2, 0),
      new THREE.Vector3(2, 0.9, 0),
      new THREE.Vector3(2, 0, 0),
    ]);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 28, 0.14, 12, false),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42, metalness: 0.05 })
    );
    wire.castShadow = true;
    group.add(wire);

    const pins: PinAttachmentPoint[] = [-2, 2].map((x, idx) => {
      const boot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.65, 12),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 })
      );
      boot.position.set(x, 0.35, 0);
      group.add(boot);

      const pinMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.94 });
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.5, 10), pinMat);
      pin.position.set(x, -0.1, 0);
      group.add(pin);

      return {
        number: idx + 1,
        name: component.pins[idx]?.name ?? `END-${idx + 1}`,
        localPosition: new THREE.Vector3(x, 0, 0),
        mesh: pin,
      };
    });
    return attachStandardHelpers(component, group, pins);
  }

  if (component.modelKey === 'probe-tool') {
    const bodyHex = new THREE.Color(component.visualParams?.bodyColor ?? '#ef4444');
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.42, 3.2, 20),
      new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.4, metalness: 0.08 })
    );
    handle.position.set(0, 2.5, 0);
    handle.castShadow = true;
    group.add(handle);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.22, 20),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
    );
    collar.position.set(0, 1.35, 0);
    group.add(collar);

    const tipMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.95 });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.25, 14), tipMat);
    tip.rotation.x = Math.PI;
    tip.position.set(0, 0.55, 0);
    group.add(tip);

    const pins: PinAttachmentPoint[] = component.pins.map((p, idx) => ({
      number: p.number,
      name: p.name,
      localPosition: new THREE.Vector3(idx * 0.8, 0, 0),
      mesh: idx === 0 ? tip : undefined,
    }));
    return attachStandardHelpers(component, group, pins);
  }

  // Source / Clock terminal module block
  const bg = component.visualParams?.bodyColor ?? '#0284c7';
  const labelTex = createFlatLabelTexture(
    bg,
    '#ffffff',
    component.visualParams?.labelCode ?? component.partNumber,
    options.maxAnisotropy ?? 8
  );
  const sideMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(bg), roughness: 0.45, metalness: 0.1 });
  const topMat = new THREE.MeshStandardMaterial({
    map: labelTex ?? undefined,
    color: labelTex ? 0xffffff : new THREE.Color(bg),
    roughness: 0.42,
  });

  const block = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 1.15, 2.0),
    [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
  );
  block.position.set(0, 1.05, 0);
  block.castShadow = true;
  group.add(block);

  const count = Math.max(1, component.pins.length);
  const half = ((count - 1) * PITCH) / 2;
  const pins: PinAttachmentPoint[] = component.pins.map((p, i) => {
    const x = -half + i * PITCH;
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.94 });
    const pinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.85, 12), pinMat);
    pinMesh.position.set(x, 0.25, 0);
    group.add(pinMesh);
    return {
      number: p.number,
      name: p.name,
      localPosition: new THREE.Vector3(x, 0, 0),
      mesh: pinMesh,
    };
  });

  return attachStandardHelpers(component, group, pins);
}
