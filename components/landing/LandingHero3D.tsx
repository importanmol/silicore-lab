'use client';

import React, { useEffect, useRef } from 'react';
import styles from './landing.module.css';
import { subscribeDemoState } from './landing-demo-state';

function markFallback(why: string) {
  const root = document.getElementById('landing-root');
  if (root) {
    root.setAttribute('data-no3d', 'true');
  }
  const c = document.getElementById('scene');
  if (c && c.parentNode) {
    c.parentNode.removeChild(c);
  }
  (window as unknown as { __sceneFail?: string }).__sceneFail = why;
}

function webglOK(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (c.getContext('webgl') || c.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export default function LandingHero3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const conn = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    const lowData = Boolean(
      conn?.saveData || /(^|-)2g/.test(conn?.effectiveType || '')
    );
    const reduce =
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

    if (lowData) {
      markFallback('save-data');
      return;
    }
    if (!webglOK()) {
      markFallback('no-webgl');
      return;
    }

    let disposed = false;
    let cleanupScene: (() => void) | null = null;
    let idleId: number | null = null;

    const start = async () => {
      try {
        const {
          ACESFilmicToneMapping,
          AdditiveBlending,
          BoxGeometry,
          CanvasTexture,
          CatmullRomCurve3,
          CircleGeometry,
          CylinderGeometry,
          DirectionalLight,
          Fog,
          Group,
          HemisphereLight,
          Mesh,
          MeshBasicMaterial,
          MeshStandardMaterial,
          PerspectiveCamera,
          PlaneGeometry,
          PointLight,
          Scene,
          SphereGeometry,
          Sprite,
          SpriteMaterial,
          SRGBColorSpace,
          TubeGeometry,
          Vector3,
          WebGLRenderer,
        } = await import('three');

        if (disposed) return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        const renderer = new WebGLRenderer({
          canvas,
          antialias: (window.devicePixelRatio || 1) < 2,
          alpha: true,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.outputColorSpace = SRGBColorSpace;
        renderer.toneMapping = ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.setClearColor(0x000000, 0);

        const scene = new Scene();
        scene.fog = new Fog(0x0a0d12, 26, 60);
        const cam = new PerspectiveCamera(32, 1, 0.1, 120);
        const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() ?? 1);
        const world = new Group();
        scene.add(world);

        const geometries: Array<{ dispose: () => void }> = [];
        const materials: Array<{ dispose: () => void }> = [];
        const textures: Array<{ dispose: () => void }> = [];

        const trackGeo = <T extends { dispose: () => void }>(g: T): T => {
          geometries.push(g);
          return g;
        };
        const trackMat = <T extends { dispose: () => void }>(m: T): T => {
          materials.push(m);
          return m;
        };

        const ctex = (
          w: number,
          h: number,
          draw: (g: CanvasRenderingContext2D, w: number, h: number) => void
        ) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const g = c.getContext('2d');
          if (g) draw(g, w, h);
          const t = new CanvasTexture(c);
          t.colorSpace = SRGBColorSpace;
          t.anisotropy = aniso;
          textures.push(t);
          return t;
        };

        const V = (a: [number, number, number]) => new Vector3(a[0], a[1], a[2]);
        const mat = (color: number, r?: number, m?: number) =>
          trackMat(
            new MeshStandardMaterial({
              color,
              roughness: r ?? 0.6,
              metalness: m || 0,
            })
          );
        const add = (
          parent: InstanceType<typeof Group>,
          geo: InstanceType<typeof BoxGeometry> | InstanceType<typeof PlaneGeometry> | InstanceType<typeof CylinderGeometry> | InstanceType<typeof CircleGeometry> | InstanceType<typeof SphereGeometry> | InstanceType<typeof TubeGeometry>,
          m: InstanceType<typeof MeshStandardMaterial> | InstanceType<typeof MeshBasicMaterial>,
          x: number,
          y: number,
          z: number
        ) => {
          const o = new Mesh(geo, m);
          o.position.set(x, y, z);
          parent.add(o);
          return o;
        };

        const PITCH = 0.5;
        const X0 = -7.25;
        const TOP = 0.4;
        const cx = (i: number) => X0 + PITCH * i;
        const ROW: Record<string, number> = {
          a: 2.75,
          b: 2.25,
          c: 1.75,
          d: 1.25,
          e: 0.75,
          f: -0.75,
          g: -1.25,
          h: -1.75,
          i: -2.25,
          j: -2.75,
        };
        const RAIL_P = 3.4;
        const RAIL_N = 3.9;

        // Tuned for physical light units in modern Three.js to match r128 brightness
        scene.add(new HemisphereLight(0xb7cbff, 0x0a0d12, 0.85));
        const sun = new DirectionalLight(0xffffff, 2.8);
        sun.position.set(6, 13, 9);
        scene.add(sun);
        const warm = new PointLight(0xf97316, 14, 34, 1.5);
        warm.position.set(-9, 7, 9);
        scene.add(warm);
        const ledLight = new PointLight(0x34d399, 0, 7, 1.5);
        ledLight.position.set(2.5, 1.4, 6.7);
        scene.add(ledLight);

        const sh = ctex(256, 256, (g, w, h) => {
          const r = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
          r.addColorStop(0, 'rgba(0,0,0,.65)');
          r.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = r;
          g.fillRect(0, 0, w, h);
        });
        const shadow = add(
          world,
          trackGeo(new PlaneGeometry(30, 22)),
          trackMat(new MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false })),
          0,
          -0.35,
          1.6
        );
        shadow.rotation.x = -Math.PI / 2;

        const PW = 18.4;
        const PD = 12.6;
        const PZ = 1.6;
        const PS = 80;
        add(world, trackGeo(new BoxGeometry(PW, 0.5, PD)), mat(0x18202d, 0.55, 0.25), 0, -0.25, PZ);
        const panelTex = ctex(PW * PS, PD * PS, (g, w, h) => {
          const zmin = PZ - PD / 2;
          const X = (x: number) => (x + PW / 2) * PS;
          const Z = (z: number) => (z - zmin) * PS;
          g.fillStyle = '#18202d';
          g.fillRect(0, 0, w, h);
          const gr = g.createLinearGradient(0, 0, w, h);
          gr.addColorStop(0, 'rgba(255,255,255,.05)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr;
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#f97316';
          g.lineWidth = 5;
          g.strokeRect(20, 20, w - 40, h - 40);
          g.strokeStyle = 'rgba(255,255,255,.12)';
          g.lineWidth = 2;
          g.strokeRect(34, 34, w - 68, h - 68);
          g.fillStyle = '#e8edf5';
          g.font = '700 34px ui-sans-serif,system-ui,Arial';
          g.textAlign = 'left';
          g.fillText('SILICORE LAB', X(-8.5), Z(-4.15));
          g.fillStyle = '#93a0b3';
          g.font = '500 20px ui-monospace,Menlo,Consolas,monospace';
          g.fillText('DIGITAL TRAINER', X(-5.6), Z(-4.15));
          g.textAlign = 'center';
          g.font = '600 22px ui-monospace,Menlo,Consolas,monospace';
          g.fillStyle = '#cbd5e1';
          g.fillText('INPUT SWITCHES', X(-3.85), Z(7.5));
          g.fillText('OUTPUT LEDs', X(4), Z(7.5));
          g.fillText('POWER', X(-7.2), Z(7.5));
          g.font = '700 26px ui-monospace,Menlo,Consolas,monospace';
          g.fillText('A', X(-4.5), Z(7.05));
          g.fillText('B', X(-3.2), Z(7.05));
          ['O0', 'O1', 'O2', 'O3'].forEach((t, i) => g.fillText(t, X(2.5 + i), Z(7.05)));
          g.fillStyle = '#ef4444';
          g.fillText('+5V', X(-7.6), Z(5.0));
          g.fillStyle = '#e5e7eb';
          g.fillText('GND', X(-6.8), Z(5.0));
          g.strokeStyle = 'rgba(203,213,225,.35)';
          g.lineWidth = 3;
          [-4.5, -3.2, 2.5, 3.5, 4.5, 5.5].forEach((x) => {
            g.beginPath();
            g.moveTo(X(x), Z(5.35));
            g.lineTo(X(x), Z(6.55));
            g.stroke();
          });
          g.strokeStyle = 'rgba(249,115,22,.55)';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(X(-8.6), Z(4.55));
          g.lineTo(X(8.6), Z(4.55));
          g.stroke();
        });
        const panel = add(
          world,
          trackGeo(new PlaneGeometry(PW, PD)),
          trackMat(new MeshBasicMaterial({ map: panelTex, transparent: true })),
          0,
          0.012,
          PZ
        );
        panel.rotation.x = -Math.PI / 2;

        const BW = 16;
        const BD = 8.6;
        add(world, trackGeo(new BoxGeometry(BW, 0.4, BD)), mat(0xece8dc, 0.85, 0), 0, 0.2, 0);
        const bbTex = ctex(BW * 100, BD * 100, (g, w, h) => {
          const X = (x: number) => (x + BW / 2) * 100;
          const Z = (z: number) => (z + BD / 2) * 100;
          g.clearRect(0, 0, w, h);
          g.fillStyle = 'rgba(120,112,92,.35)';
          g.fillRect(X(-7.6), Z(-0.38), X(7.6) - X(-7.6), 0.76 * 100);
          g.fillStyle = '#ef4444';
          g.fillRect(X(-7.5), Z(RAIL_P - 0.38), 15 * 100, 4);
          g.fillStyle = '#3b82f6';
          g.fillRect(X(-7.5), Z(RAIL_N + 0.36), 15 * 100, 4);
          const hole = (x: number, z: number, s: number) => {
            g.fillStyle = '#2b2f38';
            g.fillRect(X(x) - s / 2, Z(z) - s / 2, s, s);
          };
          for (let i = 0; i < 30; i++) {
            for (const k of Object.keys(ROW)) hole(cx(i), ROW[k], 11);
            if (i % 6 !== 5) {
              hole(cx(i), RAIL_P, 11);
              hole(cx(i), RAIL_N, 11);
            }
          }
          g.fillStyle = 'rgba(60,56,44,.8)';
          g.font = '600 17px ui-monospace,Menlo,Consolas,monospace';
          g.textAlign = 'center';
          for (let c = 4; c < 30; c += 5) {
            g.fillText(String(c + 1), X(cx(c)), Z(ROW.a) - 22);
          }
          g.textAlign = 'right';
          ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].forEach((r) =>
            g.fillText(r, X(-7.7), Z(ROW[r]) + 6)
          );
          g.fillStyle = '#ef4444';
          g.font = '700 20px ui-sans-serif,Arial';
          g.fillText('+', X(-7.65), Z(RAIL_P) + 7);
          g.fillStyle = '#3b82f6';
          g.fillText('−', X(-7.65), Z(RAIL_N) + 7);
        });
        const bbTop = add(
          world,
          trackGeo(new PlaneGeometry(BW, BD)),
          trackMat(new MeshBasicMaterial({ map: bbTex, transparent: true })),
          0,
          TOP + 0.002,
          0
        );
        bbTop.rotation.x = -Math.PI / 2;

        const IC = new Group();
        world.add(IC);
        const icX0 = cx(11);
        const icX1 = cx(17);
        const icCx = (icX0 + icX1) / 2;
        add(IC, trackGeo(new BoxGeometry(3.5, 0.34, 1.15)), mat(0x14171c, 0.45, 0.1), icCx, TOP + 0.18 + 0.17, 0);
        const icTex = ctex(700, 230, (g, w, h) => {
          g.fillStyle = '#14171c';
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#e5e7eb';
          g.font = '700 64px ui-monospace,Menlo,Consolas,monospace';
          g.textAlign = 'center';
          g.fillText('74LS32', w / 2 + 10, 100);
          g.fillStyle = '#93a0b3';
          g.font = '500 24px ui-monospace,Menlo,Consolas,monospace';
          g.fillText('QUAD 2-INPUT OR GATE', w / 2 + 10, 150);
          g.fillStyle = '#f97316';
          g.font = '600 20px ui-monospace,Menlo,Consolas,monospace';
          g.fillText('SILICORE', w / 2 + 10, 196);
          g.fillStyle = '#0c0e12';
          g.beginPath();
          g.arc(0, h / 2, 26, -Math.PI / 2, Math.PI / 2);
          g.fill();
          g.fillStyle = '#9aa3b0';
          g.beginPath();
          g.arc(34, h - 34, 9, 0, Math.PI * 2);
          g.fill();
        });
        const icLabel = add(
          IC,
          trackGeo(new PlaneGeometry(3.5, 1.15)),
          trackMat(new MeshBasicMaterial({ map: icTex })),
          icCx,
          TOP + 0.36 + 0.002,
          0
        );
        icLabel.rotation.x = -Math.PI / 2;
        const metal = mat(0xc3cad6, 0.3, 0.9);
        const legGeo = trackGeo(new BoxGeometry(0.11, 0.34, 0.08));
        const shGeo = trackGeo(new BoxGeometry(0.11, 0.05, 0.3));
        for (let p = 1; p <= 14; p++) {
          const col = p <= 7 ? 11 + (p - 1) : 11 + (14 - p);
          const z = p <= 7 ? ROW.e : ROW.f;
          const sgn = p <= 7 ? 1 : -1;
          add(IC, legGeo, metal, cx(col), TOP + 0.17, z);
          add(IC, shGeo, metal, cx(col), TOP + 0.38, z - sgn * 0.12);
        }

        const SZ = 5.3;
        const FZ = 6.7;
        const socketGeo = trackGeo(new CylinderGeometry(0.17, 0.17, 0.14, 20));
        const holeGeo = trackGeo(new CircleGeometry(0.07, 16));
        const blackM = trackMat(new MeshBasicMaterial({ color: 0x050607 }));
        const socket = (x: number, color: number) => {
          add(world, socketGeo, mat(color, 0.35, 0.6), x, 0.07, SZ);
          const h = add(world, holeGeo, blackM, x, 0.145, SZ);
          h.rotation.x = -Math.PI / 2;
        };
        socket(-7.6, 0xef4444);
        socket(-6.8, 0x222831);
        socket(-4.5, 0xaab3c0);
        socket(-3.2, 0xaab3c0);
        socket(2.5, 0xaab3c0);
        const swBaseGeo = trackGeo(new BoxGeometry(0.95, 0.25, 0.95));
        const swBaseMat = mat(0x242c39, 0.5, 0.3);
        [-4.5, -3.2].forEach((x) => add(world, swBaseGeo, swBaseMat, x, 0.125, FZ));

        const leverGeo = trackGeo(new CylinderGeometry(0.07, 0.09, 0.75, 12));
        const knobGeo = trackGeo(new SphereGeometry(0.14, 14, 10));
        const knobMat = mat(0xf3f4f6, 0.3, 0.5);
        const lever = (x: number) => {
          const g = new Group();
          g.position.set(x, 0.25, FZ);
          world.add(g);
          add(g, leverGeo, metal, 0, 0.37, 0);
          add(g, knobGeo, knobMat, 0, 0.76, 0);
          return g;
        };
        const swA = lever(-4.5);
        const swB = lever(-3.2);

        const leds: Array<InstanceType<typeof MeshStandardMaterial>> = [];
        const bezelGeo = trackGeo(new CylinderGeometry(0.34, 0.38, 0.14, 20));
        const bezelMat = mat(0x10151d, 0.5, 0.3);
        const domeGeo = trackGeo(new SphereGeometry(0.27, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2));
        const bodyGeo = trackGeo(new CylinderGeometry(0.27, 0.27, 0.2, 20));
        [0x22c55e, 0xef4444, 0xfacc15, 0x3b82f6].forEach((col, i) => {
          const x = 2.5 + i;
          const g = new Group();
          g.position.set(x, 0, FZ);
          world.add(g);
          add(g, bezelGeo, bezelMat, 0, 0.07, 0);
          const m = trackMat(
            new MeshStandardMaterial({
              color: col,
              roughness: 0.25,
              metalness: 0,
              emissive: col,
              emissiveIntensity: i === 0 ? 0.05 : 0.06,
              transparent: true,
              opacity: 0.92,
            })
          );
          add(g, domeGeo, m, 0, 0.14, 0);
          add(g, bodyGeo, m, 0, 0.24, 0);
          leds.push(m);
        });

        const glowTex = ctex(128, 128, (g) => {
          const r = g.createRadialGradient(64, 64, 2, 64, 64, 62);
          r.addColorStop(0, 'rgba(52,211,153,.95)');
          r.addColorStop(0.35, 'rgba(52,211,153,.35)');
          r.addColorStop(1, 'rgba(52,211,153,0)');
          g.fillStyle = r;
          g.fillRect(0, 0, 128, 128);
        });
        const glow = new Sprite(
          trackMat(
            new SpriteMaterial({
              map: glowTex,
              transparent: true,
              depthWrite: false,
              blending: AdditiveBlending,
              opacity: 0,
            })
          )
        );
        glow.position.set(2.5, 0.7, FZ);
        glow.scale.set(2.4, 2.4, 1);
        world.add(glow);

        interface WireObj {
          curve: InstanceType<typeof CatmullRomCurve3>;
          pulses: Array<{
            mesh: InstanceType<typeof Mesh>;
            mat: InstanceType<typeof MeshBasicMaterial>;
            off: number;
          }>;
          level: number;
          target: number;
        }
        const wires: WireObj[] = [];
        const plugM = mat(0x1a1f29, 0.5, 0.2);
        const plugGeo = trackGeo(new CylinderGeometry(0.1, 0.1, 0.26, 12));
        const pinGeo = trackGeo(new CylinderGeometry(0.03, 0.03, 0.28, 8));
        const pulseGeo = trackGeo(new SphereGeometry(0.11, 12, 10));

        const wire = (
          from: [number, number, number],
          to: [number, number, number],
          color: number,
          lift: number,
          pulseColor: number,
          always: boolean
        ) => {
          const a = V(from);
          const b = V(to);
          const mid = a.clone().lerp(b, 0.5);
          mid.y += lift;
          const p1 = a.clone().lerp(b, 0.2);
          p1.y += lift * 0.85;
          const p2 = a.clone().lerp(b, 0.8);
          p2.y += lift * 0.85;
          const u1 = a.clone();
          u1.y += 0.36;
          const u2 = b.clone();
          u2.y += 0.36;
          const curve = new CatmullRomCurve3([a, u1, p1, mid, p2, u2, b]);
          add(world, trackGeo(new TubeGeometry(curve, 72, 0.065, 8, false)), mat(color, 0.4, 0.05), 0, 0, 0);
          [a, b].forEach((pt) => {
            add(world, plugGeo, plugM, pt.x, pt.y + 0.13, pt.z);
            add(world, pinGeo, metal, pt.x, pt.y - 0.04, pt.z);
          });
          const pulses: WireObj['pulses'] = [];
          for (let i = 0; i < 3; i++) {
            const m = trackMat(
              new MeshBasicMaterial({ color: pulseColor, transparent: true, opacity: 0 })
            );
            const s = add(world, pulseGeo, m, 0, -5, 0);
            pulses.push({ mesh: s, mat: m, off: i / 3 });
          }
          const w: WireObj = { curve, pulses, level: 0, target: always ? 1 : 0 };
          wires.push(w);
          return w;
        };

        wire([-7.6, 0.2, SZ], [-6.25, TOP, RAIL_P], 0xef4444, 1.1, 0xffb4b4, true);
        wire([-6.8, 0.2, SZ], [-5.25, TOP, RAIL_N], 0x20242c, 0.9, 0x9aa3b0, false);
        wire([cx(11), TOP, ROW.g], [-2.75, TOP, RAIL_P], 0xef4444, 1.7, 0xffb4b4, true);
        wire([cx(17), TOP, ROW.d], [cx(17), TOP, RAIL_N], 0x20242c, 0.8, 0x9aa3b0, false);
        const wA = wire([-4.5, 0.2, SZ], [cx(11), TOP, ROW.a], 0x38bdf8, 1.1, 0xe0f6ff, false);
        const wB = wire([-3.2, 0.2, SZ], [cx(12), TOP, ROW.b], 0xfbbf24, 1.3, 0xfff4cc, false);
        const wY = wire([cx(13), TOP, ROW.c], [2.5, 0.2, SZ], 0xfb923c, 1.5, 0xffe2c4, false);

        const st = { a: 0, b: 1, y: 1, la: 0, lb: 1, ly: 1 };
        const unsubDemo = subscribeDemoState((a, b, y) => {
          st.a = a;
          st.b = b;
          st.y = y;
          wA.target = a;
          wB.target = b;
          wY.target = y;
        });

        const POSES = [
          { p: [9.5, 10.5, 15.8], l: [0, 0.2, 1.4] },
          { p: [-4.0, 6.0, 12.6], l: [-3.7, 0.3, 5.9] },
          { p: [-0.4, 5.7, 6.9], l: [-0.3, 0.5, 0.8] },
          { p: [3.4, 5.6, 12.4], l: [3.3, 0.3, 6.0] },
        ];
        const secs = ['hero', 'type', 'build', 'verify'].map((id) => document.getElementById(id));
        const storyEl = document.getElementById('story');
        const tops: number[] = [];
        const hs: number[] = [];
        let storyBottom = 0;
        let vw = 1;
        let vh = 1;

        const measure = () => {
          vw = window.innerWidth;
          vh = window.innerHeight;
          const sy = window.scrollY || window.pageYOffset || 0;
          secs.forEach((s, i) => {
            if (!s) return;
            const r = s.getBoundingClientRect();
            tops[i] = r.top + sy;
            hs[i] = r.height || 1;
          });
          if (storyEl) {
            storyBottom = storyEl.getBoundingClientRect().bottom + sy;
          }
        };

        const secIsHero = () => (window.scrollY || 0) < vh * 0.5;
        const resize = () => {
          measure();
          renderer.setSize(vw, vh, false);
          cam.aspect = vw / vh;
          cam.fov = cam.aspect < 0.8 ? 50 : cam.aspect < 1.2 ? 40 : 32;
          if (vw >= 900) {
            cam.setViewOffset(vw, vh, -vw * 0.21, 0, vw, vh);
          } else {
            cam.setViewOffset(vw, vh, 0, -vh * (secIsHero() ? 0.16 : 0.12), vw, vh);
          }
          cam.updateProjectionMatrix();
        };

        let mx = 0;
        let my = 0;
        const onPointerMove = (e: PointerEvent) => {
          mx = e.clientX / vw - 0.5;
          my = e.clientY / vh - 0.5;
        };
        if (!reduce && window.matchMedia?.('(pointer:fine)')?.matches) {
          window.addEventListener('pointermove', onPointerMove, { passive: true });
        }

        const sm = (t: number) => {
          const c = Math.max(0, Math.min(1, t));
          return c * c * (3 - 2 * c);
        };
        const camP = POSES[0].p.slice();
        const camL = POSES[0].l.slice();
        let fade = 1;

        const pose = () => {
          const sy = window.scrollY || window.pageYOffset || 0;
          const mid = sy + vh * 0.5;
          let i = 0;
          for (let k = 0; k < secs.length; k++) {
            if (mid >= (tops[k] ?? 0)) i = k;
          }
          const f = Math.max(0, Math.min(1, (mid - (tops[i] ?? 0)) / (hs[i] || 1)));
          const j = Math.min(i + 1, POSES.length - 1);
          const e = i === POSES.length - 1 ? 0 : sm((f - 0.35) / 0.65);
          const A = POSES[i];
          const B = POSES[j];
          const p: number[] = [];
          const l: number[] = [];
          for (let n = 0; n < 3; n++) {
            p[n] = A.p[n] + (B.p[n] - A.p[n]) * e;
            l[n] = A.l[n] + (B.l[n] - A.l[n]) * e;
          }
          fade = Math.max(0, Math.min(1, (storyBottom - sy) / (vh * 0.85)));
          return { p, l };
        };

        resize();
        let rz = 0;
        const onResize = () => {
          window.clearTimeout(rz);
          rz = window.setTimeout(resize, 120);
        };
        window.addEventListener('resize', onResize);
        const ro = window.ResizeObserver ? new ResizeObserver(onResize) : null;
        ro?.observe(document.body);

        let last = performance.now();
        let tt = 0;
        let raf = 0;
        let lastOp = -1;
        let mt = 0;

        const damp = (a: number, b: number, k: number, dt: number) =>
          a + (b - a) * (1 - Math.exp(-k * dt));

        const update = (dt: number) => {
          tt += dt;
          const ps = pose();
          for (let n = 0; n < 3; n++) {
            camP[n] = damp(camP[n], ps.p[n], 3.2, dt);
            camL[n] = damp(camL[n], ps.l[n], 3.2, dt);
          }
          cam.position.set(camP[0] + mx * 0.9, camP[1] - my * 0.5, camP[2]);
          cam.lookAt(camL[0], camL[1], camL[2]);
          world.rotation.y = reduce ? 0 : Math.sin(tt * 0.18) * 0.035;
          st.la = damp(st.la, st.a, 14, dt);
          st.lb = damp(st.lb, st.b, 14, dt);
          st.ly = damp(st.ly, st.y, 10, dt);
          swA.rotation.x = 0.62 - 1.24 * st.la;
          swB.rotation.x = 0.62 - 1.24 * st.lb;
          leds[0].emissiveIntensity = 0.05 + 2.3 * st.ly;
          glow.material.opacity = 0.9 * st.ly;
          glow.scale.set(1.6 + 1.2 * st.ly, 1.6 + 1.2 * st.ly, 1);
          ledLight.intensity = 12 * st.ly;

          for (let i = 0; i < wires.length; i++) {
            const w = wires[i];
            w.level = damp(w.level, w.target, 10, dt);
            for (let k = 0; k < 3; k++) {
              const pu = w.pulses[k];
              const t = (tt * 0.42 + pu.off) % 1;
              if (w.level < 0.04) {
                pu.mesh.position.y = -5;
                continue;
              }
              const pt = w.curve.getPoint(t);
              pu.mesh.position.set(pt.x, pt.y, pt.z);
              pu.mat.opacity = w.level * Math.sin(Math.PI * t);
              const sc = 0.55 + 0.6 * w.level;
              pu.mesh.scale.set(sc, sc, sc);
            }
          }
        };

        const frame = (now: number) => {
          if (disposed || document.hidden) {
            raf = 0;
            return;
          }
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          try {
            if (now - mt > 700) {
              mt = now;
              measure();
            }
            update(dt);
            if (fade !== lastOp) {
              canvas.style.opacity = fade.toFixed(3);
              lastOp = fade;
            }
            if (fade > 0.02) {
              renderer.render(scene, cam);
            }
          } catch (err) {
            cancelAnimationFrame(raf);
            raf = 0;
            markFallback('runtime:' + (err instanceof Error ? err.message : String(err)));
            return;
          }
          raf = requestAnimationFrame(frame);
        };

        const resumeLoop = () => {
          if (!disposed && !document.hidden && !raf) {
            last = performance.now();
            raf = requestAnimationFrame(frame);
          }
        };

        const onScroll = () => {
          measure();
          if (fade > 0.02) resumeLoop();
        };
        document.addEventListener('visibilitychange', resumeLoop);
        window.addEventListener('scroll', onScroll, { passive: true });
        raf = requestAnimationFrame(frame);
        (window as unknown as { __scene?: { ready: boolean } }).__scene = { ready: true };

        cleanupScene = () => {
          cancelAnimationFrame(raf);
          raf = 0;
          unsubDemo();
          document.removeEventListener('visibilitychange', resumeLoop);
          window.removeEventListener('scroll', onScroll);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('resize', onResize);
          window.clearTimeout(rz);
          ro?.disconnect();
          geometries.forEach((g) => g.dispose());
          materials.forEach((m) => m.dispose());
          textures.forEach((t) => t.dispose());
          renderer.dispose();
        };
      } catch (err) {
        markFallback('init:' + (err instanceof Error ? err.message : String(err)));
      }
    };

    const ric =
      (window as Window & { requestIdleCallback?: (cb: () => void) => number })
        .requestIdleCallback || ((cb: () => void) => window.setTimeout(cb, 60));
    idleId = ric(() => void start());

    return () => {
      disposed = true;
      if (idleId !== null && 'cancelIdleCallback' in window) {
        (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(
          idleId
        );
      }
      cleanupScene?.();
    };
  }, []);

  return <canvas ref={canvasRef} id="scene" className={styles.scene} aria-hidden="true" />;
}
