'use client';

import React, { memo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CameraPreset,
  CircuitState,
  ICInstance,
  ICType,
  KitInputs,
  SimulationResult,
  ToolMode,
  WireArchOffset,
  WireColorName,
  WireInstance,
} from '@/lib/circuit-types';
import {
  ALL_KIT_NODES,
  BB_CX,
  BB_CZ,
  BB_TOP,
  BB_TRENCH_Z,
  BD,
  BW,
  COLS,
  KIT_NODE_MAP,
  PANEL_TERMINALS,
  PANEL_THICKNESS,
  PD,
  PW,
  WIRE_COLOR_HEX,
  colToWorldX,
  ledWorldX,
  nodeLabel,
  switchWorldX,
  worldXToCol,
} from '@/lib/kit-geometry';
import { getOccupiedICPinNodes, validateICPlacement } from '@/lib/circuit-engine';
import {
  createBreadboardTexture,
  createDeskEngravingTexture,
  createGlowTexture,
  createICTopTexture,
  createLabDeskTexture,
  createPanelTexture,
  drawSevenSegCanvas,
} from '@/lib/kit-textures';
import { labSound } from '@/lib/sound';
import type { BenchThemeId, GraphicsQualityMode } from '@/lib/lab-settings';
import type { ComponentEntry } from '@/lib/components/schema';
import { getComponentById } from '@/lib/components/registry';
import { COMPONENT_DND_MIME } from '@/components/library/TreeNode';
import { buildComponent3D, type BuiltComponent3D } from '@/components/three/builders';

export interface PlacedVisualExtra {
  id: string;
  componentId: string;
  board: 0 | 1;
  col: number;
  worldX: number;
  worldZ: number;
}

export interface TrainerStage3DProps {
  circuit: CircuitState;
  inputs: KitInputs;
  simulation: SimulationResult;
  tool: ToolMode;
  selectedIC: ICType;
  wireColor: WireColorName;
  cameraPreset: CameraPreset;
  cameraTrigger: number;
  highlightNodeId: string | null;
  benchTheme: BenchThemeId;
  lowQuality3D?: boolean;
  graphicsMode?: GraphicsQualityMode;
  armedComponent?: ComponentEntry | null;
  draggingComponent?: ComponentEntry | null;
  placedExtras?: PlacedVisualExtra[];
  highlightedPin?: { targetId: string; pinNumber: number } | null;
  onToggleSwitch: (index: number) => void;
  onSetPulser: (pulser: 'p1' | 'p2', pressed: boolean) => void;
  onPlaceIC: (type: ICType, board: 0 | 1, col: number) => void;
  onAddWire: (a: string, b: string, color: WireColorName) => void;
  onMoveWireEndpoint: (wireId: string, end: 'a' | 'b', newNodeId: string) => void;
  onUpdateWireArch: (wireId: string, archOffset: WireArchOffset) => void;
  onEraseWire: (wireId: string) => void;
  onEraseIC: (icId: string) => void;
  onEraseExtra?: (extraId: string) => void;
  onHoverNodeChange: (nodeId: string | null) => void;
  onHoverPlacedComponent?: (
    target: { kind: 'ic'; ic: ICInstance } | { kind: 'extra'; extra: PlacedVisualExtra } | null,
    anchor: { x: number; y: number } | null
  ) => void;
  onPlaceComponentFromLibrary?: (
    component: ComponentEntry,
    placement: { board: 0 | 1; col: number; worldX: number; worldZ: number }
  ) => void;
  onToast: (msg: string) => void;
}

interface LEDVisual {
  mat: THREE.MeshStandardMaterial;
  glow: THREE.Sprite;
  onHex: number;
  offHex: number;
  state: boolean;
}

interface ICVisualEntry {
  group: THREE.Group;
  body: THREE.Mesh;
  ic: ICInstance;
  dropY: number;
  pinMeshes: Map<number, { leg: THREE.Mesh; sh: THREE.Mesh }>;
}

interface ExtraVisualEntry {
  built: BuiltComponent3D;
  extra: PlacedVisualExtra;
  hitMesh: THREE.Mesh;
  dropY: number;
}

interface WireVisual {
  group: THREE.Group;
  tube: THREE.Mesh;
  capA: THREE.Mesh;
  capB: THREE.Mesh;
  hitA: THREE.Mesh;
  hitB: THREE.Mesh;
  pinA: THREE.Mesh;
  pinB: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  wireId: string;
  growProgress: number; // 0..1 progressive live assembly plug-in animation
}

interface LoupeState {
  visible: boolean;
  clientX: number;
  clientY: number;
  snappedLabel: string | null;
}

const LOUPE_SIZE = 148;
const LOUPE_ZOOM = 2.65;

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vPlane = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vUp = new THREE.Vector3();

function buildWireCurve(
  pa: THREE.Vector3,
  pb: THREE.Vector3,
  arch?: WireArchOffset
): THREE.CatmullRomCurve3 {
  const dist = pa.distanceTo(pb);
  const baseH = Math.min(2.0 + dist * 0.11, 7.2);
  const ox = arch?.x ?? 0;
  const oy = arch?.y ?? 0;
  const oz = arch?.z ?? 0;

  const a0 = new THREE.Vector3(pa.x, pa.y + 0.04, pa.z);
  const a1 = new THREE.Vector3(pa.x, pa.y + 1.05, pa.z);
  const b1 = new THREE.Vector3(pb.x, pb.y + 1.05, pb.z);
  const b0 = new THREE.Vector3(pb.x, pb.y + 0.04, pb.z);

  const mid = pa.clone().lerp(pb, 0.5);
  const peakY = Math.max(pa.y, pb.y) + Math.max(1.4, baseH + oy);

  const q1 = pa.clone().lerp(pb, 0.26);
  q1.x += ox * 0.55;
  q1.z += oz * 0.55;
  q1.y = Math.max(pa.y + 1.3, peakY * 0.88);

  const apex = new THREE.Vector3(mid.x + ox, peakY, mid.z + oz);

  const q2 = pa.clone().lerp(pb, 0.74);
  q2.x += ox * 0.55;
  q2.z += oz * 0.55;
  q2.y = Math.max(pb.y + 1.3, peakY * 0.88);

  return new THREE.CatmullRomCurve3([a0, a1, q1, apex, q2, b1, b0], false, 'centripetal');
}

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

