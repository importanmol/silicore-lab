'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ComponentEntry } from '@/lib/components/schema';
import { buildComponent3D, type BuiltComponent3D } from './builders';

export interface ComponentPreviewStageProps {
  component: ComponentEntry;
  autoRotate: boolean;
  showPinMarkers: boolean;
  resistorBands: 4 | 5;
  hoveredPinNumber: number | null;
  theme: 'dark' | 'light';
}

function detectSoftwareGl(): boolean {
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

export default function ComponentPreviewStage({
  component,
  autoRotate,
  showPinMarkers,
  resistorBands,
  hoveredPinNumber,
  theme,
}: ComponentPreviewStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const autoRotateRef = useRef(autoRotate);
  const bridgeRef = useRef<{
    loadComponent: (
      comp: ComponentEntry,
      bands: 4 | 5,
      markers: boolean
    ) => void;
    highlightPin: (pin: number | null) => void;
    setTheme: (t: 'dark' | 'light') => void;
    setShowMarkers: (show: boolean) => void;
  } | null>(null);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    bridgeRef.current?.loadComponent(component, resistorBands, showPinMarkers);
  }, [component, resistorBands, showPinMarkers]);

  useEffect(() => {
    bridgeRef.current?.highlightPin(hoveredPinNumber);
  }, [hoveredPinNumber]);

  useEffect(() => {
    bridgeRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    bridgeRef.current?.setShowMarkers(showPinMarkers);
  }, [showPinMarkers]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const initBg = theme === 'dark' ? 0x0e131b : 0xeef2f7;
    scene.background = new THREE.Color(initBg);
    scene.fog = new THREE.FogExp2(initBg, 0.018);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
    const orbit = { theta: 0.65, phi: 0.92, dist: 14 };

    // 3-Point studio lighting
    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x3b312a, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.5);
    keyLight.position.set(10, 18, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -14;
      keyLight.shadow.camera.right = 14;
      keyLight.shadow.camera.top = 14;
      keyLight.shadow.camera.bottom = -14;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    rimLight.position.set(-12, 10, -10);
    scene.add(rimLight);

    // Turntable inspection stage with 2.54 mm breadboard pitch grid
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const plinthMat = new THREE.MeshStandardMaterial({
      color: theme === 'dark' ? 0x1a202c : 0xdbe3ee,
      roughness: 0.68,
      metalness: 0.12,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 0.45, 64), plinthMat);
    plinth.position.set(0, -0.23, 0);
    plinth.receiveShadow = true;
    stageGroup.add(plinth);

    const pitchGrid = new THREE.GridHelper(12, 12, 0xf97316, 0x475569);
    pitchGrid.position.set(0, 0.008, 0);
    stageGroup.add(pitchGrid);

    const modelAnchor = new THREE.Group();
    stageGroup.add(modelAnchor);

    const markersGroup = new THREE.Group();
    modelAnchor.add(markersGroup);

    let activeModel: BuiltComponent3D | null = null;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const clearMarkers = () => {
      while (markersGroup.children.length > 0) {
        const child = markersGroup.children.pop() as THREE.Mesh;
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    };

    const loadComponent = (
      comp: ComponentEntry,
      bands: 4 | 5,
      markersVisible: boolean
    ) => {
      if (activeModel) {
        modelAnchor.remove(activeModel.group);
        activeModel.dispose();
        activeModel = null;
      }
      clearMarkers();

      const built = buildComponent3D(comp, {
        resistorBands: bands,
        energized: true,
        maxAnisotropy: maxAniso,
      });
      activeModel = built;
      modelAnchor.add(built.group);

      // Pin attachment point spheres at Y=0 local coordinates
      for (const p of built.pins) {
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 12, 10),
          new THREE.MeshStandardMaterial({
            color: p.number === 1 ? 0xf97316 : 0x22c55e,
            emissive: p.number === 1 ? 0xf97316 : 0x16a34a,
            emissiveIntensity: 0.6,
            roughness: 0.3,
          })
        );
        sphere.position.copy(p.localPosition);
        markersGroup.add(sphere);
      }
      markersGroup.visible = markersVisible;

      // Auto-fit camera distance based on bounding box
      const box = new THREE.Box3().setFromObject(built.group);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 3.2);
      orbit.dist = THREE.MathUtils.clamp(maxDim * 2.15, 7.5, 28);
    };

    bridgeRef.current = {
      loadComponent,
      highlightPin: (pin) => {
        activeModel?.highlightPin(pin);
      },
      setTheme: (t) => {
        const bg = t === 'dark' ? 0x0e131b : 0xeef2f7;
        scene.background = new THREE.Color(bg);
        scene.fog = new THREE.FogExp2(bg, 0.018);
        plinthMat.color.setHex(t === 'dark' ? 0x1a202c : 0xdbe3ee);
      },
      setShowMarkers: (show) => {
        markersGroup.visible = show;
      },
    };

    // Pointer orbit controls
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      orbit.theta -= dx * 0.01;
      orbit.phi = THREE.MathUtils.clamp(orbit.phi - dy * 0.009, 0.18, 1.48);
    };
    const onUp = (e: PointerEvent) => {
      dragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.dist = THREE.MathUtils.clamp(orbit.dist * Math.exp(e.deltaY * 0.0012), 5.5, 34);
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);
    onResize();

    loadComponent(component, resistorBands, showPinMarkers);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 6);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 75);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (autoRotateRef.current && !dragging && !isSoftwareGl) {
        stageGroup.rotation.y += dt * 0.42;
      }

      const sp = Math.sin(orbit.phi);
      const cp = Math.cos(orbit.phi);
      camera.position.set(
        orbit.dist * sp * Math.sin(orbit.theta),
        1.1 + orbit.dist * cp,
        orbit.dist * sp * Math.cos(orbit.theta)
      );
      camera.lookAt(0, 1.0, 0);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      if (activeModel) activeModel.dispose();
      clearMarkers();
      plinth.geometry.dispose();
      plinthMat.dispose();
      envTex.dispose();
      renderer.dispose();
      bridgeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />;
}
