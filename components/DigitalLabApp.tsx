'use client';
// Copyright (c) 2026 Anmol (https://github.com/importanmol) — All Rights Reserved. See LICENSE.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  Camera,
  Check,
  Cpu,
  Maximize2,
  Minimize2,
  Palette,
  PanelLeft,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlacedVisualExtra } from './TrainerStage3D';
import PartsDrawer from './PartsDrawer';
import AnalysisDrawer from './AnalysisDrawer';
import SpotifyGuidePlayer from './SpotifyGuidePlayer';
import FloatingLabMenu, { type WorkspaceDrawer } from './FloatingLabMenu';
import HeaderMoreMenu from './HeaderMoreMenu';
import PwaManager from './PwaManager';
import type { DoubtContextPayload, DoubtMessage } from './DoubtChatModal';
import { triggerPwaInstall, usePwaState } from '@/lib/pwa-install';
import type { PlacedICLiveStatus } from './library/HoverCard';
import type { LivePinLevel } from './library/PinoutSvg';
import {
  detectAudioSentenceBoundaries,
  getMinActionDurationMs,
  verifyStepNetlistMatch,
} from '@/lib/guide-timeline';

const TrainerStage3D = dynamic(() => import('./TrainerStage3D'), { ssr: false });
const ComponentLibrary = dynamic(() => import('./library/ComponentLibrary'), { ssr: false });
const HoverCard = dynamic(() => import('./library/HoverCard'), { ssr: false });
const ExperimentGuideDrawer = dynamic(() => import('./ExperimentGuideDrawer'), { ssr: false });
const DoubtChatModal = dynamic(() => import('./DoubtChatModal'), { ssr: false });
import type {
  CameraPreset,
  CircuitState,
  ExperimentAction,
  ExperimentPlan,
  ICInstance,
  ICType,
  KitInputs,
  ToolMode,
  WireArchOffset,
  WireColorName,
} from '@/lib/circuit-types';
import {
  LAB_PRESETS,
  buildPresetCircuit,
  createInitialInputs,
  genId,
  icPinNode,
  simulateCircuit,
} from '@/lib/circuit-engine';
import { nodeLabel } from '@/lib/kit-geometry';
import { labSound } from '@/lib/sound';
import {
  BENCH_THEMES,
  DEFAULT_LAB_SETTINGS,
  detectLowEndDevice,
  loadLabSettings,
  saveLabSettings,
  type BenchThemeId,
  type LabSettings,
} from '@/lib/lab-settings';
import {
  getComponentById,
  getComponentByPartNumber,
  type ComponentEntry,
} from '@/lib/components/registry';
import { generateExperimentClient } from '@/lib/ai-lab';
import { askGeminiTTS, GeminiClientError } from '@/lib/gemini-client';
import { getKey, hydrateKeyFromIdb } from '@/lib/key-store';
import {
  getCachedVoiceAudio,
  hashVoiceCacheKey,
  loadCircuitState,
  loadGuideState,
  loadHistorySnapshots,
  loadSettingValue,
  probeIndexedDb,
  putCachedVoiceAudio,
  requestPersistentStorage,
  saveCircuitState,
  saveGuideState,
  saveHistorySnapshots,
  saveSettingValue,
} from '@/lib/lab-db';
import {
  decodeBase64Audio,
  getAvailableSpeechVoices,
  pickHindiVoice,
  splitIntoSentences,
} from '@/lib/voice-engine';
import { latinToDevanagariSpeech } from '@/lib/narration-transliterator';

const WIRE_ID_TO_COLOR: Record<string, WireColorName> = {
  'wire-red': 'red',
  'wire-black': 'black',
  'wire-blue': 'blue',
  'wire-green': 'green',
  'wire-yellow': 'yellow',
  'wire-orange': 'orange',
  'wire-white': 'white',
  'wire-purple': 'purple',
};

const STORAGE_KEY = 'silicore-lab-v2';

function computePlanStateUpToStep(
  expPlan: ExperimentPlan,
  uptoIdx: number
): { circuit: CircuitState; inputs: KitInputs; highlight: string | null } {
  let nextCircuit: CircuitState = { ics: [], wires: [] };
  let nextInputs = createInitialInputs();
  let activeHighlight: string | null = null;

  if (uptoIdx < 0) {
    return { circuit: nextCircuit, inputs: nextInputs, highlight: null };
  }

  const clamped = Math.min(expPlan.steps.length - 1, uptoIdx);
  for (let i = 0; i <= clamped; i++) {
    const step = expPlan.steps[i];
    for (const act of step.actions) {
      if (act.type === 'clear') {
        nextCircuit = { ics: [], wires: [] };
        nextInputs = createInitialInputs();
      } else if (act.type === 'place_ic') {
        nextCircuit = {
          ...nextCircuit,
          ics: [
            ...nextCircuit.ics,
            {
              id: `plan-ic-${i}-${nextCircuit.ics.length}`,
              type: act.icType,
              board: act.board,
              col: act.col,
            },
          ],
        };
      } else if (act.type === 'add_wire') {
        nextCircuit = {
          ...nextCircuit,
          wires: [
            ...nextCircuit.wires,
            {
              id: `plan-w-${i}-${nextCircuit.wires.length}`,
              a: act.a,
              b: act.b,
              color: act.color,
            },
          ],
        };
      } else if (act.type === 'set_switches') {
        const swCopy = nextInputs.sw.slice();
        for (const s of act.switches) swCopy[s.index] = s.value;
        nextInputs = { ...nextInputs, sw: swCopy };
      } else if (act.type === 'highlight_node' && i === clamped) {
        activeHighlight = act.nodeId;
      }
    }
  }

  return { circuit: nextCircuit, inputs: nextInputs, highlight: activeHighlight };
}