const TrainerStage3D = memo(function TrainerStage3D(props: TrainerStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const loupeWrapRef = useRef<HTMLDivElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeLabelRef = useRef<HTMLDivElement | null>(null);
  const dropHintRef = useRef<HTMLDivElement | null>(null);
  const perfHudRef = useRef<HTMLDivElement | null>(null);
  const [perfOpen, setPerfOpen] = useState<boolean>(false);
  const perfOpenRef = useRef<boolean>(false);
  const propsRef = useRef(props);

  useEffect(() => {
    perfOpenRef.current = perfOpen;
  }, [perfOpen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('perf') === '1') {
      setPerfOpen(true);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPerfOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const syncBridgeRef = useRef<{
    syncCircuit: (animateNew: boolean) => void;
    syncExtras: (animateNew: boolean) => void;
    syncOutputs: () => void;
    syncHighlightedPin: (hp: { targetId: string; pinNumber: number } | null) => void;
    applyCameraPreset: (preset: CameraPreset) => void;
    updateHighlight: (nodeId: string | null) => void;
    cancelTransient: () => void;
    applyBenchTheme: (theme: BenchThemeId) => void;
    wake: () => void;
  } | null>(null);

  useEffect(() => {
    propsRef.current = props;
  });

  useEffect(() => {
    syncBridgeRef.current?.syncCircuit(true);
    syncBridgeRef.current?.wake();
  }, [props.circuit]);

  useEffect(() => {
    syncBridgeRef.current?.syncExtras(true);
    syncBridgeRef.current?.wake();
  }, [props.placedExtras]);

  useEffect(() => {
    syncBridgeRef.current?.syncOutputs();
    syncBridgeRef.current?.wake();
  }, [props.inputs, props.simulation]);

  useEffect(() => {
    syncBridgeRef.current?.syncHighlightedPin(props.highlightedPin ?? null);
    syncBridgeRef.current?.wake();
  }, [props.highlightedPin]);

  useEffect(() => {
    syncBridgeRef.current?.applyCameraPreset(props.cameraPreset);
    syncBridgeRef.current?.wake();
  }, [props.cameraPreset, props.cameraTrigger]);

  useEffect(() => {
    syncBridgeRef.current?.updateHighlight(props.highlightNodeId);
    syncBridgeRef.current?.wake();
  }, [props.highlightNodeId]);

  useEffect(() => {
    syncBridgeRef.current?.cancelTransient();
    syncBridgeRef.current?.wake();
  }, [props.tool, props.selectedIC, props.wireColor, props.armedComponent]);

  useEffect(() => {
    syncBridgeRef.current?.applyBenchTheme(props.benchTheme);
    syncBridgeRef.current?.wake();
  }, [props.benchTheme]);

  useEffect(() => {
    syncBridgeRef.current?.wake();
  }, [props.graphicsMode, props.lowQuality3D]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isPhone = window.innerWidth < 768 || navigator.maxTouchPoints > 0;
    const maxDpr = isPhone ? 1.5 : 2;
    const initMode = propsRef.current.graphicsMode ?? (propsRef.current.lowQuality3D ? 'low' : 'auto');
    const lowQ = isSoftwareGl || initMode === 'low' || Boolean(propsRef.current.lowQuality3D);

    const renderer = new THREE.WebGLRenderer({
      antialias: !lowQ,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(lowQ ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.shadowMap.enabled = !lowQ;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161a20);
    scene.fog = new THREE.FogExp2(0x161a20, 0.0022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, 1, 1, 800);

    // 3-Point studio lighting (warm key + cool hemisphere + crisp rim)
    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x3b312a, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.35);
    keyLight.position.set(-40, 88, 56);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -76;
      keyLight.shadow.camera.right = 76;
      keyLight.shadow.camera.top = 76;
      keyLight.shadow.camera.bottom = -76;
      keyLight.shadow.camera.near = 15;
      keyLight.shadow.camera.far = 250;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.45);
    rimLight.position.set(55, 42, -62);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Dynamic engineering lab desk underneath (supports Oak, Graph Mat, ESD Blue, Carbon, Blueprint)
    let activeDeskTheme: BenchThemeId = propsRef.current.benchTheme || 'oak';
    let deskTex = createLabDeskTexture(maxAniso, activeDeskTheme);
    const deskMat = new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: activeDeskTheme === 'oak' ? 0.78 : 0.86,
      metalness: activeDeskTheme === 'carbon' ? 0.16 : 0.05,
    });
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(460, 460), deskMat);
    desk.rotation.x = -Math.PI / 2;
    desk.position.y = -PANEL_THICKNESS - 0.04;
    desk.receiveShadow = true;
    scene.add(desk);

    // Laser-etched / silkscreened desk signature: "made by importanmol"
    let deskEngraveTex = createDeskEngravingTexture(maxAniso, activeDeskTheme);
    const deskEngraveMat = new THREE.MeshStandardMaterial({
      map: deskEngraveTex,
      transparent: true,
      roughness: 0.85,
      metalness: 0.02,
      depthWrite: false,
    });
    const deskEngraveGeo = new THREE.PlaneGeometry(46, 8.6);
    const deskEngraveTop = new THREE.Mesh(deskEngraveGeo, deskEngraveMat);
    deskEngraveTop.rotation.x = -Math.PI / 2;
    deskEngraveTop.position.set(0, -PANEL_THICKNESS - 0.015, -PD / 2 - 7.8);
    deskEngraveTop.receiveShadow = true;
    scene.add(deskEngraveTop);

    const deskEngraveFront = new THREE.Mesh(deskEngraveGeo, deskEngraveMat);
    deskEngraveFront.rotation.x = -Math.PI / 2;
    deskEngraveFront.position.set(0, -PANEL_THICKNESS - 0.015, PD / 2 + 6.8);
    deskEngraveFront.receiveShadow = true;
    scene.add(deskEngraveFront);

    // Grounding contact shadow directly below kit
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(PW + 5, PD + 5),
      new THREE.MeshBasicMaterial({
        color: 0x050608,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -PANEL_THICKNESS - 0.01;
    scene.add(contactPlane);

    // Main Vinytics DL-ADTKP black PCB enclosure + anodized aluminum frame
    const panelTex = createPanelTexture(maxAniso);
    const matChassis = new THREE.MeshStandardMaterial({
      color: 0x111418,
      roughness: 0.52,
      metalness: 0.35,
    });
    const matPanelTop = new THREE.MeshStandardMaterial({
      map: panelTex,
      roughness: 0.62,
      metalness: 0.08,
    });
    const panelMesh = new THREE.Mesh(
      new THREE.BoxGeometry(PW, PANEL_THICKNESS, PD),
      [matChassis, matChassis, matPanelTop, matChassis, matChassis, matChassis]
    );
    panelMesh.position.y = -PANEL_THICKNESS / 2;
    panelMesh.receiveShadow = true;
    panelMesh.castShadow = true;
    scene.add(panelMesh);

    const matFrame = new THREE.MeshStandardMaterial({
      color: 0x8f98a6,
      metalness: 0.82,
      roughness: 0.28,
    });
    const frameThick = 0.85;
    const frameH = PANEL_THICKNESS + 0.45;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(PW + frameThick * 2, frameH, frameThick), matFrame);
    topBar.position.set(0, -PANEL_THICKNESS / 2 + 0.1, -PD / 2 - frameThick / 2);
    const botBar = topBar.clone();
    botBar.position.z = PD / 2 + frameThick / 2;
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, frameH, PD), matFrame);
    leftBar.position.set(-PW / 2 - frameThick / 2, -PANEL_THICKNESS / 2 + 0.1, 0);
    const rightBar = leftBar.clone();
    rightBar.position.x = PW / 2 + frameThick / 2;
    scene.add(topBar, botBar, leftBar, rightBar);

    // Dual 60-Column Breadboard
    const bbTex = createBreadboardTexture(maxAniso);
    const matBBSide = new THREE.MeshStandardMaterial({ color: 0xd5d0c2, roughness: 0.62 });
    const matBBTop = new THREE.MeshStandardMaterial({ map: bbTex, roughness: 0.52 });
    const bbMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BW, BB_TOP, BD),
      [matBBSide, matBBSide, matBBTop, matBBSide, matBBSide, matBBSide]
    );
    bbMesh.position.set(BB_CX, BB_TOP / 2, BB_CZ);
    bbMesh.receiveShadow = true;
    bbMesh.castShadow = true;
    scene.add(bbMesh);

    const matChrome = new THREE.MeshStandardMaterial({
      color: 0xd4d9e2,
      metalness: 0.92,
      roughness: 0.18,
    });
    const matDarkMetal = new THREE.MeshStandardMaterial({
      color: 0x2a2e35,
      metalness: 0.65,
      roughness: 0.38,
    });
    const matRedBoot = new THREE.MeshStandardMaterial({
      color: 0xd92626,
      roughness: 0.36,
      metalness: 0.06,
    });
    const matPhenolic = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.55 });
    const matEpoxy = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.52 });

    // Live 4-Digit 7-Segment Display Module
    const segCanvas = document.createElement('canvas');
    segCanvas.width = 512;
    segCanvas.height = 160;
    const segCtx = segCanvas.getContext('2d')!;
    drawSevenSegCanvas(segCtx, 512, 160, [null, null, null, null]);
    const segTex = new THREE.CanvasTexture(segCanvas);
    segTex.colorSpace = THREE.SRGBColorSpace;
    const segHousing = new THREE.Group();
    segHousing.position.set(-29.5, 0, -33.7);
    const segBase = new THREE.Mesh(new THREE.BoxGeometry(24.2, 1.5, 6.2), matEpoxy);
    segBase.position.y = 0.75;
    segBase.castShadow = true;
    const segFace = new THREE.Mesh(
      new THREE.PlaneGeometry(22.6, 5.1),
      new THREE.MeshBasicMaterial({ map: segTex })
    );
    segFace.rotation.x = -Math.PI / 2;
    segFace.position.y = 1.53;
    for (const sx of [-11.3, 11.3]) {
      const scr = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16), matChrome);
      scr.position.set(sx, 1.62, 0);
      segHousing.add(scr);
    }
    segHousing.add(segBase, segFace);
    scene.add(segHousing);

    // Panel Terminal Sockets
    const ringHexMap: Record<string, number> = {
      vcc: 0xef4444,
      gnd: 0x26292e,
      sw: 0x60a5fa,
      led: 0xf97316,
      pulse: 0x60a5fa,
      clk: 0x94a3b8,
      seg: 0x94a3b8,
      probe: 0x34d399,
      var: 0xc084fc,
    };
    const sockBodyGeo = new THREE.CylinderGeometry(0.7, 0.8, 0.56, 18);
    const sockRingGeo = new THREE.TorusGeometry(0.58, 0.11, 8, 20);
    const sockHoleGeo = new THREE.CircleGeometry(0.32, 14);
    const sockHoleMat = new THREE.MeshBasicMaterial({ color: 0x040506 });

    for (const t of PANEL_TERMINALS) {
      const g = new THREE.Group();
      g.position.set(t.x, 0, t.z);
      const body = new THREE.Mesh(sockBodyGeo, matPhenolic);
      body.position.y = 0.28;
      body.castShadow = true;
      const ring = new THREE.Mesh(
        sockRingGeo,
        new THREE.MeshStandardMaterial({
          color: ringHexMap[t.kind] ?? 0x94a3b8,
          roughness: 0.35,
          metalness: 0.25,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.58;
      const hole = new THREE.Mesh(sockHoleGeo, sockHoleMat);
      hole.rotation.x = -Math.PI / 2;
      hole.position.y = 0.6;
      g.add(body, ring, hole);
      scene.add(g);
    }

    // Instanced Axial Resistors
    const resistorPositions: [number, number][] = [];
    for (let i = 0; i < 16; i++) {
      resistorPositions.push([ledWorldX(i), -31.8]);
      resistorPositions.push([switchWorldX(i) - 1.5, 25.4]);
    }
    for (let k = 0; k < 4; k++) {
      resistorPositions.push([-44.0 + k * 3.8, -22.6]);
      resistorPositions.push([-25.0 + k * 3.8, -22.6]);
    }
    resistorPositions.push([41.2, 0.8], [42.6, 0.8]);

    const resBodyGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.45, 10);
    resBodyGeo.rotateX(Math.PI / 2);
    const resBodyMat = new THREE.MeshStandardMaterial({
      color: 0x3b8f8c,
      roughness: 0.42,
      metalness: 0.1,
    });
    const resInst = new THREE.InstancedMesh(resBodyGeo, resBodyMat, resistorPositions.length);
    const dummy = new THREE.Object3D();
    resistorPositions.forEach(([rx, rz], idx) => {
      dummy.position.set(rx, 0.38, rz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      resInst.setMatrixAt(idx, dummy.matrix);
    });
    resInst.computeBoundingSphere();
    scene.add(resInst);

    // Onboard PCB Buffer ICs
    const pcbICCoords: [number, number, number][] = [
      [-45.0, -33.6, 5.2],
      [-14.2, -33.6, 5.2],
      [0.8, -32.2, 5.0],
      [15.2, -32.2, 5.0],
      [29.6, -32.2, 5.0],
      [44.0, -32.2, 5.0],
      [34.2, 0.5, 4.2],
      [38.5, 18.0, 4.4],
      [-45.5, 31.8, 4.6],
      [-39.2, 31.8, 4.6],
    ];
    for (const [ix, iz, iw] of pcbICCoords) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(iw, 0.65, 1.85), matEpoxy);
      m.position.set(ix, 0.33, iz);
      m.castShadow = true;
      scene.add(m);
    }

    // Variable ±15V Rotary Knobs
    for (const kx of [33.35, 44.85]) {
      const kg = new THREE.Group();
      kg.position.set(kx, 0, -15.6);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.2, 0.55, 24), matDarkMetal);
      collar.position.y = 0.28;
      const knob = new THREE.Mesh(
        new THREE.CylinderGeometry(1.55, 1.75, 2.1, 18),
        new THREE.MeshStandardMaterial({ color: 0xbfc6d0, roughness: 0.38, metalness: 0.22 })
      );
      knob.position.y = 1.45;
      knob.castShadow = true;
      const pointer = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.14, 1.15),
        new THREE.MeshBasicMaterial({ color: 0x16191e })
      );
      pointer.position.set(0, 2.55, -0.45);
      kg.add(collar, knob, pointer);
      scene.add(kg);
    }

    // LEDs
    const glowTex = createGlowTexture();
    const makeLED = (x: number, z: number, onHex: number, offHex: number, r: number): LEDVisual => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.28, r * 1.38, 0.34, 20), matDarkMetal);
      bezel.position.y = 0.17;
      const mat = new THREE.MeshStandardMaterial({
        color: offHex,
        roughness: 0.22,
        metalness: 0.04,
        emissive: 0x000000,
        transparent: true,
        opacity: 0.96,
      });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.72, 20), mat);
      cyl.position.y = 0.34 + r * 0.36;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        mat
      );
      dome.position.y = 0.34 + r * 0.72;
      dome.castShadow = true;
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: onHex,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        })
      );
      glow.scale.set(r * 6.2, r * 6.2, 1);
      glow.position.y = 0.34 + r * 0.9;
      glow.visible = false;
      g.add(bezel, cyl, dome, glow);
      scene.add(g);
      return { mat, glow, onHex, offHex, state: false };
    };

    const setLED = (led: LEDVisual, on: boolean) => {
      if (led.state === on) return;
      led.state = on;
      led.mat.color.setHex(on ? led.onHex : led.offHex);
      led.mat.emissive.setHex(on ? led.onHex : 0x000000);
      led.mat.emissiveIntensity = on ? 1.25 : 0;
      led.glow.visible = on;
    };

    const outLeds: LEDVisual[] = [];
    for (let i = 0; i < 16; i++) outLeds.push(makeLED(ledWorldX(i), -35.6, 0xff2e24, 0x4b0d0a, 0.88));
    const swLeds: LEDVisual[] = [];
    for (let i = 0; i < 16; i++) swLeds.push(makeLED(switchWorldX(i) + 0.5, 25.4, 0xfef08a, 0x3b3d42, 0.56));
    const pwrLed = makeLED(-7.0, -23.8, 0xff3b30, 0x4b0d0a, 0.65);
    setLED(pwrLed, true);
    const probeLowLed = makeLED(33.5, -5.0, 0x22c55e, 0x0d361d, 0.72);
    const probeHighLed = makeLED(40.5, -5.0, 0xff2e24, 0x4b0d0a, 0.72);

    // 16 Interactive Toggle Switches
    const interactiveMeshes: THREE.Object3D[] = [];
    const switchLevers: { pivot: THREE.Group; cur: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const sx = switchWorldX(i);
      const sz = 33.4;
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.96, 0.45, 6), matChrome);
      nut.position.set(sx, 0.22, sz);
      nut.castShadow = true;
      scene.add(nut);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.55, 16), matChrome);
      collar.position.set(sx, 0.55, sz);
      scene.add(collar);
      const pivot = new THREE.Group();
      pivot.position.set(sx, 0.75, sz);
      pivot.rotation.x = 0.58;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.3, 12), matChrome);
      stem.position.y = 0.65;
      stem.castShadow = true;
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.34, 1.65, 14), matRedBoot);
      boot.position.y = 2.05;
      boot.castShadow = true;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 10), matRedBoot);
      tip.position.y = 2.88;
      tip.castShadow = true;
      pivot.add(stem, boot, tip);
      scene.add(pivot);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.75, 4.6, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.set(sx, 2.2, sz);
      hit.userData = { swIndex: i };
      scene.add(hit);
      interactiveMeshes.push(hit);
      switchLevers.push({ pivot, cur: 0.58 });
    }

    // 2 Interactive Red Pulser Push-Buttons
    const pulserMeshes: Record<'p1' | 'p2', THREE.Mesh> = {} as Record<'p1' | 'p2', THREE.Mesh>;
    for (const [key, px] of [
      ['p1', 35.5],
      ['p2', 43.5],
    ] as const) {
      const pz = 11.4;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.65, 22), matDarkMetal);
      base.position.set(px, 0.32, pz);
      scene.add(base);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.4, 0.95, 22), matRedBoot);
      btn.position.set(px, 1.05, pz);
      btn.castShadow = true;
      scene.add(btn);
      pulserMeshes[key] = btn;

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.1, 2.6, 12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.set(px, 1.3, pz);
      hit.userData = { pulser: key };
      scene.add(hit);
      interactiveMeshes.push(hit);
    }

    // ---------------- Dynamic ICs & Jumper Wires (with Realistic Live Assembly Animations!) ----------------
    const icTexCache = new Map<ICType, THREE.CanvasTexture>();
    const getICTex = (type: ICType) => {
      let t = icTexCache.get(type);
      if (!t) {
        t = createICTopTexture(type, maxAniso);
        icTexCache.set(type, t);
      }
      return t;
    };

    const legGeo = new THREE.BoxGeometry(0.22, 0.68, 0.16);
    const shoulderGeo = new THREE.BoxGeometry(0.24, 0.12, 0.5);
    const pinHighlightMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 1.5,
      metalness: 0.4,
      roughness: 0.2,
    });

    const icObjects = new Map<string, ICVisualEntry>();
    const icBodies: THREE.Mesh[] = [];
    const extraObjects = new Map<string, ExtraVisualEntry>();
    const extraHitMeshes: THREE.Mesh[] = [];

    const addICVisual = (ic: ICInstance, animateDrop: boolean) => {
      const g = new THREE.Group();
      const cx = colToWorldX(ic.col) + 3.0;
      const cz = BB_TRENCH_Z[ic.board];
      const dropY = animateDrop ? 6.4 : 0;
      g.position.set(cx, BB_TOP + dropY, cz);

      const sideMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.56 });
      const topMat = new THREE.MeshStandardMaterial({ map: getICTex(ic.type), roughness: 0.45 });
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(7.0, 0.98, 2.25),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
      );
      body.position.y = 0.96;
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData = { icId: ic.id };
      g.add(body);

      const pinMeshes = new Map<number, { leg: THREE.Mesh; sh: THREE.Mesh }>();
      for (let k = 0; k < 7; k++) {
        for (const sign of [1, -1]) {
          const pinNum = sign === 1 ? k + 1 : 14 - k;
          const leg = new THREE.Mesh(legGeo, matChrome);
          leg.position.set(-3 + k, 0.34, sign * 1.0);
          const sh = new THREE.Mesh(shoulderGeo, matChrome);
          sh.position.set(-3 + k, 0.62, sign * 1.05);
          pinMeshes.set(pinNum, { leg, sh });
          g.add(leg, sh);
        }
      }

      scene.add(g);
      icObjects.set(ic.id, { group: g, body, ic, dropY, pinMeshes });
      icBodies.push(body);
    };

    const addExtraVisual = (extra: PlacedVisualExtra, animateDrop: boolean) => {
      const comp = getComponentById(extra.componentId);
      if (!comp) return;
      const built = buildComponent3D(comp);
      const dropY = animateDrop ? 5.2 : 0;
      built.group.position.set(extra.worldX, BB_TOP + dropY, extra.worldZ);

      // Generous invisible hit proxy so hover & erase work cleanly on thin resistors/LEDs
      const hitW = Math.max(2.2, comp.footprint.widthPitch + 0.6);
      const hitD = Math.max(2.0, comp.footprint.rows + 0.6);
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(hitW, 2.2, hitD),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitMesh.position.y = 1.1;
      hitMesh.userData = { extraId: extra.id };
      built.group.add(hitMesh);

      scene.add(built.group);
      extraObjects.set(extra.id, { built, extra, hitMesh, dropY });
      extraHitMeshes.push(hitMesh);
    };

    const removeExtraVisual = (id: string) => {
      const entry = extraObjects.get(id);
      if (!entry) return;
      scene.remove(entry.built.group);
      entry.hitMesh.geometry.dispose();
      (entry.hitMesh.material as THREE.Material).dispose();
      entry.built.dispose();
      extraObjects.delete(id);
      const idx = extraHitMeshes.indexOf(entry.hitMesh);
      if (idx >= 0) extraHitMeshes.splice(idx, 1);
    };

    const wireObjects = new Map<string, WireVisual>();
    const wirePickables: THREE.Mesh[] = [];
    const capGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.82, 12);
    const pinGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.48, 8);
    const endHitGeo = new THREE.SphereGeometry(0.92, 10, 8);
    const invisibleHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const createWireVisual = (w: WireInstance, animateGrow: boolean): WireVisual | null => {
      const na = KIT_NODE_MAP.get(w.a);
      const nb = KIT_NODE_MAP.get(w.b);
      if (!na || !nb) return null;

      const pa = new THREE.Vector3(na.x, na.y, na.z);
      const pb = new THREE.Vector3(nb.x, nb.y, nb.z);
      const curve = buildWireCurve(pa, pb, w.archOffset);
      const segs = Math.max(24, Math.min(64, Math.round(pa.distanceTo(pb) * 2.2)));

      const mat = new THREE.MeshStandardMaterial({
        color: WIRE_COLOR_HEX[w.color] ?? 0xd93025,
        roughness: 0.42,
        metalness: 0.05,
      });

      const group = new THREE.Group();
      const tubeGeo = new THREE.TubeGeometry(curve, segs, 0.2, 10, false);
      if (animateGrow) {
        tubeGeo.setDrawRange(0, 0);
      }
      const tube = new THREE.Mesh(tubeGeo, mat);
      tube.castShadow = !isSoftwareGl;
      tube.userData = { wireId: w.id, part: 'curve' };

      const capA = new THREE.Mesh(capGeo, mat);
      capA.position.set(pa.x, pa.y + 0.56, pa.z);
      capA.userData = { wireId: w.id, part: 'endA' };

      const capB = new THREE.Mesh(capGeo, mat);
      capB.position.set(pb.x, pb.y + 0.56, pb.z);
      capB.userData = { wireId: w.id, part: 'endB' };
      if (animateGrow) capB.visible = false;

      const hitA = new THREE.Mesh(endHitGeo, invisibleHitMat);
      hitA.position.set(pa.x, pa.y + 0.65, pa.z);
      hitA.userData = { wireId: w.id, part: 'endA' };

      const hitB = new THREE.Mesh(endHitGeo, invisibleHitMat);
      hitB.position.set(pb.x, pb.y + 0.65, pb.z);
      hitB.userData = { wireId: w.id, part: 'endB' };

      const pinA = new THREE.Mesh(pinGeo, matChrome);
      pinA.position.set(pa.x, pa.y + 0.08, pa.z);

      const pinB = new THREE.Mesh(pinGeo, matChrome);
      pinB.position.set(pb.x, pb.y + 0.08, pb.z);
      if (animateGrow) pinB.visible = false;

      group.add(tube, capA, capB, hitA, hitB, pinA, pinB);
      scene.add(group);

      const vis: WireVisual = {
        group,
        tube,
        capA,
        capB,
        hitA,
        hitB,
        pinA,
        pinB,
        mat,
        wireId: w.id,
        growProgress: animateGrow ? 0 : 1,
      };
      wireObjects.set(w.id, vis);
      wirePickables.push(hitA, hitB, capA, capB, tube);
      return vis;
    };

    const updateWireGeometry = (
      vis: WireVisual,
      pa: THREE.Vector3,
      pb: THREE.Vector3,
      arch?: WireArchOffset
    ) => {
      const curve = buildWireCurve(pa, pb, arch);
      const segs = Math.max(24, Math.min(64, Math.round(pa.distanceTo(pb) * 2.2)));
      const newGeo = new THREE.TubeGeometry(curve, segs, 0.2, 10, false);
      vis.tube.geometry.dispose();
      vis.tube.geometry = newGeo;
      vis.growProgress = 1;
      vis.capB.visible = true;
      vis.pinB.visible = true;

      vis.capA.position.set(pa.x, pa.y + 0.56, pa.z);
      vis.hitA.position.set(pa.x, pa.y + 0.65, pa.z);
      vis.pinA.position.set(pa.x, pa.y + 0.08, pa.z);

      vis.capB.position.set(pb.x, pb.y + 0.56, pb.z);
      vis.hitB.position.set(pb.x, pb.y + 0.65, pb.z);
      vis.pinB.position.set(pb.x, pb.y + 0.08, pb.z);
    };

    const removeWireVisual = (id: string) => {
      const vis = wireObjects.get(id);
      if (!vis) return;
      scene.remove(vis.group);
      vis.tube.geometry.dispose();
      vis.mat.dispose();
      wireObjects.delete(id);
      for (const m of [vis.hitA, vis.hitB, vis.capA, vis.capB, vis.tube]) {
        const idx = wirePickables.indexOf(m);
        if (idx >= 0) wirePickables.splice(idx, 1);
      }
    };

    // Interactive Helper Rings & Ghosts
    const hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.82, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, depthTest: false, transparent: true, opacity: 0.96 })
    );
    hoverRing.renderOrder = 12;
    hoverRing.visible = false;
    scene.add(hoverRing);

    const startRing = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.86, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf97316, depthTest: false, transparent: true, opacity: 0.98 })
    );
    startRing.renderOrder = 13;
    startRing.visible = false;
    scene.add(startRing);

    const guideHighlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 1.15, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false, transparent: true, opacity: 0.95 })
    );
    guideHighlightRing.renderOrder = 14;
    guideHighlightRing.visible = false;
    scene.add(guideHighlightRing);

    const icGhost = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 1.15, 2.7),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.45, depthWrite: false })
    );
    icGhost.visible = false;
    scene.add(icGhost);

    let previewWire: { group: THREE.Group; tube: THREE.Mesh; mat: THREE.MeshStandardMaterial } | null = null;
    const clearPreviewWire = () => {
      if (!previewWire) return;
      scene.remove(previewWire.group);
      previewWire.tube.geometry.dispose();
      previewWire.mat.dispose();
      previewWire = null;
    };

    const setPreviewWire = (pa: THREE.Vector3, pb: THREE.Vector3, hex: number) => {
      const curve = buildWireCurve(pa, pb);
      const geo = new THREE.TubeGeometry(curve, 28, 0.19, 8, false);
      if (!previewWire) {
        const mat = new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.4,
          transparent: true,
          opacity: 0.68,
        });
        const tube = new THREE.Mesh(geo, mat);
        const group = new THREE.Group();
        group.add(tube);
        scene.add(group);
        previewWire = { group, tube, mat };
      } else {
        previewWire.tube.geometry.dispose();
        previewWire.tube.geometry = geo;
        previewWire.mat.color.setHex(hex);
      }
    };

    // ---------------- Precision Magnifier Loupe State (iOS/Android Selection Magnifier Style!) ----------------
    const loupe: LoupeState = {
      visible: false,
      clientX: 0,
      clientY: 0,
      snappedLabel: null,
    };

    const hideLoupe = () => {
      loupe.visible = false;
      loupe.snappedLabel = null;
      if (loupeWrapRef.current) {
        loupeWrapRef.current.style.opacity = '0';
        loupeWrapRef.current.style.pointerEvents = 'none';
      }
    };

    const renderLoupeFromWebGL = () => {
      const wrap = loupeWrapRef.current;
      const lCanvas = loupeCanvasRef.current;
      const labelEl = loupeLabelRef.current;
      if (!wrap || !lCanvas) return;

      if (!loupe.visible) {
        wrap.style.opacity = '0';
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const relX = loupe.clientX - rect.left;
      const relY = loupe.clientY - rect.top;

      // Position loupe cleanly ABOVE the finger/cursor so thumb never covers target hole!
      const lx = Math.max(12, Math.min(rect.width - LOUPE_SIZE - 12, relX - LOUPE_SIZE / 2));
      const ly = Math.max(10, relY - LOUPE_SIZE - 46);
      wrap.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
      wrap.style.opacity = '1';
      wrap.style.borderColor = loupe.snappedLabel ? '#22c55e' : '#f97316';

      if (labelEl) {
        labelEl.textContent = loupe.snappedLabel || 'Move over hole…';
        labelEl.style.color = loupe.snappedLabel ? '#4ade80' : '#fdba74';
      }

      const ctx = lCanvas.getContext('2d');
      if (!ctx) return;

      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      const srcW = (LOUPE_SIZE / LOUPE_ZOOM) * scaleX;
      const srcH = (LOUPE_SIZE / LOUPE_ZOOM) * scaleY;
      const srcX = relX * scaleX - srcW / 2;
      const srcY = relY * scaleY - srcH / 2;

      ctx.clearRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
      ctx.fillStyle = '#0e1117';
      ctx.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);

      // Copy magnified 3D pixels straight from live WebGL buffer!
      ctx.drawImage(canvas, srcX, srcY, srcW, srcH, 0, 0, LOUPE_SIZE, LOUPE_SIZE);

      // Precision center reticle crosshair
      const mid = LOUPE_SIZE / 2;
      ctx.strokeStyle = loupe.snappedLabel ? 'rgba(74, 222, 128, 0.92)' : 'rgba(251, 146, 60, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mid - 14, mid);
      ctx.lineTo(mid - 4, mid);
      ctx.moveTo(mid + 4, mid);
      ctx.lineTo(mid + 14, mid);
      ctx.moveTo(mid, mid - 14);
      ctx.lineTo(mid, mid - 4);
      ctx.moveTo(mid, mid + 4);
      ctx.lineTo(mid, mid + 14);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(mid, mid, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    };

    // ---------------- Camera Rig (Smooth Exponential Damping) ----------------
    const camState = {
      target: new THREE.Vector3(0, 0, 2),
      theta: 0,
      phi: 0.72,
      dist: 108,
    };
    const camGoal = {
      active: false,
      target: new THREE.Vector3(0, 0, 2),
      theta: 0,
      phi: 0.72,
      dist: 108,
    };

    const updateCameraMatrix = () => {
      const sp = Math.sin(camState.phi);
      const cp = Math.cos(camState.phi);
      camera.position.set(
        camState.target.x + camState.dist * sp * Math.sin(camState.theta),
        camState.target.y + camState.dist * cp,
        camState.target.z + camState.dist * sp * Math.cos(camState.theta)
      );
      camera.lookAt(camState.target);
      camera.updateMatrixWorld();
    };

    const applyCameraPreset = (preset: CameraPreset) => {
      const aspect = Math.max(0.6, container.clientWidth / Math.max(1, container.clientHeight));
      const k = Math.min(2.2, Math.max(0.95, 1.55 / aspect));
      const presets: Record<CameraPreset, { t: [number, number, number]; th: number; ph: number; d: number }> = {
        bench: { t: [0, 0, 2], th: 0, ph: 0.74, d: 108 * k },
        top: { t: [0, 0, 0], th: 0, ph: 0.06, d: 112 * k },
        breadboard: { t: [BB_CX + 2, 1.5, -1.5], th: 0, ph: 0.56, d: 62 * Math.min(k, 1.5) },
        inputs: { t: [8, 0.5, 29], th: 0, ph: 0.62, d: 68 * Math.min(k, 1.5) },
        outputs: { t: [18, 0.5, -30], th: 0, ph: 0.58, d: 64 * Math.min(k, 1.5) },
        power: { t: [2, 0.5, -21], th: 0, ph: 0.55, d: 50 * Math.min(k, 1.4) },
      };
      const p = presets[preset] || presets.bench;
      camGoal.target.set(p.t[0], p.t[1], p.t[2]);
      camGoal.theta = p.th;
      camGoal.phi = p.ph;
      camGoal.dist = p.d;
      camGoal.active = true;
      dirty = true;
    };

    // ---------------- Sync Circuit & Simulation State into 3D Scene ----------------
    let wireStartNodeId: string | null = null;
    let hoveredWireId: string | null = null;
    let hoveredEraseObj: THREE.Object3D | null = null;
    let hoveredNodeId: string | null = null;
    let dirty = true;
    let needsRenderLoop = true;

    const syncCircuit = (animateNew: boolean) => {
      const { circuit } = propsRef.current;

      const icIdSet = new Set(circuit.ics.map((i) => i.id));
      for (const [id, entry] of [...icObjects]) {
        if (!icIdSet.has(id)) {
          scene.remove(entry.group);
          entry.body.geometry.dispose();
          icObjects.delete(id);
          const idx = icBodies.indexOf(entry.body);
          if (idx >= 0) icBodies.splice(idx, 1);
        }
      }
      for (const ic of circuit.ics) {
        if (!icObjects.has(ic.id)) {
          addICVisual(ic, animateNew);
        }
      }

      const wIdSet = new Set(circuit.wires.map((w) => w.id));
      for (const id of [...wireObjects.keys()]) {
        if (!wIdSet.has(id)) removeWireVisual(id);
      }
      for (const w of circuit.wires) {
        const existing = wireObjects.get(w.id);
        if (!existing) {
          createWireVisual(w, animateNew);
        } else if (existing.growProgress >= 1) {
          const na = KIT_NODE_MAP.get(w.a);
          const nb = KIT_NODE_MAP.get(w.b);
          if (na && nb) {
            _vA.set(na.x, na.y, na.z);
            _vB.set(nb.x, nb.y, nb.z);
            updateWireGeometry(existing, _vA, _vB, w.archOffset);
          }
        }
      }
      dirty = true;
    };

    const syncExtras = (animateNew: boolean) => {
      const extras = propsRef.current.placedExtras ?? [];
      const extraIdSet = new Set(extras.map((ex) => ex.id));
      for (const id of [...extraObjects.keys()]) {
        if (!extraIdSet.has(id)) removeExtraVisual(id);
      }
      for (const ex of extras) {
        if (!extraObjects.has(ex.id)) {
          addExtraVisual(ex, animateNew);
        }
      }
      dirty = true;
    };

    const syncHighlightedPin = (hp: { targetId: string; pinNumber: number } | null) => {
      for (const [id, entry] of icObjects) {
        for (const [pinNum, pair] of entry.pinMeshes) {
          const isMatch = Boolean(hp && hp.targetId === id && hp.pinNumber === pinNum);
          pair.leg.material = isMatch ? pinHighlightMat : matChrome;
          pair.sh.material = isMatch ? pinHighlightMat : matChrome;
        }
      }
      for (const [id, entry] of extraObjects) {
        const pinToLight = hp && hp.targetId === id ? hp.pinNumber : null;
        entry.built.highlightPin(pinToLight);
      }
      dirty = true;
    };

    const syncOutputs = () => {
      const { inputs, simulation } = propsRef.current;
      for (let i = 0; i < 16; i++) {
        setLED(outLeds[i], Boolean(simulation.leds[i]));
        setLED(swLeds[i], Boolean(inputs.sw[i]));
      }
      drawSevenSegCanvas(segCtx, 512, 160, simulation.sevenSeg);
      segTex.needsUpdate = true;

      const probeVal = hoveredNodeId ? simulation.netValue(hoveredNodeId) : simulation.probeValue;
      setLED(probeHighLed, probeVal === 1);
      setLED(probeLowLed, probeVal === 0);
      dirty = true;
    };

    const updateHighlight = (nodeId: string | null) => {
      if (!nodeId) {
        guideHighlightRing.visible = false;
      } else {
        const n = KIT_NODE_MAP.get(nodeId);
        if (n) {
          guideHighlightRing.position.set(n.x, n.y + 0.06, n.z);
          guideHighlightRing.visible = true;
        } else {
          guideHighlightRing.visible = false;
        }
      }
      dirty = true;
    };

    const hideDropHint = () => {
      if (dropHintRef.current) {
        dropHintRef.current.style.opacity = '0';
      }
    };

    const showDropHint = (clientX: number, clientY: number, text: string, valid: boolean) => {
      const el = dropHintRef.current;
      if (!el) return;
      const rect = canvas.getBoundingClientRect();
      const lx = Math.max(12, Math.min(rect.width - 230, clientX - rect.left + 16));
      const ly = Math.max(12, Math.min(rect.height - 44, clientY - rect.top - 36));
      el.textContent = text;
      el.style.transform = `translate3d(${Math.round(lx)}px, ${Math.round(ly)}px, 0)`;
      el.style.borderColor = valid ? '#22c55e' : '#ef4444';
      el.style.color = valid ? '#bbf7d0' : '#fecaca';
      el.style.opacity = '1';
    };

    const cancelTransient = () => {
      wireStartNodeId = null;
      startRing.visible = false;
      icGhost.visible = false;
      icGhost.scale.set(1, 1, 1);
      clearPreviewWire();
      hideLoupe();
      hideDropHint();
      dirty = true;
    };

    const applyBenchTheme = (theme: BenchThemeId) => {
      if (theme === activeDeskTheme) return;
      activeDeskTheme = theme;

      const nextDeskTex = createLabDeskTexture(maxAniso, theme);
      const nextEngraveTex = createDeskEngravingTexture(maxAniso, theme);

      deskMat.map = nextDeskTex;
      deskMat.roughness = theme === 'oak' ? 0.78 : theme === 'carbon' ? 0.62 : 0.86;
      deskMat.metalness = theme === 'carbon' ? 0.18 : 0.05;
      deskMat.needsUpdate = true;

      deskEngraveMat.map = nextEngraveTex;
      deskEngraveMat.needsUpdate = true;

      deskTex.dispose();
      deskEngraveTex.dispose();
      deskTex = nextDeskTex;
      deskEngraveTex = nextEngraveTex;
      dirty = true;
    };

    syncBridgeRef.current = {
      syncCircuit,
      syncExtras,
      syncOutputs,
      syncHighlightedPin,
      applyCameraPreset,
      updateHighlight,
      cancelTransient,
      applyBenchTheme,
      wake: () => {},
    };

    // ---------------- Picking & Real-Time Wire Dragging + Precision Loupe ----------------
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const bbPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BB_TOP);
    const dragCurvePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(BB_TOP + 3.2));

    const setRayFromClientXY = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      ndc.set(
        ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
    };

    const setRayFromEvent = (e: PointerEvent) => {
      setRayFromClientXY(e.clientX, e.clientY);
    };

    const evaluateLibraryPlacement = (
      comp: ComponentEntry,
      clientX: number,
      clientY: number
    ):
      | { valid: true; board: 0 | 1; col: number; worldX: number; worldZ: number; ghostW: number; ghostD: number; label: string }
      | { valid: false; reason: string; worldX: number; worldZ: number; ghostW: number; ghostD: number } => {
      setRayFromClientXY(clientX, clientY);
      const hitPlane = raycaster.ray.intersectPlane(bbPlane, _vPlane);
      const widthPitch = Math.max(2, comp.footprint.widthPitch || 4);
      const ghostW = Math.max(2.2, widthPitch);
      const ghostD = Math.max(1.8, comp.footprint.rows || 2.4);

      if (!hitPlane) {
        return { valid: false, reason: 'Move pointer over the breadboard', worldX: BB_CX, worldZ: BB_CZ, ghostW, ghostD };
      }

      if (comp.kind === 'wire') {
        return {
          valid: true,
          board: 0,
          col: Math.max(0, Math.min(COLS - 1, worldXToCol(_vPlane.x))),
          worldX: _vPlane.x,
          worldZ: _vPlane.z,
          ghostW: 2,
          ghostD: 2,
          label: `Drop to arm ${comp.shortName} wire tool`,
        };
      }

      const straddlesTrench =
        comp.kind === 'ic' || comp.footprint.placementRule.toLowerCase().includes('straddle');

      if (straddlesTrench) {
        const halfCols = Math.ceil(widthPitch / 2);
        const inX = Math.abs(_vPlane.x - BB_CX) < BW / 2 - 1;
        const d0 = Math.abs(_vPlane.z - BB_TRENCH_Z[0]);
        const d1 = Math.abs(_vPlane.z - BB_TRENCH_Z[1]);
        const board: 0 | 1 | null = d0 < 4.5 ? 0 : d1 < 4.5 ? 1 : null;

        if (!inX) {
          return {
            valid: false,
            reason: 'Outside breadboard columns',
            worldX: _vPlane.x,
            worldZ: _vPlane.z,
            ghostW,
            ghostD,
          };
        }
        if (board === null) {
          return {
            valid: false,
            reason: 'DIP IC must straddle breadboard centre channel',
            worldX: _vPlane.x,
            worldZ: _vPlane.z,
            ghostW,
            ghostD,
          };
        }

        const spanCols = Math.max(4, Math.min(20, widthPitch));
        const col = Math.max(0, Math.min(COLS - spanCols, worldXToCol(_vPlane.x) - Math.floor(halfCols)));
        if (comp.simICType) {
          const err = validateICPlacement(propsRef.current.circuit, board, col);
          if (err) {
            return {
              valid: false,
              reason: err,
              worldX: colToWorldX(col) + (spanCols - 1) / 2,
              worldZ: BB_TRENCH_Z[board],
              ghostW,
              ghostD,
            };
          }
        }
        const worldX = colToWorldX(col) + (spanCols - 1) / 2;
        const worldZ = BB_TRENCH_Z[board];
        return {
          valid: true,
          board,
          col,
          worldX,
          worldZ,
          ghostW,
          ghostD,
          label: `Drop ${comp.partNumber} on BB${board + 1} Col ${col + 1}`,
        };
      }

      // Passive / LED / Switch / Display / Source / Tool: anywhere on breadboard top
      const inX = Math.abs(_vPlane.x - BB_CX) < BW / 2 - 1.2;
      const inZ = Math.abs(_vPlane.z - BB_CZ) < BD / 2 - 1.2;
      if (!inX || !inZ) {
        return {
          valid: false,
          reason: 'Place inside the dual breadboard area',
          worldX: _vPlane.x,
          worldZ: _vPlane.z,
          ghostW,
          ghostD,
        };
      }

      const col = Math.max(0, Math.min(COLS - 1, worldXToCol(_vPlane.x)));
      const board: 0 | 1 = _vPlane.z < 0.4 ? 0 : 1;
      const snappedX = colToWorldX(col);
      const snappedZ = Math.round(_vPlane.z * 2) / 2;
      return {
        valid: true,
        board,
        col,
        worldX: snappedX,
        worldZ: snappedZ,
        ghostW,
        ghostD,
        label: `Drop ${comp.partNumber} on BB${board + 1} Col ${col + 1}`,
      };
    };

    const pickClosestNode = () => {
      const ray = raycaster.ray;
      let best = null;
      let bestScore = 1e9;
      const icHit = raycaster.intersectObjects(icBodies, false)[0];
      for (const n of ALL_KIT_NODES) {
        _vA.set(n.x, n.y, n.z);
        const d2 = ray.distanceSqToPoint(_vA);
        // Slightly generous snap radius so attaching wires is quick & forgiving
        const snapRad = n.rad * 1.18;
        if (d2 >= snapRad * snapRad) continue;
        const dist = _vA.distanceTo(ray.origin);
        if (icHit && icHit.distance < dist - 0.35) continue;
        const score = d2 + dist * 0.0004;
        if (score < bestScore) {
          bestScore = score;
          best = n;
        }
      }
      return best;
    };

    type WireDragState =
      | {
          mode: 'endpoint';
          wireId: string;
          end: 'a' | 'b';
          anchorPos: THREE.Vector3;
          originalNodeId: string;
          targetNodeId: string | null;
        }
      | {
          mode: 'curve';
          wireId: string;
          pa: THREE.Vector3;
          pb: THREE.Vector3;
          startHit: THREE.Vector3;
          origOffset: WireArchOffset;
          currentOffset: WireArchOffset;
        };

    let activeWireDrag: WireDragState | null = null;
    let activePulser: { key: 'p1' | 'p2'; pointerId: number } | null = null;
    const pointers = new Map<number, { x: number; y: number; sx: number; sy: number }>();
    let dragMoved = false;
    let dragCameraMode: 'orbit' | 'pan' = 'orbit';
    let pinchDist = 0;

    const setWireTint = (wireId: string | null, emissiveHex: number) => {
      if (!wireId) return;
      const vis = wireObjects.get(wireId);
      if (vis) vis.mat.emissive.setHex(emissiveHex);
    };

    const setEraseTint = (obj: THREE.Object3D | null, on: boolean) => {
      if (!obj) return;
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material;
          const mats = Array.isArray(mat) ? mat : [mat];
          for (const m of mats) {
            if ('emissive' in m && m !== matChrome) {
              (m as THREE.MeshStandardMaterial).emissive.setHex(on ? 0x991b1b : 0x000000);
            }
          }
        }
      });
    };

    const panCamera = (dx: number, dy: number) => {
      const s =
        (2 * Math.tan((camera.fov * Math.PI) / 360) * camState.dist) /
        Math.max(1, canvas.clientHeight);
      _vRight.setFromMatrixColumn(camera.matrixWorld, 0);
      _vUp.setFromMatrixColumn(camera.matrixWorld, 1);
      camState.target.addScaledVector(_vRight, -dx * s).addScaledVector(_vUp, dy * s);
      camState.target.x = THREE.MathUtils.clamp(camState.target.x, -56, 56);
      camState.target.z = THREE.MathUtils.clamp(camState.target.z, -44, 44);
      camState.target.y = THREE.MathUtils.clamp(camState.target.y, -4, 24);
    };

    let lastHoverCompId: string | null = null;
    const handleHover = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      setRayFromEvent(e);
      const { tool, circuit, wireColor } = propsRef.current;

      if (hoveredWireId) {
        setWireTint(hoveredWireId, 0x000000);
        hoveredWireId = null;
      }

      const notifyHoveredComponent = (
        target: { kind: 'ic'; ic: ICInstance } | { kind: 'extra'; extra: PlacedVisualExtra } | null,
        clientX: number,
        clientY: number
      ) => {
        const nextKey = target ? (target.kind === 'ic' ? `ic:${target.ic.id}` : `ex:${target.extra.id}`) : null;
        if (nextKey !== lastHoverCompId || target) {
          lastHoverCompId = nextKey;
          propsRef.current.onHoverPlacedComponent?.(
            target,
            target ? { x: clientX, y: clientY } : null
          );
        }
      };

      if (tool === 'erase') {
        hideLoupe();
        icGhost.visible = false;
        hoverRing.visible = false;
        notifyHoveredComponent(null, e.clientX, e.clientY);
        const hits = raycaster.intersectObjects([...wirePickables, ...icBodies, ...extraHitMeshes], false);
        let nextObj: THREE.Object3D | null = null;
        if (hits.length > 0) {
          const u = hits[0].object.userData;
          if (u.wireId) nextObj = wireObjects.get(u.wireId)?.group ?? null;
          else if (u.icId) nextObj = icObjects.get(u.icId)?.group ?? null;
          else if (u.extraId) nextObj = extraObjects.get(u.extraId)?.built.group ?? null;
        }
        if (nextObj !== hoveredEraseObj) {
          setEraseTint(hoveredEraseObj, false);
          hoveredEraseObj = nextObj;
          setEraseTint(hoveredEraseObj, true);
        }
        canvas.style.cursor = nextObj ? 'pointer' : 'default';
        dirty = true;
        return;
      }

      if (hoveredEraseObj) {
        setEraseTint(hoveredEraseObj, false);
        hoveredEraseObj = null;
      }

      if (tool === 'ic') {
        hideLoupe();
        hoverRing.visible = false;
        notifyHoveredComponent(null, e.clientX, e.clientY);
        const armed = propsRef.current.armedComponent;
        if (armed && !armed.simICType) {
          const evalRes = evaluateLibraryPlacement(armed, e.clientX, e.clientY);
          icGhost.scale.set(evalRes.ghostW / 7.2, 1, evalRes.ghostD / 2.7);
          icGhost.position.set(evalRes.worldX, BB_TOP + 0.72, evalRes.worldZ);
          (icGhost.material as THREE.MeshBasicMaterial).color.setHex(
            evalRes.valid ? 0x22c55e : 0xef4444
          );
          icGhost.visible = true;
          canvas.style.cursor = evalRes.valid ? 'pointer' : 'not-allowed';
          showDropHint(
            e.clientX,
            e.clientY,
            evalRes.valid ? evalRes.label : evalRes.reason,
            evalRes.valid
          );
          dirty = true;
          return;
        }

        hideDropHint();
        icGhost.scale.set(1, 1, 1);
        if (raycaster.ray.intersectPlane(bbPlane, _vPlane)) {
          const inX = Math.abs(_vPlane.x - BB_CX) < BW / 2 - 1;
          const d0 = Math.abs(_vPlane.z - BB_TRENCH_Z[0]);
          const d1 = Math.abs(_vPlane.z - BB_TRENCH_Z[1]);
          const board: 0 | 1 | null = d0 < 4.5 ? 0 : d1 < 4.5 ? 1 : null;
          if (inX && board !== null) {
            const col = Math.max(0, Math.min(COLS - 7, worldXToCol(_vPlane.x) - 3));
            const err = validateICPlacement(circuit, board, col);
            icGhost.position.set(colToWorldX(col) + 3.0, BB_TOP + 0.72, BB_TRENCH_Z[board]);
            (icGhost.material as THREE.MeshBasicMaterial).color.setHex(err ? 0xef4444 : 0x22c55e);
            icGhost.visible = true;
            canvas.style.cursor = err ? 'not-allowed' : 'pointer';
          } else {
            icGhost.visible = false;
            canvas.style.cursor = 'crosshair';
          }
        }
        dirty = true;
        return;
      }

      icGhost.visible = false;
      hideDropHint();

      // Check hover over placed ICs & placed library extras for live IC Hover Info Card!
      if (!wireStartNodeId) {
        const compHits = raycaster.intersectObjects([...icBodies, ...extraHitMeshes], false);
        if (compHits.length > 0) {
          const u = compHits[0].object.userData;
          if (u.icId) {
            const entry = icObjects.get(u.icId as string);
            if (entry) {
              notifyHoveredComponent({ kind: 'ic', ic: entry.ic }, e.clientX, e.clientY);
            }
          } else if (u.extraId) {
            const entry = extraObjects.get(u.extraId as string);
            if (entry) {
              notifyHoveredComponent({ kind: 'extra', extra: entry.extra }, e.clientX, e.clientY);
            }
          }
        } else {
          notifyHoveredComponent(null, e.clientX, e.clientY);
        }
      } else {
        notifyHoveredComponent(null, e.clientX, e.clientY);
      }

      if (!wireStartNodeId) {
        hideLoupe();
        const wHits = raycaster.intersectObjects(wirePickables, false);
        if (wHits.length > 0) {
          const wId = wHits[0].object.userData.wireId as string;
          hoveredWireId = wId;
          setWireTint(wId, 0x3b4252);
          canvas.style.cursor = 'grab';
          hoverRing.visible = false;
          dirty = true;
          return;
        }
      }

      const swHit = raycaster.intersectObjects(interactiveMeshes, false)[0];
      if (swHit && !wireStartNodeId) {
        canvas.style.cursor = 'pointer';
        hoverRing.visible = false;
        dirty = true;
        return;
      }

      const n = pickClosestNode();
      if (n) {
        hoverRing.position.set(n.x, n.y + 0.04, n.z);
        hoverRing.visible = true;
        if (hoveredNodeId !== n.id) {
          hoveredNodeId = n.id;
          propsRef.current.onHoverNodeChange(n.id);
          syncOutputs();
        }
        canvas.style.cursor = 'pointer';
      } else {
        hoverRing.visible = false;
        if (hoveredNodeId !== null) {
          hoveredNodeId = null;
          propsRef.current.onHoverNodeChange(null);
          syncOutputs();
        }
        canvas.style.cursor = 'crosshair';
      }

      if (wireStartNodeId) {
        const sn = KIT_NODE_MAP.get(wireStartNodeId);
        if (sn) {
          _vA.set(sn.x, sn.y, sn.z);
          if (n) {
            _vB.set(n.x, n.y, n.z);
            setPreviewWire(_vA, _vB, WIRE_COLOR_HEX[wireColor]);
          } else if (raycaster.ray.intersectPlane(bbPlane, _vPlane)) {
            setPreviewWire(_vA, _vPlane, WIRE_COLOR_HEX[wireColor]);
          }
          // Show precision magnifier loupe while routing second end of a new wire!
          loupe.visible = true;
          loupe.clientX = e.clientX;
          loupe.clientY = e.clientY;
          loupe.snappedLabel = n ? nodeLabel(n.id) : null;
        }
      }

      dirty = true;
    };

    const handleTapClick = (e: PointerEvent) => {
      setRayFromEvent(e);
      const {
        tool,
        selectedIC,
        wireColor,
        circuit,
        onToggleSwitch,
        onPlaceIC,
        onAddWire,
        onEraseIC,
        onEraseWire,
        onToast,
      } = propsRef.current;

      const swHit = raycaster.intersectObjects(interactiveMeshes, false)[0];
      if (swHit && swHit.object.userData.swIndex !== undefined) {
        onToggleSwitch(swHit.object.userData.swIndex as number);
        return;
      }

      if (tool === 'erase') {
        const hits = raycaster.intersectObjects(
          [...wirePickables, ...icBodies, ...extraHitMeshes],
          false
        );
        if (!hits.length) return;
        const u = hits[0].object.userData;
        setEraseTint(hoveredEraseObj, false);
        hoveredEraseObj = null;
        if (u.wireId) onEraseWire(u.wireId as string);
        else if (u.icId) onEraseIC(u.icId as string);
        else if (u.extraId) propsRef.current.onEraseExtra?.(u.extraId as string);
        return;
      }

      if (tool === 'ic') {
        const armed = propsRef.current.armedComponent;
        if (armed && !armed.simICType) {
          const evalRes = evaluateLibraryPlacement(armed, e.clientX, e.clientY);
          if (!evalRes.valid) {
            onToast(evalRes.reason);
            return;
          }
          icGhost.visible = false;
          hideDropHint();
          propsRef.current.onPlaceComponentFromLibrary?.(armed, {
            board: evalRes.board,
            col: evalRes.col,
            worldX: evalRes.worldX,
            worldZ: evalRes.worldZ,
          });
          return;
        }

        if (!raycaster.ray.intersectPlane(bbPlane, _vPlane)) return;
        const inX = Math.abs(_vPlane.x - BB_CX) < BW / 2 - 1;
        const d0 = Math.abs(_vPlane.z - BB_TRENCH_Z[0]);
        const d1 = Math.abs(_vPlane.z - BB_TRENCH_Z[1]);
        const board: 0 | 1 | null = d0 < 4.5 ? 0 : d1 < 4.5 ? 1 : null;
        if (!inX || board === null) {
          onToast('Click across either breadboard center trench to insert the IC.');
          return;
        }
        const col = Math.max(0, Math.min(COLS - 7, worldXToCol(_vPlane.x) - 3));
        const err = validateICPlacement(circuit, board, col);
        if (err) {
          onToast(err);
          return;
        }
        icGhost.visible = false;
        onPlaceIC(selectedIC, board, col);
        return;
      }

      const n = pickClosestNode();
      if (!n) {
        if (wireStartNodeId) {
          wireStartNodeId = null;
          startRing.visible = false;
          clearPreviewWire();
          hideLoupe();
          dirty = true;
        }
        return;
      }

      const occupied = getOccupiedICPinNodes(circuit);
      if (occupied.has(n.id)) {
        onToast('That hole is under an IC pin. Plug into another hole in the same column.');
        return;
      }

      if (!wireStartNodeId) {
        wireStartNodeId = n.id;
        startRing.position.set(n.x, n.y + 0.05, n.z);
        startRing.visible = true;
        labSound.playWirePlug();
        dirty = true;
        return;
      }

      if (wireStartNodeId === n.id) {
        wireStartNodeId = null;
        startRing.visible = false;
        clearPreviewWire();
        hideLoupe();
        dirty = true;
        return;
      }

      const startId = wireStartNodeId;
      wireStartNodeId = null;
      startRing.visible = false;
      clearPreviewWire();
      hideLoupe();
      onAddWire(startId, n.id, wireColor);
    };

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });

      if (pointers.size === 2) {
        activeWireDrag = null;
        hideLoupe();
        const pts = [...pointers.values()];
        pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        dragMoved = true;
        return;
      }

      if (pointers.size === 1) {
        dragMoved = false;
        dragCameraMode = e.button === 2 || e.button === 1 || e.shiftKey ? 'pan' : 'orbit';
        setRayFromEvent(e);

        const intHit = raycaster.intersectObjects(interactiveMeshes, false)[0];
        if (intHit && intHit.object.userData.pulser) {
          const pKey = intHit.object.userData.pulser as 'p1' | 'p2';
          activePulser = { key: pKey, pointerId: e.pointerId };
          propsRef.current.onSetPulser(pKey, true);
          return;
        }

        // Real-time Wire Endpoint & Curve Grab with Precision Magnifier Loupe
        if (e.button === 0 && propsRef.current.tool === 'wire' && !wireStartNodeId) {
          const wHits = raycaster.intersectObjects(wirePickables, false);
          if (wHits.length > 0) {
            const hit = wHits[0];
            const wireId = hit.object.userData.wireId as string;
            const part = hit.object.userData.part as 'endA' | 'endB' | 'curve';
            const wireData = propsRef.current.circuit.wires.find((w) => w.id === wireId);
            if (wireData) {
              const na = KIT_NODE_MAP.get(wireData.a);
              const nb = KIT_NODE_MAP.get(wireData.b);
              if (na && nb) {
                const pa = new THREE.Vector3(na.x, na.y, na.z);
                const pb = new THREE.Vector3(nb.x, nb.y, nb.z);

                let grabMode: 'endA' | 'endB' | 'curve' = part;
                if (part === 'curve') {
                  const da = hit.point.distanceTo(pa);
                  const db = hit.point.distanceTo(pb);
                  const total = Math.max(1, pa.distanceTo(pb));
                  if (da < Math.min(3.2, total * 0.3)) grabMode = 'endA';
                  else if (db < Math.min(3.2, total * 0.3)) grabMode = 'endB';
                }

                setWireTint(wireId, 0x1e40af);
                canvas.style.cursor = 'grabbing';

                if (grabMode === 'endA' || grabMode === 'endB') {
                  labSound.playWireUnplug();
                  activeWireDrag = {
                    mode: 'endpoint',
                    wireId,
                    end: grabMode === 'endA' ? 'a' : 'b',
                    anchorPos: grabMode === 'endA' ? pb : pa,
                    originalNodeId: grabMode === 'endA' ? wireData.a : wireData.b,
                    targetNodeId: grabMode === 'endA' ? wireData.a : wireData.b,
                  };
                  // Activate Precision Magnifier Loupe immediately above finger/cursor!
                  loupe.visible = true;
                  loupe.clientX = e.clientX;
                  loupe.clientY = e.clientY;
                  loupe.snappedLabel = nodeLabel(activeWireDrag.originalNodeId);
                  dirty = true;
                  return;
                } else {
                  const origOffset: WireArchOffset = {
                    x: wireData.archOffset?.x ?? 0,
                    y: wireData.archOffset?.y ?? 0,
                    z: wireData.archOffset?.z ?? 0,
                  };
                  dragCurvePlane.constant = -hit.point.y;
                  activeWireDrag = {
                    mode: 'curve',
                    wireId,
                    pa,
                    pb,
                    startHit: hit.point.clone(),
                    origOffset,
                    currentOffset: { ...origOffset },
                  };
                  loupe.visible = true;
                  loupe.clientX = e.clientX;
                  loupe.clientY = e.clientY;
                  loupe.snappedLabel = 'Reshaping wire curve';
                  dirty = true;
                  return;
                }
              }
            }
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) {
        handleHover(e);
        return;
      }

      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;

      if (activePulser && activePulser.pointerId === e.pointerId) return;

      if (activeWireDrag) {
        if (!dragMoved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 4) {
          dragMoved = true;
        }
        setRayFromEvent(e);
        const vis = wireObjects.get(activeWireDrag.wireId);
        if (!vis) return;

        loupe.visible = true;
        loupe.clientX = e.clientX;
        loupe.clientY = e.clientY;

        if (activeWireDrag.mode === 'endpoint') {
          const n = pickClosestNode();
          const occupied = getOccupiedICPinNodes(propsRef.current.circuit);
          const validTarget = n && !occupied.has(n.id) ? n : null;
          activeWireDrag.targetNodeId = validTarget ? validTarget.id : null;
          loupe.snappedLabel = validTarget ? nodeLabel(validTarget.id) : null;

          if (validTarget) {
            hoverRing.position.set(validTarget.x, validTarget.y + 0.06, validTarget.z);
            hoverRing.visible = true;
            _vB.set(validTarget.x, validTarget.y, validTarget.z);
          } else {
            hoverRing.visible = false;
            if (!raycaster.ray.intersectPlane(bbPlane, _vB)) {
              _vB.copy(activeWireDrag.anchorPos);
            }
          }

          if (activeWireDrag.end === 'a') {
            updateWireGeometry(vis, _vB, activeWireDrag.anchorPos);
          } else {
            updateWireGeometry(vis, activeWireDrag.anchorPos, _vB);
          }
          dirty = true;
          return;
        }

        if (activeWireDrag.mode === 'curve') {
          if (raycaster.ray.intersectPlane(dragCurvePlane, _vPlane)) {
            const offX = THREE.MathUtils.clamp(
              activeWireDrag.origOffset.x + (_vPlane.x - activeWireDrag.startHit.x),
              -18,
              18
            );
            const offZ = THREE.MathUtils.clamp(
              activeWireDrag.origOffset.z + (_vPlane.z - activeWireDrag.startHit.z),
              -18,
              18
            );
            const lift = e.shiftKey
              ? THREE.MathUtils.clamp(activeWireDrag.origOffset.y - dy * 0.08, -1.5, 8)
              : activeWireDrag.origOffset.y;
            activeWireDrag.currentOffset = { x: offX, y: lift, z: offZ };
            loupe.snappedLabel = 'Reshaping wire curve';
            updateWireGeometry(vis, activeWireDrag.pa, activeWireDrag.pb, activeWireDrag.currentOffset);
            dirty = true;
          }
          return;
        }
      }

      if (pointers.size === 2) {
        const pts = [...pointers.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchDist > 0) {
          camGoal.active = false;
          camState.dist = THREE.MathUtils.clamp((camState.dist * pinchDist) / d, 22, 230);
        }
        pinchDist = d;
        panCamera(dx * 0.5, dy * 0.5);
        dirty = true;
        return;
      }

      if (!dragMoved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) {
        dragMoved = true;
      }
      if (dragMoved) {
        camGoal.active = false;
        if (dragCameraMode === 'pan') {
          panCamera(dx, dy);
        } else {
          camState.theta -= dx * 0.0055;
          camState.phi = THREE.MathUtils.clamp(camState.phi - dy * 0.0055, 0.06, 1.44);
        }
        dirty = true;
      }
    };

    const finishPointer = (e: PointerEvent, cancelled: boolean) => {
      const had = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);

      if (activePulser && activePulser.pointerId === e.pointerId) {
        const k = activePulser.key;
        activePulser = null;
        propsRef.current.onSetPulser(k, false);
        return;
      }

      if (activeWireDrag) {
        const drag = activeWireDrag;
        activeWireDrag = null;
        hoverRing.visible = false;
        hideLoupe();
        setWireTint(drag.wireId, 0x000000);
        canvas.style.cursor = 'crosshair';

        if (drag.mode === 'endpoint') {
          if (!cancelled && drag.targetNodeId && drag.targetNodeId !== drag.originalNodeId) {
            propsRef.current.onMoveWireEndpoint(drag.wireId, drag.end, drag.targetNodeId);
          } else {
            syncCircuit(false);
          }
        } else if (drag.mode === 'curve') {
          if (!cancelled && dragMoved) {
            propsRef.current.onUpdateWireArch(drag.wireId, drag.currentOffset);
          } else if (!cancelled && !dragMoved) {
            propsRef.current.onToast(
              'Drag a wire end to move it with the magnifier lens, or drag the middle curve to bend it.'
            );
          }
        }
        dirty = true;
        return;
      }

      if (had && !cancelled && !dragMoved && pointers.size === 0) {
        handleTapClick(e);
      }
      if (pointers.size < 2) pinchDist = 0;
    };

    const onPointerUp = (e: PointerEvent) => finishPointer(e, false);
    const onPointerCancel = (e: PointerEvent) => finishPointer(e, true);
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camGoal.active = false;
      camState.dist = THREE.MathUtils.clamp(camState.dist * Math.exp(e.deltaY * 0.0011), 22, 230);
      dirty = true;
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      needsRenderLoop = false;
    };
    const onContextRestored = () => {
      needsRenderLoop = true;
      dirty = true;
    };

    const onPointerLeaveCanvas = () => {
      propsRef.current.onHoverPlacedComponent?.(null, null);
    };

    const resolveDraggedComponent = (e: DragEvent): ComponentEntry | null => {
      if (propsRef.current.draggingComponent) return propsRef.current.draggingComponent;
      const id =
        e.dataTransfer?.getData(COMPONENT_DND_MIME) || e.dataTransfer?.getData('text/plain');
      return id ? getComponentById(id) ?? null : null;
    };

    const onDragOver = (e: DragEvent) => {
      const comp = resolveDraggedComponent(e);
      if (!comp) return;
      e.preventDefault();
      const evalRes = evaluateLibraryPlacement(comp, e.clientX, e.clientY);
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = evalRes.valid ? 'copy' : 'none';
      }
      icGhost.scale.set(evalRes.ghostW / 7.2, 1, evalRes.ghostD / 2.7);
      icGhost.position.set(evalRes.worldX, BB_TOP + 0.72, evalRes.worldZ);
      (icGhost.material as THREE.MeshBasicMaterial).color.setHex(
        evalRes.valid ? 0x22c55e : 0xef4444
      );
      icGhost.visible = true;
      showDropHint(
        e.clientX,
        e.clientY,
        evalRes.valid ? evalRes.label : evalRes.reason,
        evalRes.valid
      );
      dirty = true;
    };

    const onDragLeave = () => {
      icGhost.visible = false;
      icGhost.scale.set(1, 1, 1);
      hideDropHint();
      dirty = true;
    };

    const onDrop = (e: DragEvent) => {
      const comp = resolveDraggedComponent(e);
      icGhost.visible = false;
      icGhost.scale.set(1, 1, 1);
      hideDropHint();
      dirty = true;
      if (!comp) return;
      e.preventDefault();
      const evalRes = evaluateLibraryPlacement(comp, e.clientX, e.clientY);
      if (!evalRes.valid) {
        propsRef.current.onToast(evalRes.reason);
        return;
      }
      propsRef.current.onPlaceComponentFromLibrary?.(comp, {
        board: evalRes.board,
        col: evalRes.col,
        worldX: evalRes.worldX,
        worldZ: evalRes.worldZ,
      });
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', onPointerLeaveCanvas);
    canvas.addEventListener('dragover', onDragOver);
    canvas.addEventListener('dragleave', onDragLeave);
    canvas.addEventListener('drop', onDrop);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      dirty = true;
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    onResize();
    applyCameraPreset(propsRef.current.cameraPreset);
    camState.target.copy(camGoal.target);
    camState.theta = camGoal.theta;
    camState.phi = camGoal.phi;
    camState.dist = camGoal.dist;
    camGoal.active = false;

    syncCircuit(false);
    syncExtras(false);
    syncOutputs();
    syncHighlightedPin(propsRef.current.highlightedPin ?? null);
    updateCameraMatrix();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 60);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed || document.hidden) {
        rafScheduled = false;
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      let animating = false;

      // Smooth damped camera preset transitions
      if (camGoal.active) {
        const lambda = 6.2;
        camState.target.x = THREE.MathUtils.damp(camState.target.x, camGoal.target.x, lambda, dt);
        camState.target.y = THREE.MathUtils.damp(camState.target.y, camGoal.target.y, lambda, dt);
        camState.target.z = THREE.MathUtils.damp(camState.target.z, camGoal.target.z, lambda, dt);
        camState.theta = THREE.MathUtils.damp(camState.theta, camGoal.theta, lambda, dt);
        camState.phi = THREE.MathUtils.damp(camState.phi, camGoal.phi, lambda, dt);
        camState.dist = THREE.MathUtils.damp(camState.dist, camGoal.dist, lambda, dt);
        dirty = true;
        animating = true;
        if (
          camState.target.distanceTo(camGoal.target) < 0.05 &&
          Math.abs(camState.dist - camGoal.dist) < 0.05 &&
          Math.abs(camState.phi - camGoal.phi) < 0.002 &&
          Math.abs(camState.theta - camGoal.theta) < 0.002
        ) {
          camGoal.active = false;
        }
      }

      // Smooth IC & library component drop-in insertion animations (realistic live assembly!)
      for (const entry of icObjects.values()) {
        if (entry.dropY > 0.01) {
          entry.dropY = THREE.MathUtils.damp(entry.dropY, 0, 7.2, dt);
          if (entry.dropY < 0.015) entry.dropY = 0;
          entry.group.position.y = BB_TOP + entry.dropY;
          dirty = true;
          if (entry.dropY > 0) animating = true;
        }
      }

      for (const entry of extraObjects.values()) {
        if (entry.dropY > 0.01) {
          entry.dropY = THREE.MathUtils.damp(entry.dropY, 0, 7.2, dt);
          if (entry.dropY < 0.015) entry.dropY = 0;
          entry.built.group.position.y = BB_TOP + entry.dropY;
          dirty = true;
          if (entry.dropY > 0) animating = true;
        }
      }

      // Smooth progressive 3D jumper wire arch plug-in animations!
      for (const vis of wireObjects.values()) {
        if (vis.growProgress < 1) {
          vis.growProgress = Math.min(1, vis.growProgress + dt * 2.2);
          const eased = 1 - Math.pow(1 - vis.growProgress, 2.4);
          const totalCount = vis.tube.geometry.index
            ? vis.tube.geometry.index.count
            : vis.tube.geometry.attributes.position.count;
          vis.tube.geometry.setDrawRange(0, Math.floor(totalCount * eased));
          if (vis.growProgress >= 0.96) {
            vis.tube.geometry.setDrawRange(0, Infinity);
            vis.capB.visible = true;
            vis.pinB.visible = true;
          }
          dirty = true;
          if (vis.growProgress < 1) animating = true;
        }
      }

      // Smooth toggle switch levers & pulser buttons
      const sw = propsRef.current.inputs.sw;
      for (let i = 0; i < 16; i++) {
        const targetAngle = sw[i] ? -0.58 : 0.58;
        const lev = switchLevers[i];
        if (Math.abs(lev.cur - targetAngle) > 0.002) {
          lev.cur = THREE.MathUtils.damp(lev.cur, targetAngle, 18, dt);
          lev.pivot.rotation.x = lev.cur;
          dirty = true;
          animating = true;
        }
      }

      for (const k of ['p1', 'p2'] as const) {
        const targetY = propsRef.current.inputs[k] ? 0.72 : 1.05;
        const m = pulserMeshes[k];
        if (Math.abs(m.position.y - targetY) > 0.002) {
          m.position.y = THREE.MathUtils.damp(m.position.y, targetY, 22, dt);
          dirty = true;
          animating = true;
        }
      }

      if (dirty && needsRenderLoop) {
        // Apply graphics mode & adaptive quality ONLY when values actually change
        const gMode = propsRef.current.graphicsMode ?? (propsRef.current.lowQuality3D ? 'low' : 'auto');
        if (gMode === 'low' || isSoftwareGl) {
          if (now - lastRenderMs < 33 && !animating) {
            frameId = requestAnimationFrame(tick);
            return;
          }
          if (appliedDpr !== 1) {
            appliedDpr = 1;
            renderer.setPixelRatio(1);
          }
          if (appliedShadows !== false) {
            appliedShadows = false;
            renderer.shadowMap.enabled = false;
          }
        } else if (gMode === 'high') {
          const targetDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
          if (Math.abs(appliedDpr - targetDpr) > 0.01) {
            appliedDpr = targetDpr;
            renderer.setPixelRatio(targetDpr);
          }
          if (appliedShadows !== true) {
            appliedShadows = true;
            renderer.shadowMap.enabled = true;
          }
        } else {
          const baseDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
          const targetDpr = Math.max(1, baseDpr * adaptiveScale);
          if (Math.abs(appliedDpr - targetDpr) > 0.05) {
            appliedDpr = targetDpr;
            renderer.setPixelRatio(targetDpr);
          }
          const wantShadows = adaptiveScale >= 0.85;
          if (appliedShadows !== wantShadows) {
            appliedShadows = wantShadows;
            renderer.shadowMap.enabled = wantShadows;
          }
        }

        dirty = false;
        const t0 = performance.now();
        updateCameraMatrix();
        renderer.render(scene, camera);
        const renderMs = performance.now() - t0;
        lastRenderMs = now;

        // Adaptive quality hysteresis update
        if (gMode === 'auto' && !isSoftwareGl) {
          if (renderMs > 36) {
            slowStreak++;
            fastStreak = 0;
            if (slowStreak >= 18 && adaptiveScale > 0.75) {
              adaptiveScale = 0.75;
              slowStreak = 0;
            }
          } else if (renderMs < 14) {
            fastStreak++;
            slowStreak = 0;
            if (fastStreak >= 45 && adaptiveScale < 1) {
              adaptiveScale = 1;
              fastStreak = 0;
            }
          } else {
            slowStreak = 0;
            fastStreak = 0;
          }
        }

        // Optional hidden debug overlay (?perf=1 or Ctrl+Shift+P)
        if (perfOpenRef.current && perfHudRef.current) {
          const fps = dt > 0 ? Math.round(1 / dt) : 60;
          const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
          const heapMb = mem ? `${(mem.usedJSHeapSize / (1024 * 1024)).toFixed(1)} MB` : 'n/a';
          const info = renderer.info;
          perfHudRef.current.textContent =
            `FPS: ${fps} | Render: ${renderMs.toFixed(1)}ms | Scale: ${adaptiveScale.toFixed(2)} | ` +
            `Calls: ${info.render.calls} | Tris: ${info.render.triangles} | ` +
            `Geo/Tex: ${info.memory.geometries}/${info.memory.textures} | Heap: ${heapMb}`;
        }

        // Sample directly into Precision Magnifier Loupe right after render (zero preserveDrawingBuffer overhead!)
        if (loupe.visible) {
          renderLoupeFromWebGL();
        }
        if (isSoftwareGl) {
          afterDraw(tick);
          return;
        }
      }

      // True render-on-demand: keep running while any animation is active, stop when idle
      if ((animating || dirty) && !disposed && !document.hidden) {
        rafScheduled = true;
        frameId = requestAnimationFrame(tick);
      } else {
        rafScheduled = false;
      }
    };

    let rafScheduled = false;
    let lastRenderMs = 0;
    let adaptiveScale = 1.0;
    let slowStreak = 0;
    let fastStreak = 0;
    let appliedDpr = renderer.getPixelRatio();
    let appliedShadows = renderer.shadowMap.enabled;

    const wakeLoop = () => {
      dirty = true;
      if (!rafScheduled && !disposed && !document.hidden) {
        rafScheduled = true;
        lastTime = performance.now();
        frameId = requestAnimationFrame(tick);
      }
    };

    const onPointerWake = () => wakeLoop();
    canvas.addEventListener('pointerdown', onPointerWake, { passive: true });
    canvas.addEventListener('pointermove', onPointerWake, { passive: true });
    canvas.addEventListener('pointerup', onPointerWake, { passive: true });
    canvas.addEventListener('wheel', onPointerWake, { passive: true });
    canvas.addEventListener('dragover', onPointerWake, { passive: true });
    canvas.addEventListener('drop', onPointerWake, { passive: true });

    const onVisibilityChange = () => {
      if (!document.hidden && !disposed) {
        wakeLoop();
      } else {
        rafScheduled = false;
        cancelAnimationFrame(frameId);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (syncBridgeRef.current) {
      syncBridgeRef.current.wake = wakeLoop;
    }

    wakeLoop();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('pointerdown', onPointerWake);
      canvas.removeEventListener('pointermove', onPointerWake);
      canvas.removeEventListener('pointerup', onPointerWake);
      canvas.removeEventListener('wheel', onPointerWake);
      canvas.removeEventListener('dragover', onPointerWake);
      canvas.removeEventListener('drop', onPointerWake);
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeaveCanvas);
      canvas.removeEventListener('dragover', onDragOver);
      canvas.removeEventListener('dragleave', onDragLeave);
      canvas.removeEventListener('drop', onDrop);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      clearPreviewWire();
      for (const id of [...wireObjects.keys()]) removeWireVisual(id);
      for (const id of [...extraObjects.keys()]) removeExtraVisual(id);
      pinHighlightMat.dispose();
      icTexCache.forEach((t) => t.dispose());
      panelTex.dispose();
      bbTex.dispose();
      segTex.dispose();
      deskTex.dispose();
      deskMat.dispose();
      deskEngraveTex.dispose();
      deskEngraveGeo.dispose();
      deskEngraveMat.dispose();
      glowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      syncBridgeRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {/* Hidden Performance Debug Overlay (?perf=1 or Ctrl+Shift+P) */}
      {perfOpen && (
        <div
          ref={perfHudRef}
          className="pointer-events-none fixed left-3 top-14 z-40 rounded-lg border border-[#2c3442] bg-[#0c0f13]/90 px-2.5 py-1 font-mono text-[11px] text-emerald-300 shadow-lg"
        >
          FPS: —
        </div>
      )}

      {/* Live Drag-and-Drop / Armed Placement Validation Tooltip */}
      <div
        ref={dropHintRef}
        style={{ opacity: 0, pointerEvents: 'none' }}
        className="absolute left-0 top-0 z-30 max-w-[260px] rounded-md border border-emerald-500 bg-[#0d1219]/95 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-200 shadow-lg transition-opacity duration-75"
      />

      {/* Floating Precision Magnifier Loupe Lens (appears above finger/cursor while moving wire!) */}
      <div
        ref={loupeWrapRef}
        style={{
          width: LOUPE_SIZE,
          height: LOUPE_SIZE,
          opacity: 0,
          pointerEvents: 'none',
        }}
        className="absolute left-0 top-0 z-30 overflow-hidden rounded-full border-[3px] border-[#f97316] bg-[#0e1117] shadow-[0_14px_38px_rgba(0,0,0,0.75)] transition-opacity duration-100"
      >
        <canvas
          ref={loupeCanvasRef}
          width={LOUPE_SIZE}
          height={LOUPE_SIZE}
          className="block h-full w-full"
        />
        <div
          ref={loupeLabelRef}
          className="absolute inset-x-2 bottom-2 truncate rounded bg-[#0c1017]/90 px-1.5 py-0.5 text-center font-mono text-[10px] font-semibold text-emerald-400"
        >
          Move over hole…
        </div>
      </div>
    </div>
  );
});

export default TrainerStage3D;