export default function DigitalLabApp() {
  const router = useRouter();
  const pwa = usePwaState();
  const [storageReady, setStorageReady] = useState<boolean>(false);
  const [idbUnavailableBanner, setIdbUnavailableBanner] = useState<boolean>(false);
  const [storageQuotaBanner, setStorageQuotaBanner] = useState<string | null>(null);

  // Core circuit & hardware state
  const [circuit, setCircuit] = useState<CircuitState>(() => {
    return buildPresetCircuit(LAB_PRESETS[0]).circuit;
  });
  const [inputs, setInputs] = useState<KitInputs>(() => {
    return buildPresetCircuit(LAB_PRESETS[0]).inputs;
  });
  const [equation, setEquation] = useState<string>(LAB_PRESETS[0].equation);
  const [inputMap, setInputMap] = useState<Record<string, number>>(LAB_PRESETS[0].inputMap);
  const [outputLed, setOutputLed] = useState<number>(LAB_PRESETS[0].outputLed);

  // Interactive workspace controls
  const [tool, setTool] = useState<ToolMode>('wire');
  const [selectedIC, setSelectedIC] = useState<ICType>('7432');
  const [wireColor, setWireColor] = useState<WireColorName>('yellow');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('bench');
  const [cameraTrigger, setCameraTrigger] = useState<number>(0);
  const [activeDrawer, setActiveDrawer] = useState<WorkspaceDrawer>('none');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [highlightNodeId, setHighlightNodeId] = useState<string | null>(null);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(true);
  const [clockRunning, setClockRunning] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fullscreenSupported, setFullscreenSupported] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Undo history
  const [history, setHistory] = useState<CircuitState[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const autoFullscreenAttemptedRef = useRef<boolean>(false);
  const userExitedFullscreenRef = useRef<boolean>(false);

  // Gemini Live Experiment & Spotify-style Hindi TTS Player state
  const [plan, setPlan] = useState<ExperimentPlan | null>(null);
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0);
  const [activeActionText, setActiveActionText] = useState<string | null>(null);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState<boolean>(false);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [audioProgress, setAudioProgress] = useState<number>(0);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [ttsMuted, setTtsMuted] = useState<boolean>(false);

  // AI Doubt Tutor & Lab Settings state
  const [doubtMessages, setDoubtMessages] = useState<DoubtMessage[]>([]);
  const [speakingDoubtText, setSpeakingDoubtText] = useState<string | null>(null);
  const [labSettings, setLabSettings] = useState<LabSettings>(DEFAULT_LAB_SETTINGS);
  const [themeMenuOpen, setThemeMenuOpen] = useState<boolean>(false);

  // Component Library & IC Hover Info Card state
  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [uiTheme, setUiTheme] = useState<'dark' | 'light'>('dark');
  const [armedComponent, setArmedComponent] = useState<ComponentEntry | null>(null);
  const [draggingComponent, setDraggingComponent] = useState<ComponentEntry | null>(null);
  const [placedExtras, setPlacedExtras] = useState<PlacedVisualExtra[]>([]);
  const [hoverCardState, setHoverCardState] = useState<{
    component: ComponentEntry;
    anchor: { x: number; y: number };
    placedIC?: ICInstance | null;
    placedExtra?: PlacedVisualExtra | null;
  } | null>(null);
  const [cardPinned, setCardPinned] = useState<boolean>(false);
  const [hoveredPinNumber, setHoveredPinNumber] = useState<number | null>(null);
  const hoverEnterTimerRef = useRef<number | null>(null);
  const hoverLeaveTimerRef = useRef<number | null>(null);
  const cardPinnedRef = useRef<boolean>(false);
  const hoverCardStateRef = useRef(hoverCardState);

  useEffect(() => {
    cardPinnedRef.current = cardPinned;
  }, [cardPinned]);

  useEffect(() => {
    hoverCardStateRef.current = hoverCardState;
  }, [hoverCardState]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', uiTheme === 'dark');
  }, [uiTheme]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      if (window.innerWidth >= 1024) {
        setLibraryOpen(true);
      }
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (hoverEnterTimerRef.current) window.clearTimeout(hoverEnterTimerRef.current);
      if (hoverLeaveTimerRef.current) window.clearTimeout(hoverLeaveTimerRef.current);
    };
  }, []);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const doubtAudioRef = useRef<HTMLAudioElement | null>(null);
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const webAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const webAudioGainRef = useRef<GainNode | null>(null);
  const webAudioBufferRef = useRef<AudioBuffer | null>(null);
  const webAudioStartTimeRef = useRef<number>(0);
  const webAudioOffsetRef = useRef<number>(0);
  const webAudioPausedRef = useRef<boolean>(false);
  const audioBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const inFlightTtsRef = useRef<Map<string, Promise<AudioBuffer | null>>>(new Map());
  const cloudTtsDisabledUntilRef = useRef<number>(0);
  const quotaNoticeShownRef = useRef<boolean>(false);
  const speechProgressTimerRef = useRef<number | null>(null);
  const advanceTimeoutRef = useRef<number | null>(null);
  const actionTimersRef = useRef<number[]>([]);
  const pendingStepActionsRef = useRef<{
    stepIdx: number;
    actions: ExperimentAction[];
    icCounter: number;
    wireCounter: number;
  } | null>(null);
  const stepNarrationDoneRef = useRef<boolean>(false);
  const stepActionsDoneRef = useRef<boolean>(true);
  const playTokenRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const playStepNarrationRef = useRef<
    ((expPlan: ExperimentPlan, idx: number, autoStart: boolean) => Promise<void>) | null
  >(null);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  // Live deterministic circuit simulation
  const simulation = useMemo(() => {
    return simulateCircuit(circuit, inputs, new Map<string, number>());
  }, [circuit, inputs]);

  // Play short-circuit buzz when a short occurs
  const prevShortRef = useRef<boolean>(false);
  useEffect(() => {
    const hasShort = simulation.warnings.some((w) => w.key === 'short');
    if (hasShort && !prevShortRef.current) {
      labSound.playShortBuzz();
      showToast('Warning: +5V and GND are shorted!');
    }
    prevShortRef.current = hasShort;
  }, [simulation.warnings, showToast]);

  // Restore saved workspace & lab settings from IndexedDB (with localStorage migration) before 3D scene shows
  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      const idbOk = await probeIndexedDb();
      if (!cancelled && !idbOk) {
        setIdbUnavailableBanner(true);
      }
      void requestPersistentStorage();
      void hydrateKeyFromIdb();

      const idbSettings = await loadSettingValue<Partial<LabSettings>>('lab-settings');
      const localSettings = loadLabSettings();
      const mergedSettings: LabSettings = {
        ...DEFAULT_LAB_SETTINGS,
        ...localSettings,
        ...(idbSettings ?? {}),
      };
      if (!cancelled) {
        if (mergedSettings.graphicsMode === 'auto' && detectLowEndDevice()) {
          mergedSettings.graphicsMode = 'low';
          mergedSettings.lowQuality3D = true;
          showToast('Low-end device detected — graphics set to Low (change in Settings).');
        }
        setLabSettings(mergedSettings);
        setPlaybackRate(mergedSettings.defaultPlaybackRate);
        setSfxEnabled(mergedSettings.sfxEnabled);
        labSound.setEnabled(mergedSettings.sfxEnabled);
      }

      const [savedCircuit, savedHistory, savedGuide] = await Promise.all([
        loadCircuitState(),
        loadHistorySnapshots(),
        loadGuideState(),
      ]);

      if (cancelled) return;

      if (savedCircuit?.circuit?.ics && savedCircuit?.circuit?.wires) {
        setCircuit(savedCircuit.circuit);
        if (Array.isArray(savedCircuit.sw) && savedCircuit.sw.length === 16) {
          setInputs((prev) => ({ ...prev, sw: savedCircuit.sw }));
        }
        if (typeof savedCircuit.equation === 'string') setEquation(savedCircuit.equation);
        if (savedCircuit.inputMap) setInputMap(savedCircuit.inputMap);
        if (typeof savedCircuit.outputLed === 'number') setOutputLed(savedCircuit.outputLed);
        if (Array.isArray(savedCircuit.placedExtras)) setPlacedExtras(savedCircuit.placedExtras);
      } else {
        try {
          const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('dl-adtkp-lab-v2');
          if (raw) {
            const saved = JSON.parse(raw);
            if (saved?.circuit?.ics && saved?.circuit?.wires) {
              setCircuit(saved.circuit);
            }
            if (Array.isArray(saved?.sw) && saved.sw.length === 16) {
              setInputs((prev) => ({ ...prev, sw: saved.sw }));
            }
            if (typeof saved?.equation === 'string') setEquation(saved.equation);
            if (saved?.inputMap) setInputMap(saved.inputMap);
            if (typeof saved?.outputLed === 'number') setOutputLed(saved.outputLed);
          }
        } catch {
          // ignore corrupted storage
        }
      }

      if (Array.isArray(savedHistory) && savedHistory.length > 0) {
        setHistory(savedHistory.slice(-30));
      }

      if (savedGuide?.plan) {
        setPlan(savedGuide.plan);
        setCurrentStepIdx(
          Math.max(0, Math.min(savedGuide.plan.steps.length - 1, savedGuide.currentStepIdx || 0))
        );
        if (typeof savedGuide.playbackRate === 'number') {
          setPlaybackRate(savedGuide.playbackRate);
        }
      }

      if (!cancelled) {
        setStorageReady(true);
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const latestPersistRef = useRef({
    circuit,
    sw: inputs.sw,
    equation,
    inputMap,
    outputLed,
    placedExtras,
    history,
    plan,
    currentStepIdx,
    playbackRate,
  });

  useEffect(() => {
    latestPersistRef.current = {
      circuit,
      sw: inputs.sw,
      equation,
      inputMap,
      outputLed,
      placedExtras,
      history,
      plan,
      currentStepIdx,
      playbackRate,
    };
  }, [circuit, inputs.sw, equation, inputMap, outputLed, placedExtras, history, plan, currentStepIdx, playbackRate]);

  const flushPersistNow = useCallback(async () => {
    const snap = latestPersistRef.current;
    const [r1, r2, r3] = await Promise.all([
      saveCircuitState({
        circuit: snap.circuit,
        sw: snap.sw,
        equation: snap.equation,
        inputMap: snap.inputMap,
        outputLed: snap.outputLed,
        placedExtras: snap.placedExtras,
      }),
      saveHistorySnapshots(snap.history.slice(-30)),
      saveGuideState({
        plan: snap.plan,
        currentStepIdx: snap.currentStepIdx,
        playbackRate: snap.playbackRate,
      }),
    ]);
    const quotaErr = [r1, r2, r3].find((r) => r.quotaExceeded);
    if (quotaErr?.error) {
      setStorageQuotaBanner(quotaErr.error);
    }
  }, []);

  // Debounced (~800 ms) IndexedDB autosave + immediate flush on visibilitychange=hidden & pagehide
  useEffect(() => {
    if (!storageReady) return;
    const timer = window.setTimeout(() => {
      void flushPersistNow();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    storageReady,
    circuit,
    inputs.sw,
    equation,
    inputMap,
    outputLed,
    placedExtras,
    history,
    plan,
    currentStepIdx,
    playbackRate,
    flushPersistNow,
  ]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && storageReady) {
        void flushPersistNow();
      }
    };
    const onPageHide = () => {
      if (storageReady) {
        void flushPersistNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [storageReady, flushPersistNow]);

  // Live TTL Clock oscillation (1Hz..10KHz visual/sim steps)
  useEffect(() => {
    if (!clockRunning) return;
    let tickCount = 0;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      tickCount++;
      setInputs((prev) => ({
        ...prev,
        clk: {
          c1: tickCount % 2,
          c10: (tickCount >> 0) & 1,
          c100: (tickCount + 1) & 1,
          c1k: tickCount & 1,
          c10k: (tickCount + 1) & 1,
        },
      }));
    }, 500);
    return () => window.clearInterval(id);
  }, [clockRunning]);

  // Optional Screen Wake Lock while AI Guide is playing
  useEffect(() => {
    if (!isPlaying) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock?.request) {
      void nav.wakeLock
        .request('screen')
        .then((s) => {
          sentinel = s;
        })
        .catch(() => {});
    }
    return () => {
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [isPlaying]);

  // Fullscreen state tracking + automatic full-screen attempt on first interaction
  useEffect(() => {
    setFullscreenSupported(Boolean(document.fullscreenEnabled));
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && autoFullscreenAttemptedRef.current) {
        userExitedFullscreenRef.current = true;
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);

    const tryAutoFs = () => {
      if (autoFullscreenAttemptedRef.current || userExitedFullscreenRef.current) return;
      autoFullscreenAttemptedRef.current = true;
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {
          // Silently ignore if iframe policy restricts fullscreen
        });
      }
    };
    window.addEventListener('pointerdown', tryAutoFs, { once: true, passive: true });

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('pointerdown', tryAutoFs);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      userExitedFullscreenRef.current = false;
      document.documentElement.requestFullscreen?.().catch(() => {
        showToast('Fullscreen is restricted by the embedded preview frame.');
      });
    } else {
      userExitedFullscreenRef.current = true;
      document.exitFullscreen?.().catch(() => {});
    }
  }, [showToast]);

  const pushHistory = useCallback((snapshot: CircuitState) => {
    setHistory((prev) => [...prev.slice(-29), snapshot]);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCircuit(last);
      labSound.playErase();
      return prev.slice(0, -1);
    });
  }, []);

  const handleClearBoard = useCallback(() => {
    pushHistory(circuit);
    setCircuit({ ics: [], wires: [] });
    labSound.playErase();
    showToast('Breadboard cleared.');
  }, [circuit, pushHistory, showToast]);

  // Hardware interaction handlers
  const handleToggleSwitch = useCallback((index: number) => {
    setInputs((prev) => {
      const nextSw = prev.sw.slice();
      const newVal = nextSw[index] ? 0 : 1;
      nextSw[index] = newVal;
      labSound.playSwitchClick(newVal === 1);
      return { ...prev, sw: nextSw };
    });
  }, []);

  const handleSetPulser = useCallback((pulser: 'p1' | 'p2', pressed: boolean) => {
    labSound.playPulser(pressed);
    setInputs((prev) => ({ ...prev, [pulser]: pressed ? 1 : 0 }));
  }, []);

  const handleApplySwitchState = useCallback((updates: { index: number; value: 0 | 1 }[]) => {
    setInputs((prev) => {
      const nextSw = prev.sw.slice();
      for (const u of updates) nextSw[u.index] = u.value;
      return { ...prev, sw: nextSw };
    });
    labSound.playSwitchClick(true);
  }, []);

  const handlePlaceIC = useCallback(
    (type: ICType, board: 0 | 1, col: number) => {
      pushHistory(circuit);
      setCircuit((prev) => ({
        ...prev,
        ics: [...prev.ics, { id: genId('ic'), type, board, col }],
      }));
      labSound.playICPlace();
      showToast(`Placed ${type} on BB${board + 1} Col ${col + 1} (Pin 1 at bottom-left).`);
    },
    [circuit, pushHistory, showToast]
  );

  const handleAddWire = useCallback(
    (a: string, b: string, color: WireColorName) => {
      pushHistory(circuit);
      setCircuit((prev) => ({
        ...prev,
        wires: [...prev.wires, { id: genId('w'), a, b, color }],
      }));
      labSound.playWirePlug();
    },
    [circuit, pushHistory]
  );

  const handleMoveWireEndpoint = useCallback(
    (wireId: string, end: 'a' | 'b', newNodeId: string) => {
      pushHistory(circuit);
      setCircuit((prev) => ({
        ...prev,
        wires: prev.wires.map((w) =>
          w.id === wireId ? { ...w, [end]: newNodeId, archOffset: undefined } : w
        ),
      }));
      labSound.playWirePlug();
      showToast('Wire shifted to new hole without erasing.');
    },
    [circuit, pushHistory, showToast]
  );

  const handleUpdateWireArch = useCallback((wireId: string, archOffset: WireArchOffset) => {
    setCircuit((prev) => ({
      ...prev,
      wires: prev.wires.map((w) => (w.id === wireId ? { ...w, archOffset } : w)),
    }));
  }, []);

  const handleEraseWire = useCallback(
    (wireId: string) => {
      pushHistory(circuit);
      setCircuit((prev) => ({
        ...prev,
        wires: prev.wires.filter((w) => w.id !== wireId),
      }));
      labSound.playErase();
    },
    [circuit, pushHistory]
  );

  const handleEraseIC = useCallback(
    (icId: string) => {
      pushHistory(circuit);
      setCircuit((prev) => ({
        ...prev,
        ics: prev.ics.filter((ic) => ic.id !== icId),
      }));
      labSound.playErase();
    },
    [circuit, pushHistory]
  );

  const handleEraseExtra = useCallback((extraId: string) => {
    setPlacedExtras((prev) => prev.filter((ex) => ex.id !== extraId));
    labSound.playErase();
  }, []);

  // Component Library integration hooks (onArmComponent, onPlace, onHoverComponent)
  const handleArmComponent = useCallback(
    (component: ComponentEntry) => {
      setArmedComponent(component);
      if (component.kind === 'wire') {
        const c = WIRE_ID_TO_COLOR[component.id] ?? 'yellow';
        setWireColor(c);
        setTool('wire');
        showToast(`Armed ${component.shortName} wire — click two holes to connect.`);
        return;
      }
      if (component.simICType) {
        setSelectedIC(component.simICType);
        setTool('ic');
        showToast(`Armed ${component.partNumber} (${component.shortName}) — click breadboard trench to place.`);
        return;
      }
      setTool('ic');
      showToast(`Armed ${component.partNumber} (${component.shortName}) — click breadboard to place.`);
    },
    [showToast]
  );

  const handlePlaceComponentFromLibrary = useCallback(
    (
      component: ComponentEntry,
      placement: { board: 0 | 1; col: number; worldX: number; worldZ: number }
    ) => {
      if (component.kind === 'wire') {
        const c = WIRE_ID_TO_COLOR[component.id] ?? 'yellow';
        setWireColor(c);
        setTool('wire');
        showToast(`Wire tool armed (${component.shortName}) — click two holes to route.`);
        return;
      }
      if (component.simICType) {
        handlePlaceIC(component.simICType, placement.board, placement.col);
        return;
      }
      setPlacedExtras((prev) => [
        ...prev,
        {
          id: genId('ext'),
          componentId: component.id,
          board: placement.board,
          col: placement.col,
          worldX: placement.worldX,
          worldZ: placement.worldZ,
        },
      ]);
      labSound.playICPlace();
      showToast(
        `Placed ${component.partNumber} (${component.shortName}) on BB${placement.board + 1} Col ${placement.col + 1}.`
      );
    },
    [handlePlaceIC, showToast]
  );

  const scheduleHoverShow = useCallback(
    (
      next: {
        component: ComponentEntry;
        anchor: { x: number; y: number };
        placedIC?: ICInstance | null;
        placedExtra?: PlacedVisualExtra | null;
      } | null
    ) => {
      if (cardPinnedRef.current) return;

      if (!next) {
        if (hoverEnterTimerRef.current) {
          window.clearTimeout(hoverEnterTimerRef.current);
          hoverEnterTimerRef.current = null;
        }
        if (!hoverLeaveTimerRef.current) {
          hoverLeaveTimerRef.current = window.setTimeout(() => {
            hoverLeaveTimerRef.current = null;
            if (!cardPinnedRef.current) {
              setHoverCardState(null);
              setHoveredPinNumber(null);
            }
          }, 150);
        }
        return;
      }

      if (hoverLeaveTimerRef.current) {
        window.clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }

      // If card is already showing this exact target, update anchor smoothly without delay
      const cur = hoverCardStateRef.current;
      if (
        cur &&
        cur.component.id === next.component.id &&
        cur.placedIC?.id === next.placedIC?.id &&
        cur.placedExtra?.id === next.placedExtra?.id
      ) {
        setHoverCardState(next);
        return;
      }

      if (hoverEnterTimerRef.current) {
        window.clearTimeout(hoverEnterTimerRef.current);
      }
      hoverEnterTimerRef.current = window.setTimeout(() => {
        hoverEnterTimerRef.current = null;
        if (!cardPinnedRef.current) {
          setHoverCardState(next);
          setHoveredPinNumber(null);
        }
      }, 120);
    },
    []
  );

  const handleHoverLibraryComponent = useCallback(
    (component: ComponentEntry | null, anchor: { x: number; y: number } | null) => {
      if (!component || !anchor) {
        scheduleHoverShow(null);
        return;
      }
      scheduleHoverShow({ component, anchor, placedIC: null, placedExtra: null });
    },
    [scheduleHoverShow]
  );

  const handleHoverPlacedComponent = useCallback(
    (
      target: { kind: 'ic'; ic: ICInstance } | { kind: 'extra'; extra: PlacedVisualExtra } | null,
      anchor: { x: number; y: number } | null
    ) => {
      if (!target || !anchor) {
        scheduleHoverShow(null);
        return;
      }
      if (target.kind === 'ic') {
        const comp = getComponentByPartNumber(target.ic.type);
        if (!comp) return;
        scheduleHoverShow({ component: comp, anchor, placedIC: target.ic, placedExtra: null });
      } else {
        const comp = getComponentById(target.extra.componentId);
        if (!comp) return;
        scheduleHoverShow({ component: comp, anchor, placedIC: null, placedExtra: target.extra });
      }
    },
    [scheduleHoverShow]
  );

  const liveHoverStatus = useMemo<PlacedICLiveStatus | null>(() => {
    const ic = hoverCardState?.placedIC;
    const comp = hoverCardState?.component;
    if (!ic || !comp) return null;

    const pinLevels: Record<number, LivePinLevel> = {};
    const floatingInputPins: number[] = [];
    let vccPinNumber: number | null = null;
    let gndPinNumber: number | null = null;
    let vccOk = false;
    let gndOk = false;

    for (const pin of comp.pins) {
      const nodeId = icPinNode(ic, pin.number);
      const val = simulation.netValue(nodeId);
      const lvl: LivePinLevel = val === 1 ? 'HIGH' : val === 0 ? 'LOW' : 'FLOAT';
      pinLevels[pin.number] = lvl;

      if (pin.type === 'vcc') {
        vccPinNumber = pin.number;
        vccOk = val === 1;
      } else if (pin.type === 'gnd') {
        gndPinNumber = pin.number;
        gndOk = val === 0;
      } else if (pin.type === 'input' && lvl === 'FLOAT') {
        floatingInputPins.push(pin.number);
      }
    }

    return {
      icInstanceId: ic.id,
      boardLabel: `BB${ic.board + 1} Col ${ic.col + 1}`,
      powered: vccOk && gndOk,
      vccPinNumber,
      gndPinNumber,
      vccOk,
      gndOk,
      pinLevels,
      floatingInputPins,
    };
  }, [hoverCardState, simulation]);

  const highlightedPinTarget = useMemo(() => {
    if (hoveredPinNumber === null || !hoverCardState) return null;
    const targetId = hoverCardState.placedIC?.id ?? hoverCardState.placedExtra?.id;
    if (!targetId) return null;
    return { targetId, pinNumber: hoveredPinNumber };
  }, [hoverCardState, hoveredPinNumber]);

  const handleLoadPreset = useCallback(
    (presetId: string) => {
      const preset = LAB_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      pushHistory(circuit);
      const built = buildPresetCircuit(preset);
      setCircuit(built.circuit);
      setInputs(built.inputs);
      setEquation(preset.equation);
      setInputMap(preset.inputMap);
      setOutputLed(preset.outputLed);
      setCameraPreset('breadboard');
      setCameraTrigger((t) => t + 1);
      labSound.playICPlace();
      showToast(`Loaded: ${preset.name}`);
    },
    [circuit, pushHistory, showToast]
  );

  // ---------------- Realistic Slow-Paced Live Experiment Playback Engine ----------------
  const clearActionTimers = useCallback(() => {
    for (const id of actionTimersRef.current) {
      globalThis.clearTimeout(id);
    }
    actionTimersRef.current = [];
  }, []);

  const stopDoubtAudio = useCallback(() => {
    if (doubtAudioRef.current) {
      doubtAudioRef.current.pause();
      doubtAudioRef.current.onended = null;
    }
    setSpeakingDoubtText(null);
  }, []);

  const stopWebAudio = useCallback(() => {
    if (webAudioSourceRef.current) {
      try {
        webAudioSourceRef.current.onended = null;
        webAudioSourceRef.current.stop();
        webAudioSourceRef.current.disconnect();
      } catch {
        // ignore already stopped
      }
      webAudioSourceRef.current = null;
    }
    webAudioPausedRef.current = false;
    webAudioOffsetRef.current = 0;
  }, []);

  const stopCurrentAudio = useCallback(() => {
    clearActionTimers();
    if (speechProgressTimerRef.current) {
      globalThis.clearInterval(speechProgressTimerRef.current);
      speechProgressTimerRef.current = null;
    }
    if (advanceTimeoutRef.current) {
      globalThis.clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }
    stopWebAudio();
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.onended = null;
      audioElRef.current.ontimeupdate = null;
    }
    if (typeof globalThis !== 'undefined' && 'speechSynthesis' in globalThis) {
      globalThis.speechSynthesis.cancel();
    }
  }, [clearActionTimers, stopWebAudio]);

  const circuitRef = useRef(circuit);
  circuitRef.current = circuit;

  const tryScheduleNextStep = useCallback(
    (expPlan: ExperimentPlan, idx: number, token: number) => {
      if (playTokenRef.current !== token) return;
      if (!stepNarrationDoneRef.current || !stepActionsDoneRef.current) return;

      setAudioProgress(1);
      const holdMs = Math.round(1000 / Math.max(0.5, playbackRate));
      advanceTimeoutRef.current = globalThis.setTimeout(() => {
        if (playTokenRef.current !== token || !isPlayingRef.current) return;

        // R4: Verify real board netlist matches compiled expected partial netlist after every step
        const step = expPlan.steps[idx];
        const r4 = verifyStepNetlistMatch(circuitRef.current, step?.expectedNetlistHash);
        if (!r4.ok) {
          setIsPlaying(false);
          isPlayingRef.current = false;
          const msg = `Step ${idx + 1} netlist mismatch detected — paused for safety.`;
          setGuideError(msg);
          showToast(msg);
          return;
        }

        if (labSettings.pauseAfterEveryStep) {
          setIsPlaying(false);
          isPlayingRef.current = false;
          setActiveActionText('Step complete — tap Next to continue');
          return;
        }

        if (idx < expPlan.steps.length - 1) {
          playStepNarrationRef.current?.(expPlan, idx + 1, true);
        } else {
          setIsPlaying(false);
          isPlayingRef.current = false;
          setHighlightNodeId(null);
          setActiveActionText('Circuit complete — toggle switches to verify');
          labSound.playSuccessChime();
          showToast('Experiment guide completed! Try toggling switches or ask a doubt.');
        }
      }, holdMs) as unknown as number;
    },
    [labSettings.pauseAfterEveryStep, playbackRate, showToast]
  );

  const executeSingleStepAction = useCallback(
    (
      expPlan: ExperimentPlan,
      stepIdx: number,
      actions: ExperimentAction[],
      startIcCount: number,
      startWireCount: number,
      token: number
    ) => {
      clearActionTimers();
      const act = actions[0];
      if (!act) {
        pendingStepActionsRef.current = null;
        stepActionsDoneRef.current = true;
        tryScheduleNextStep(expPlan, stepIdx, token);
        return;
      }

      stepActionsDoneRef.current = false;
      pendingStepActionsRef.current = {
        stepIdx,
        actions: [act],
        icCounter: startIcCount,
        wireCounter: startWireCount,
      };

      const minAnimMs = getMinActionDurationMs(act, playbackRate);

      // Start action within 120ms (<= 300ms) of voice cue starting
      const startTimerId = globalThis.setTimeout(() => {
        if (playTokenRef.current !== token || !isPlayingRef.current) return;

        // R2 Virtual Hand: invoke the exact same manual handlers used by user interactions
        if (act.type === 'clear') {
          setCircuit({ ics: [], wires: [] });
          setInputs(createInitialInputs());
          setActiveActionText('Clearing breadboard for fresh experiment');
          labSound.playErase();
        } else if (act.type === 'place_ic') {
          handlePlaceIC(act.icType, act.board, act.col);
          setHighlightNodeId(`bb:${act.board}:b:${act.col}`);
          setActiveActionText(`Inserting ${act.icType} IC on BB${act.board + 1} Col ${act.col + 1}`);
        } else if (act.type === 'add_wire') {
          handleAddWire(act.a, act.b, act.color);
          setHighlightNodeId(act.b);
          setActiveActionText(
            `Routing ${act.color} wire: ${nodeLabel(act.a)} → ${nodeLabel(act.b)}`
          );
        } else if (act.type === 'set_switches') {
          handleApplySwitchState(act.switches);
          const summary = act.switches.map((s) => `I${s.index}=${s.value}`).join(', ');
          if (act.switches.length > 0) {
            setHighlightNodeId(`sw:${act.switches[0].index}`);
          }
          setActiveActionText(`Setting input switches: ${summary}`);
        } else if (act.type === 'highlight_node') {
          setHighlightNodeId(act.nodeId);
          setActiveActionText(`Checking node: ${nodeLabel(act.nodeId)}`);
        }

        pendingStepActionsRef.current = null;

        const doneTimerId = globalThis.setTimeout(() => {
          if (playTokenRef.current !== token) return;
          stepActionsDoneRef.current = true;
          tryScheduleNextStep(expPlan, stepIdx, token);
        }, minAnimMs) as unknown as number;
        actionTimersRef.current.push(doneTimerId);
      }, 120) as unknown as number;

      actionTimersRef.current.push(startTimerId);
    },
    [
      clearActionTimers,
      handleAddWire,
      handleApplySwitchState,
      handlePlaceIC,
      playbackRate,
      tryScheduleNextStep,
    ]
  );

  const getOrCreateAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!webAudioCtxRef.current) {
      webAudioCtxRef.current = new AudioCtx();
    }
    if (webAudioCtxRef.current.state === 'suspended') {
      void webAudioCtxRef.current.resume().catch(() => {});
    }
    return webAudioCtxRef.current;
  }, []);

  const fetchTtsBuffer = useCallback(
    async (text: string): Promise<AudioBuffer | null> => {
      if (labSettings.voiceEngine !== 'auto') {
        return null;
      }
      if (!getKey()) {
        return null;
      }

      const ttsModelId = 'gemini-3.8-flash-lite-tts';
      const memKey = `${labSettings.geminiVoiceName}:${text}`;
      const cached = audioBufferCacheRef.current.get(memKey);
      if (cached) return cached;

      const ctx = getOrCreateAudioContext();
      if (!ctx) return null;

      // Check persistent IndexedDB voice cache first so replays/rewinds spend 0 quota
      const idbKey = hashVoiceCacheKey(text, labSettings.geminiVoiceName, ttsModelId);
      const idbCached = await getCachedVoiceAudio(idbKey);
      if (idbCached?.audioBase64) {
        try {
          const decoded = await decodeBase64Audio(ctx, idbCached.audioBase64, idbCached.mimeType);
          audioBufferCacheRef.current.set(memKey, decoded);
          return decoded;
        } catch {
          // ignore corrupted cache entry
        }
      }

      if (Date.now() < cloudTtsDisabledUntilRef.current) {
        return null;
      }

      const existing = inFlightTtsRef.current.get(memKey);
      if (existing) return existing;

      const promise = (async () => {
        try {
          const res = await askGeminiTTS({
            text,
            voiceName: labSettings.geminiVoiceName,
          });
          const buffer = await decodeBase64Audio(ctx, res.audioBase64, res.mimeType);
          audioBufferCacheRef.current.set(memKey, buffer);
          const persistKey = hashVoiceCacheKey(text, labSettings.geminiVoiceName, res.model);
          void putCachedVoiceAudio(persistKey, res.audioBase64, res.mimeType);
          if (persistKey !== idbKey) {
            void putCachedVoiceAudio(idbKey, res.audioBase64, res.mimeType);
          }
          return buffer;
        } catch (err) {
          if (err instanceof GeminiClientError && (err.code === 'quota' || err.code === 'rate_limited')) {
            cloudTtsDisabledUntilRef.current = Date.now() + 10 * 60 * 1000;
          }
          if (!quotaNoticeShownRef.current) {
            quotaNoticeShownRef.current = true;
            const reason = err instanceof Error ? err.message : 'Gemini voice unavailable';
            showToast(`Falling back to device Hindi voice: ${reason}`);
          }
          return null;
        } finally {
          inFlightTtsRef.current.delete(memKey);
        }
      })();

      inFlightTtsRef.current.set(memKey, promise);
      return promise;
    },
    [getOrCreateAudioContext, labSettings.geminiVoiceName, labSettings.voiceEngine, showToast]
  );

  const playWebAudioBuffer = useCallback(
    (
      buffer: AudioBuffer,
      offsetSec: number,
      token: number,
      sentenceTexts: string[],
      onDone: () => void
    ) => {
      const ctx = getOrCreateAudioContext();
      if (!ctx) {
        onDone();
        return;
      }
      stopWebAudio();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = playbackRate;

      const gain = ctx.createGain();
      gain.gain.value = ttsMuted ? 0 : 1;

      source.connect(gain);
      gain.connect(ctx.destination);

      webAudioBufferRef.current = buffer;
      webAudioSourceRef.current = source;
      webAudioGainRef.current = gain;
      webAudioOffsetRef.current = Math.max(0, Math.min(buffer.duration, offsetSec));
      webAudioStartTimeRef.current = ctx.currentTime;
      webAudioPausedRef.current = false;

      const boundaries = detectAudioSentenceBoundaries(
        buffer.numberOfChannels > 0 ? buffer.getChannelData(0) : new Float32Array(0),
        buffer.sampleRate,
        buffer.duration,
        sentenceTexts
      );

      if (speechProgressTimerRef.current) {
        globalThis.clearInterval(speechProgressTimerRef.current);
      }
      speechProgressTimerRef.current = globalThis.setInterval(() => {
        if (playTokenRef.current !== token || !isPlayingRef.current || webAudioPausedRef.current) {
          return;
        }
        const elapsed =
          webAudioOffsetRef.current + (ctx.currentTime - webAudioStartTimeRef.current) * playbackRate;
        const pct = Math.min(0.98, elapsed / Math.max(0.1, buffer.duration));
        setAudioProgress(pct);
        if (boundaries.length > 1) {
          const sIdx = boundaries.findIndex((endSec) => elapsed < endSec);
          setActiveSentenceIdx(sIdx === -1 ? boundaries.length - 1 : sIdx);
        }
      }, 100) as unknown as number;

      source.onended = () => {
        if (webAudioPausedRef.current || playTokenRef.current !== token) return;
        webAudioSourceRef.current = null;
        onDone();
      };

      source.start(0, webAudioOffsetRef.current);
    },
    [getOrCreateAudioContext, playbackRate, stopWebAudio, ttsMuted]
  );

  const playStepNarration = useCallback(
    async (expPlan: ExperimentPlan, idx: number, autoStart: boolean) => {
      const token = ++playTokenRef.current;
      stopCurrentAudio();
      stopDoubtAudio();
      setCurrentStepIdx(idx);
      setAudioProgress(0);
      setActiveSentenceIdx(0);
      setActiveActionText(null);
      setGuideError(null);

      const step = expPlan.steps[idx];
      if (!step) return;

      const captionSentences =
        step.narrationPairs && step.narrationPairs.length > 0
          ? step.narrationPairs.map((p) => p.caption)
          : splitIntoSentences(step.narrationCaption || step.narrationHindi);
      const speechSentences =
        step.narrationPairs && step.narrationPairs.length > 0
          ? step.narrationPairs.map((p) => p.speech)
          : splitIntoSentences(step.narrationHindi);
      const speechText = speechSentences.join(' ') || step.narrationHindi;

      setCameraPreset(step.cameraFocus || 'breadboard');
      setCameraTrigger((t) => t + 1);

      if (!autoStart) {
        const snap = computePlanStateUpToStep(expPlan, idx);
        setCircuit(snap.circuit);
        setInputs(snap.inputs);
        setHighlightNodeId(snap.highlight);
        pendingStepActionsRef.current = null;
        stepActionsDoneRef.current = true;
        stepNarrationDoneRef.current = true;
        setIsPlaying(false);
        isPlayingRef.current = false;
        return;
      }

      const priorSnap = computePlanStateUpToStep(expPlan, idx - 1);
      setCircuit(priorSnap.circuit);
      setInputs(priorSnap.inputs);
      setHighlightNodeId(priorSnap.highlight);

      stepNarrationDoneRef.current = false;
      stepActionsDoneRef.current = step.actions.length === 0;
      setIsPlaying(true);
      isPlayingRef.current = true;
      setIsLoadingAudio(true);

      // Single audio-clock timeline: wait for voice buffer before starting the board action
      const audioBuffer = await fetchTtsBuffer(speechText);
      if (playTokenRef.current !== token) return;
      setIsLoadingAudio(false);

      let finishedOnce = false;
      const handleNarrationFinished = () => {
        if (finishedOnce || playTokenRef.current !== token) return;
        finishedOnce = true;
        if (speechProgressTimerRef.current) {
          globalThis.clearInterval(speechProgressTimerRef.current);
          speechProgressTimerRef.current = null;
        }
        stepNarrationDoneRef.current = true;
        tryScheduleNextStep(expPlan, idx, token);
      };

      const startSingleActionNow = () => {
        executeSingleStepAction(
          expPlan,
          idx,
          step.actions,
          priorSnap.circuit.ics.length,
          priorSnap.circuit.wires.length,
          token
        );
      };

      if (audioBuffer) {
        if (isPlayingRef.current) {
          startSingleActionNow();
          playWebAudioBuffer(audioBuffer, 0, token, captionSentences, handleNarrationFinished);
          // Prefetch next step's audio during idle while current step plays
          const nextStep = expPlan.steps[idx + 1];
          if (nextStep) {
            const nextSpeech =
              nextStep.narrationPairs && nextStep.narrationPairs.length > 0
                ? nextStep.narrationPairs.map((p) => p.speech).join(' ')
                : nextStep.narrationHindi;
            if (nextSpeech) {
              const ric =
                (window as Window & { requestIdleCallback?: (cb: () => void) => number })
                  .requestIdleCallback || ((cb: () => void) => window.setTimeout(cb, 250));
              ric(() => {
                if (playTokenRef.current === token) {
                  void fetchTtsBuffer(nextSpeech);
                }
              });
            }
          }
        }
      } else if (typeof globalThis !== 'undefined' && 'speechSynthesis' in globalThis) {
        const synth = globalThis.speechSynthesis;
        const voices = getAvailableSpeechVoices();
        const hindiVoice = pickHindiVoice(voices, labSettings.speechVoiceURI);

        const estDurationMs = Math.max(
          2800,
          Math.round((speechText.length * 72) / Math.max(0.75, playbackRate))
        );
        const startedAt = Date.now();
        speechProgressTimerRef.current = globalThis.setInterval(() => {
          if (playTokenRef.current !== token || !isPlayingRef.current) return;
          const pct = Math.min(0.95, (Date.now() - startedAt) / estDurationMs);
          setAudioProgress(pct);
        }, 120) as unknown as number;

        advanceTimeoutRef.current = globalThis.setTimeout(
          handleNarrationFinished,
          estDurationMs + 3200
        ) as unknown as number;

        if (isPlayingRef.current && speechSentences.length > 0) {
          let actionCued = false;
          speechSentences.forEach((sentence, sIdx) => {
            const utter = new SpeechSynthesisUtterance(sentence);
            utter.lang = 'hi-IN';
            if (hindiVoice) utter.voice = hindiVoice;
            utter.rate = playbackRate;
            utter.pitch = labSettings.speechPitch;
            utter.volume = ttsMuted ? 0 : 1;
            utter.onstart = () => {
              if (playTokenRef.current === token) {
                setActiveSentenceIdx(sIdx);
                if (!actionCued) {
                  actionCued = true;
                  startSingleActionNow();
                }
              }
            };
            if (sIdx === speechSentences.length - 1) {
              utter.onend = handleNarrationFinished;
              utter.onerror = handleNarrationFinished;
            }
            synth.speak(utter);
          });
          // Fallback if browser speechSynthesis never fires onstart within 250ms
          const fallbackCue = globalThis.setTimeout(() => {
            if (!actionCued && playTokenRef.current === token && isPlayingRef.current) {
              actionCued = true;
              startSingleActionNow();
            }
          }, 250) as unknown as number;
          actionTimersRef.current.push(fallbackCue);
        } else {
          startSingleActionNow();
          handleNarrationFinished();
        }
      } else {
        startSingleActionNow();
        advanceTimeoutRef.current = globalThis.setTimeout(
          handleNarrationFinished,
          3600
        ) as unknown as number;
      }
    },
    [
      executeSingleStepAction,
      fetchTtsBuffer,
      labSettings.speechPitch,
      labSettings.speechVoiceURI,
      playWebAudioBuffer,
      playbackRate,
      stopCurrentAudio,
      stopDoubtAudio,
      tryScheduleNextStep,
      ttsMuted,
    ]
  );

  useEffect(() => {
    playStepNarrationRef.current = playStepNarration;
  }, [playStepNarration]);

  // Sync live playbackRate & mute to active Web Audio / HTMLAudioElement
  useEffect(() => {
    if (webAudioSourceRef.current) {
      webAudioSourceRef.current.playbackRate.value = playbackRate;
    }
    if (webAudioGainRef.current) {
      webAudioGainRef.current.gain.value = ttsMuted ? 0 : 1;
    }
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackRate;
      audioElRef.current.muted = ttsMuted;
    }
  }, [playbackRate, ttsMuted]);

  // Clean up audio resources on unmount
  useEffect(() => {
    const cache = audioBufferCacheRef.current;
    return () => {
      stopCurrentAudio();
      stopDoubtAudio();
      cache.clear();
      if (webAudioCtxRef.current) {
        void webAudioCtxRef.current.close().catch(() => {});
        webAudioCtxRef.current = null;
      }
    };
  }, [stopCurrentAudio, stopDoubtAudio]);

  const pauseLiveAssembly = useCallback(() => {
    setIsPlaying(false);
    isPlayingRef.current = false;
    clearActionTimers();
    if (speechProgressTimerRef.current) {
      globalThis.clearInterval(speechProgressTimerRef.current);
      speechProgressTimerRef.current = null;
    }
    if (advanceTimeoutRef.current) {
      globalThis.clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }
    if (webAudioSourceRef.current && webAudioCtxRef.current) {
      const elapsed =
        webAudioOffsetRef.current +
        (webAudioCtxRef.current.currentTime - webAudioStartTimeRef.current) * playbackRate;
      webAudioOffsetRef.current = elapsed;
      webAudioPausedRef.current = true;
      try {
        webAudioSourceRef.current.onended = null;
        webAudioSourceRef.current.stop();
        webAudioSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      webAudioSourceRef.current = null;
    }
    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.pause();
    }
    if (typeof globalThis !== 'undefined' && 'speechSynthesis' in globalThis) {
      globalThis.speechSynthesis.pause();
    }
  }, [clearActionTimers, playbackRate]);

  const resumeLiveAssembly = useCallback(() => {
    if (!plan) return;
    stopDoubtAudio();
    const token = playTokenRef.current;
    const pending = pendingStepActionsRef.current;

    if (
      webAudioPausedRef.current &&
      webAudioBufferRef.current &&
      webAudioOffsetRef.current < webAudioBufferRef.current.duration
    ) {
      setIsPlaying(true);
      isPlayingRef.current = true;
      if (pending && pending.actions.length > 0) {
        executeSingleStepAction(
          plan,
          pending.stepIdx,
          pending.actions,
          pending.icCounter,
          pending.wireCounter,
          token
        );
      }
      const captionSentences =
        plan.steps[currentStepIdx]?.narrationPairs?.map((p) => p.caption) ?? [''];
      playWebAudioBuffer(webAudioBufferRef.current, webAudioOffsetRef.current, token, captionSentences, () => {
        if (playTokenRef.current !== token) return;
        if (speechProgressTimerRef.current) {
          globalThis.clearInterval(speechProgressTimerRef.current);
          speechProgressTimerRef.current = null;
        }
        stepNarrationDoneRef.current = true;
        tryScheduleNextStep(plan, currentStepIdx, token);
      });
    } else if (stepNarrationDoneRef.current && stepActionsDoneRef.current && currentStepIdx < plan.steps.length - 1) {
      playStepNarration(plan, currentStepIdx + 1, true);
    } else {
      playStepNarration(plan, currentStepIdx, true);
    }
  }, [
    currentStepIdx,
    executeSingleStepAction,
    plan,
    playStepNarration,
    playWebAudioBuffer,
    stopDoubtAudio,
    tryScheduleNextStep,
  ]);

  const requireGeminiKey = useCallback((): boolean => {
    if (getKey()) return true;
    router.push('/settings?reason=no-key');
    return false;
  }, [router]);

  const handleGenerateExperiment = useCallback(
    async (prompt: string) => {
      if (!requireGeminiKey()) return;
      setIsGeneratingPlan(true);
      setGuideError(null);
      stopCurrentAudio();
      stopDoubtAudio();
      setIsPlaying(false);

      try {
        const data = await generateExperimentClient({
          prompt,
          modelPreference: labSettings.modelPreference,
          customModelId: labSettings.customModelId,
        });

        const newPlan: ExperimentPlan = data.plan;
        setPlan(newPlan);
        setDoubtMessages([]);
        setEquation(newPlan.equation);
        setInputMap(newPlan.inputMap);
        setOutputLed(newPlan.outputLed);
        setDockCollapsed(false);
        setActiveDrawer('analysis');
        playStepNarration(newPlan, 0, true);
      } catch (err) {
        if (err instanceof GeminiClientError && err.code === 'no_key') {
          router.push('/settings?reason=no-key');
          return;
        }
        const msg = err instanceof Error ? err.message : 'Unable to generate experiment.';
        setGuideError(msg);
      } finally {
        setIsGeneratingPlan(false);
      }
    },
    [
      labSettings.customModelId,
      labSettings.modelPreference,
      playStepNarration,
      requireGeminiKey,
      router,
      stopCurrentAudio,
      stopDoubtAudio,
    ]
  );

  const handleTogglePlay = useCallback(() => {
    if (!plan) return;
    if (isPlaying) {
      pauseLiveAssembly();
    } else {
      resumeLiveAssembly();
    }
  }, [isPlaying, pauseLiveAssembly, plan, resumeLiveAssembly]);

  const handlePrevStep = useCallback(() => {
    if (!plan || currentStepIdx <= 0) return;
    playStepNarration(plan, currentStepIdx - 1, true);
  }, [currentStepIdx, plan, playStepNarration]);

  const handleNextStep = useCallback(() => {
    if (!plan || currentStepIdx >= plan.steps.length - 1) return;
    playStepNarration(plan, currentStepIdx + 1, true);
  }, [currentStepIdx, plan, playStepNarration]);

  const handleReplayStep = useCallback(() => {
    if (!plan) return;
    playStepNarration(plan, currentStepIdx, true);
  }, [currentStepIdx, plan, playStepNarration]);

  const handleJumpStep = useCallback(
    (idx: number) => {
      if (!plan) return;
      playStepNarration(plan, idx, true);
    },
    [plan, playStepNarration]
  );

  const handleExitPlan = useCallback(() => {
    playTokenRef.current++;
    stopCurrentAudio();
    pendingStepActionsRef.current = null;
    setIsPlaying(false);
    setPlan(null);
    setActiveActionText(null);
    setHighlightNodeId(null);
  }, [stopCurrentAudio]);

  // ---------------- Pause & Ask AI Doubt Tutor ----------------
  const handleOpenDoubtChat = useCallback(() => {
    if (!requireGeminiKey()) return;
    if (plan && isPlaying) {
      pauseLiveAssembly();
      showToast('Live assembly paused — ask your doubt below.');
    }
    setActiveDrawer('doubt');
  }, [isPlaying, pauseLiveAssembly, plan, requireGeminiKey, showToast]);

  const handleResumeFromDoubt = useCallback(() => {
    stopDoubtAudio();
    setActiveDrawer('none');
    if (plan) {
      resumeLiveAssembly();
    }
  }, [plan, resumeLiveAssembly, stopDoubtAudio]);

  const handleSpeakDoubtText = useCallback(
    async (text: string) => {
      if (speakingDoubtText === text) {
        stopDoubtAudio();
        return;
      }
      stopDoubtAudio();
      setSpeakingDoubtText(text);

      const devanagariText = latinToDevanagariSpeech(text);
      const buffer = await fetchTtsBuffer(devanagariText);
      if (buffer) {
        const ctx = getOrCreateAudioContext();
        if (ctx) {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          source.onended = () => setSpeakingDoubtText(null);
          source.start(0);
          return;
        }
      }
      if (typeof globalThis !== 'undefined' && 'speechSynthesis' in globalThis) {
        const voices = getAvailableSpeechVoices();
        const hindiVoice = pickHindiVoice(voices, labSettings.speechVoiceURI);
        const utter = new SpeechSynthesisUtterance(devanagariText);
        utter.lang = 'hi-IN';
        if (hindiVoice) utter.voice = hindiVoice;
        utter.rate = playbackRate;
        utter.pitch = labSettings.speechPitch;
        utter.onend = () => setSpeakingDoubtText(null);
        utter.onerror = () => setSpeakingDoubtText(null);
        globalThis.speechSynthesis.speak(utter);
      } else {
        setSpeakingDoubtText(null);
      }
    },
    [
      fetchTtsBuffer,
      getOrCreateAudioContext,
      labSettings.speechPitch,
      labSettings.speechVoiceURI,
      playbackRate,
      speakingDoubtText,
      stopDoubtAudio,
    ]
  );

  const doubtContext: DoubtContextPayload = useMemo(() => {
    const activeStep = plan?.steps[currentStepIdx];
    const highSwitches = inputs.sw
      .map((v, i) => (v ? `I${i}` : null))
      .filter(Boolean)
      .join(', ');
    const litLeds = simulation.leds
      .map((v, i) => (v === 1 ? `O${i}` : null))
      .filter(Boolean)
      .join(', ');
    const icsSummary =
      circuit.ics.length > 0
        ? circuit.ics.map((ic) => `${ic.type} (BB${ic.board + 1} Col ${ic.col + 1})`).join(', ')
        : 'None';
    const warnings =
      simulation.warnings.length > 0
        ? simulation.warnings.map((w) => w.msg).join('; ')
        : 'None';

    return {
      experimentTitle: plan?.title || 'Manual Breadboard Experiment',
      equation,
      currentStep: activeStep
        ? `Step ${activeStep.stepNumber}: ${activeStep.title} — ${activeStep.narrationHindi}`
        : 'Manual bench exploration',
      icsSummary,
      wireCount: circuit.wires.length,
      highSwitches: highSwitches || 'All LOW (0)',
      litLeds: litLeds || 'All OFF',
      warnings,
    };
  }, [circuit.ics, circuit.wires.length, currentStepIdx, equation, inputs.sw, plan, simulation.leds, simulation.warnings]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (k === 'w') setTool('wire');
      else if (k === 'i') {
        if (hoverCardStateRef.current) {
          e.preventDefault();
          setCardPinned((prev) => {
            const next = !prev;
            if (!next) {
              setHoverCardState(null);
              setHoveredPinNumber(null);
            }
            return next;
          });
        } else {
          setTool('ic');
        }
      } else if (k === 'e') setTool('erase');
      else if (k === 'h') setDockCollapsed((c) => !c);
      else if (k === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleUndo();
      } else if (k === ' ' && plan) {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleUndo, plan]);

  const hoveredLogicLevel = hoveredNodeId ? simulation.netValue(hoveredNodeId) : undefined;
  const currentStepTitle = plan?.steps[currentStepIdx]
    ? `Step ${currentStepIdx + 1}: ${plan.steps[currentStepIdx].title}`
    : null;

  const handleToggleSound = useCallback(() => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    labSound.setEnabled(next);
    if (next) labSound.playSwitchClick(true);
  }, [sfxEnabled]);

  const handleCycleTheme = useCallback(() => {
    const idx = BENCH_THEMES.findIndex((t) => t.id === labSettings.benchTheme);
    const nextTheme = BENCH_THEMES[(idx + 1) % BENCH_THEMES.length];
    const next: LabSettings = {
      ...labSettings,
      benchTheme: nextTheme.id,
    };
    setLabSettings(next);
    saveLabSettings(next);
    void saveSettingValue('lab-settings', next);
    labSound.playSwitchClick(true);
    showToast(`Bench theme: ${nextTheme.label}`);
  }, [labSettings, showToast]);

  const currentThemeObj =
    BENCH_THEMES.find((t) => t.id === labSettings.benchTheme) ?? BENCH_THEMES[0];

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#0e1117]">
      {/* CLEAN TOP BAR: Brand on Left + Camera View in Middle + Inline Icons (Desktop) or Three-Dots Menu (Mobile) */}
      <header className="fixed inset-x-0 top-0 z-30 border-b border-[#232a35] bg-[#10141b] pt-[env(safe-area-inset-top)]">
        <div className="flex h-12 min-w-0 items-center justify-between gap-2 px-2.5 sm:gap-4 sm:px-4">
          <div className="flex min-w-0 shrink items-center gap-2 whitespace-nowrap">
            <button
              type="button"
              onClick={() => setLibraryOpen((v) => !v)}
              title={libraryOpen ? 'Hide Component Library' : 'Open Component Library'}
              aria-label={libraryOpen ? 'Hide Component Library' : 'Open Component Library'}
              aria-expanded={libraryOpen}
              className={`shrink-0 rounded-lg border p-1.5 transition-colors ${
                libraryOpen
                  ? 'border-[#f97316] bg-[#241b16] text-[#fb923c]'
                  : 'border-[#28303d] bg-[#161b24] text-slate-300 hover:border-[#f97316] hover:text-white'
              }`}
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#f97316] text-[#140a04]">
              <Cpu className="h-4 w-4" />
            </span>
            <span className="truncate font-display text-lg font-bold tracking-wider text-white sm:text-xl">
              Silicore Lab
            </span>
          </div>

          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="flex min-w-0 max-w-[138px] items-center gap-1.5 rounded-lg border border-[#28303d] bg-[#161b24] px-2 py-1 sm:max-w-none">
              <Camera className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <select
                aria-label="Camera angle"
                value={cameraPreset}
                onChange={(e) => {
                  setCameraPreset(e.target.value as CameraPreset);
                  setCameraTrigger((t) => t + 1);
                }}
                className="min-w-0 truncate bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
              >
                <option value="bench" className="bg-[#161b24]">Bench View</option>
                <option value="top" className="bg-[#161b24]">Top Down</option>
                <option value="breadboard" className="bg-[#161b24]">Breadboard</option>
                <option value="inputs" className="bg-[#161b24]">Inputs I15–I0</option>
                <option value="outputs" className="bg-[#161b24]">Outputs O15–O0</option>
                <option value="power" className="bg-[#161b24]">+5V / GND</option>
              </select>
            </div>

            {/* Desktop / Tablet inline utility buttons */}
            <div className="hidden items-center gap-2 sm:flex">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setThemeMenuOpen((prev) => !prev)}
                  title="Change Workbench Desk Theme"
                  aria-label="Change workbench desk theme"
                  aria-expanded={themeMenuOpen}
                  className={`rounded-lg border p-1.5 transition-colors ${
                    themeMenuOpen
                      ? 'border-[#f97316] bg-[#241b16] text-[#fb923c]'
                      : 'border-[#28303d] bg-[#161b24] text-slate-300 hover:border-[#f97316] hover:text-white'
                  }`}
                >
                  <Palette className="h-4 w-4" />
                </button>

                {themeMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setThemeMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 top-10 z-40 w-[238px] rounded-xl border border-[#2c3442] bg-[#12161d] p-2 text-[#e8edf5] shadow-2xl">
                      <div className="mb-1.5 px-2 pt-0.5 text-[11px] font-semibold text-slate-400">
                        Bench Surface Theme
                      </div>
                      <div className="space-y-1">
                        {BENCH_THEMES.map((t) => {
                          const active = labSettings.benchTheme === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                const next: LabSettings = {
                                  ...labSettings,
                                  benchTheme: t.id as BenchThemeId,
                                };
                                setLabSettings(next);
                                saveLabSettings(next);
                                void saveSettingValue('lab-settings', next);
                                setThemeMenuOpen(false);
                                labSound.playSwitchClick(true);
                                showToast(`Bench theme: ${t.label}`);
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-xs transition-colors ${
                                active
                                  ? 'bg-[#261c16] text-white'
                                  : 'text-slate-200 hover:bg-[#1c222d] hover:text-white'
                              }`}
                            >
                              <span
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/20"
                                style={{ backgroundColor: t.swatch }}
                              >
                                <span
                                  className="h-2.5 w-2.5 rounded-sm"
                                  style={{ backgroundColor: t.accent }}
                                />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{t.label}</div>
                              </div>
                              {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#f97316]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleSound}
                title={sfxEnabled ? 'Mute lab sound effects' : 'Enable lab sound effects'}
                aria-label={sfxEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                className="rounded-lg border border-[#28303d] bg-[#161b24] p-1.5 text-slate-300 transition-colors hover:border-[#f97316] hover:text-white"
              >
                {sfxEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
              </button>

              {fullscreenSupported && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  className="rounded-lg border border-[#28303d] bg-[#161b24] p-1.5 text-slate-300 transition-colors hover:border-[#f97316] hover:text-white"
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              )}

              <Link
                href="/settings"
                prefetch={false}
                title="Lab Settings & Model Selection"
                aria-label="Open Settings"
                className="rounded-lg border border-[#28303d] bg-[#161b24] p-1.5 text-slate-300 transition-colors hover:border-[#f97316] hover:text-white"
              >
                <Settings className="h-4 w-4" />
              </Link>
            </div>

            {/* Mobile Telegram-style three-dots menu */}
            <HeaderMoreMenu
              currentThemeShortLabel={currentThemeObj.shortLabel}
              onCycleTheme={handleCycleTheme}
              sfxEnabled={sfxEnabled}
              onToggleSound={handleToggleSound}
              fullscreenSupported={fullscreenSupported}
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
              canInstallApp={pwa.canInstall && !pwa.isStandalone}
              onInstallApp={() => void triggerPwaInstall()}
            />
          </div>
        </div>
      </header>

      {/* DRAGGABLE FLOATING WORKSPACE TOOL ICON & MENU */}
      <FloatingLabMenu
        tool={tool}
        activeDrawer={activeDrawer}
        onSelectTool={setTool}
        onSelectDrawer={(d) => {
          if ((d === 'guide' || d === 'doubt') && !requireGeminiKey()) return;
          setActiveDrawer(d);
        }}
        onOpenDoubtChat={handleOpenDoubtChat}
      />

      {/* COLLAPSIBLE COMPONENT LIBRARY (Desktop Sidebar + Mobile Bottom Sheet) */}
      <ComponentLibrary
        open={libraryOpen}
        onToggleOpen={() => setLibraryOpen((v) => !v)}
        armedComponentId={armedComponent?.id ?? null}
        uiTheme={uiTheme}
        onToggleUiTheme={() => setUiTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onArmComponent={handleArmComponent}
        onHoverComponent={handleHoverLibraryComponent}
        onStartDragComponent={(comp) => {
          setDraggingComponent(comp);
          if (!cardPinned) setHoverCardState(null);
        }}
        onEndDragComponent={() => setDraggingComponent(null)}
      />

      {/* PERSISTENT STORAGE WARNING BANNERS */}
      {(idbUnavailableBanner || storageQuotaBanner) && (
        <div
          role="alert"
          className="fixed left-1/2 top-13 z-40 -translate-x-1/2 rounded-lg border border-amber-600/60 bg-amber-950/90 px-4 py-1.5 text-xs font-medium text-amber-100 shadow-lg"
        >
          {storageQuotaBanner ||
            'IndexedDB is unavailable (private browsing). Your work is stored in temporary memory for this session.'}
        </div>
      )}

      {/* FULL-SCREEN 3D VIEWPORT */}
      <main className="h-full w-full pt-12">
        {storageReady ? (
          <TrainerStage3D
            circuit={circuit}
            inputs={inputs}
            simulation={simulation}
            tool={tool}
            selectedIC={selectedIC}
            wireColor={wireColor}
            cameraPreset={cameraPreset}
            cameraTrigger={cameraTrigger}
            highlightNodeId={highlightNodeId}
            benchTheme={labSettings.benchTheme}
            lowQuality3D={labSettings.lowQuality3D}
            graphicsMode={labSettings.graphicsMode}
            armedComponent={armedComponent}
            draggingComponent={draggingComponent}
            placedExtras={placedExtras}
            highlightedPin={highlightedPinTarget}
            onToggleSwitch={handleToggleSwitch}
            onSetPulser={handleSetPulser}
            onPlaceIC={handlePlaceIC}
            onAddWire={handleAddWire}
            onMoveWireEndpoint={handleMoveWireEndpoint}
            onUpdateWireArch={handleUpdateWireArch}
            onEraseWire={handleEraseWire}
            onEraseIC={handleEraseIC}
            onEraseExtra={handleEraseExtra}
            onHoverNodeChange={setHoveredNodeId}
            onHoverPlacedComponent={handleHoverPlacedComponent}
            onPlaceComponentFromLibrary={handlePlaceComponentFromLibrary}
            onToast={showToast}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#0c0f13] text-xs text-slate-400">
            Restoring workbench…
          </div>
        )}
      </main>

      {/* FLOATING IC & COMPONENT HOVER INFO CARD (Press I to Pin, Esc to Unpin) */}
      <HoverCard
        component={hoverCardState?.component ?? null}
        anchor={hoverCardState?.anchor ?? null}
        pinned={cardPinned}
        liveStatus={liveHoverStatus}
        hoveredPinNumber={hoveredPinNumber}
        onHoverPin={setHoveredPinNumber}
        onUnpin={() => {
          setCardPinned(false);
          setHoverCardState(null);
          setHoveredPinNumber(null);
        }}
        onTogglePin={() => {
          setCardPinned((prev) => {
            const next = !prev;
            if (!next) {
              setHoverCardState(null);
              setHoveredPinNumber(null);
            }
            return next;
          });
        }}
        onRemovePlacedIC={(icId) => {
          handleEraseIC(icId);
          setCardPinned(false);
          setHoverCardState(null);
          setHoveredPinNumber(null);
        }}
        onRequireKey={() => router.push('/settings?reason=no-key')}
      />

      {/* SLIDE-OVER DRAWERS (Opened from Floating Menu or Dock) */}
      <PartsDrawer
        open={activeDrawer === 'parts'}
        selectedIC={selectedIC}
        wireColor={wireColor}
        clockRunning={clockRunning}
        onClose={() => setActiveDrawer('none')}
        onSelectIC={(ic) => {
          setSelectedIC(ic);
          setTool('ic');
        }}
        onSelectWireColor={(c) => {
          setWireColor(c);
          setTool('wire');
        }}
        onLoadPreset={handleLoadPreset}
        onResetSwitches={() => {
          setInputs((prev) => ({ ...prev, sw: new Array(16).fill(0) }));
          labSound.playSwitchClick(false);
        }}
        onToggleClock={setClockRunning}
      />

      <AnalysisDrawer
        open={activeDrawer === 'analysis'}
        equation={equation}
        inputMap={inputMap}
        outputLed={outputLed}
        circuit={circuit}
        inputs={inputs}
        simulation={simulation}
        isGuideAnimating={isPlaying && !stepActionsDoneRef.current}
        onClose={() => setActiveDrawer('none')}
        onEquationChange={setEquation}
        onChangeInputMap={(variable, swIdx) =>
          setInputMap((prev) => ({ ...prev, [variable]: swIdx }))
        }
        onChangeOutputLed={setOutputLed}
        onApplySwitchState={handleApplySwitchState}
        onHighlightNode={(nodeId) => setHighlightNodeId(nodeId)}
      />

      <ExperimentGuideDrawer
        open={activeDrawer === 'guide'}
        plan={plan}
        currentStepIdx={currentStepIdx}
        isGenerating={isGeneratingPlan}
        errorMsg={guideError}
        onClose={() => setActiveDrawer('none')}
        onGenerate={handleGenerateExperiment}
        onJumpToStep={handleJumpStep}
      />

      <DoubtChatModal
        open={activeDrawer === 'doubt'}
        hasActivePlan={Boolean(plan)}
        currentStepTitle={currentStepTitle}
        context={doubtContext}
        messages={doubtMessages}
        onAppendMessage={(msg) => setDoubtMessages((prev) => [...prev, msg])}
        onReplaceMessages={setDoubtMessages}
        onClose={() => {
          stopDoubtAudio();
          setActiveDrawer('none');
        }}
        onResumeAssembly={handleResumeFromDoubt}
        onSpeakText={handleSpeakDoubtText}
        isSpeakingId={speakingDoubtText}
        modelPreference={labSettings.modelPreference}
        customModelId={labSettings.customModelId}
        onRequireKey={() => router.push('/settings?reason=no-key')}
      />

      {/* UNIFIED COLLAPSIBLE BOTTOM DOCK + SPOTIFY-STYLE HINDI GUIDE PLAYER */}
      <SpotifyGuidePlayer
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        hoveredNodeId={hoveredNodeId}
        hoveredLogicLevel={hoveredLogicLevel}
        wireColor={wireColor}
        onSelectWireColor={(c) => {
          setWireColor(c);
          setTool('wire');
        }}
        canUndo={history.length > 0}
        onUndo={handleUndo}
        onClearBoard={handleClearBoard}
        onOpenGuide={() => {
          if (requireGeminiKey()) setActiveDrawer('guide');
        }}
        onAskDoubt={handleOpenDoubtChat}
        plan={plan}
        currentStepIdx={currentStepIdx}
        activeActionText={activeActionText}
        isPlaying={isPlaying}
        isLoadingAudio={isLoadingAudio}
        audioProgress={audioProgress}
        activeSentenceIdx={activeSentenceIdx}
        playbackRate={playbackRate}
        ttsMuted={ttsMuted}
        onTogglePlay={handleTogglePlay}
        onPrevStep={handlePrevStep}
        onNextStep={handleNextStep}
        onReplayStep={handleReplayStep}
        onJumpStep={handleJumpStep}
        onCycleRate={() =>
          setPlaybackRate((r) => (r === 0.75 ? 1 : r === 1 ? 1.25 : r === 1.25 ? 1.5 : 0.75))
        }
        onToggleTtsMute={() => setTtsMuted((m) => !m)}
        onExitPlan={handleExitPlan}
      />

      {/* NON-BLOCKING TOAST NOTIFICATION */}
      {toastMsg && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-lg border border-[#323a48] bg-[#151a22] px-4 py-2 text-xs font-medium text-white shadow-xl"
        >
          {toastMsg}
        </div>
      )}

      {/* PWA INSTALL & UPDATE MANAGER */}
      <PwaManager hasBuiltSomething={circuit.wires.length > 0 || circuit.ics.length > 1} />
    </div>
  );
}
