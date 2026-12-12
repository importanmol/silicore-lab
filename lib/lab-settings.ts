export type ModelPreference =
  | 'auto'
  | 'gemini-2.5-flash'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-hydrogen'
  | 'custom';

export type VoiceEnginePreference = 'auto' | 'device_only';
export type PlaybackRateOption = 0.85 | 1 | 1.25;
export type BenchThemeId = 'oak' | 'graph' | 'esd' | 'carbon' | 'blueprint';
export type GeminiVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type GraphicsQualityMode = 'auto' | 'high' | 'low';

export interface BenchThemeOption {
  id: BenchThemeId;
  label: string;
  shortLabel: string;
  swatch: string;
  accent: string;
  description: string;
}

export const BENCH_THEMES: BenchThemeOption[] = [
  {
    id: 'oak',
    label: 'Warm Oak Lab Desk',
    shortLabel: 'Oak Wood',
    swatch: '#4a3728',
    accent: '#c89b6c',
    description: 'Classic wooden engineering lab table with laser-burned wood engraving.',
  },
  {
    id: 'graph',
    label: 'Engineer Graph Table',
    shortLabel: 'Graph Mat',
    swatch: '#164b43',
    accent: '#5eead4',
    description: 'Self-healing dark emerald cutting & drafting mat with metric 1cm/10cm grid.',
  },
  {
    id: 'esd',
    label: 'Anti-Static ESD Mat',
    shortLabel: 'ESD Blue',
    swatch: '#1a4270',
    accent: '#93c5fd',
    description: 'Matte royal-blue electronics ESD workstation mat with micro-pebble grain.',
  },
  {
    id: 'carbon',
    label: 'Carbon Slate Bench',
    shortLabel: 'Carbon Dark',
    swatch: '#1d222b',
    accent: '#94a3b8',
    description: 'Modern matte carbon-weave dark engineering desk with precision tick rules.',
  },
  {
    id: 'blueprint',
    label: 'Cyanotype Blueprint',
    shortLabel: 'Blueprint',
    swatch: '#102a5c',
    accent: '#7dd3fc',
    description: 'Classic architectural drafting blueprint surface with luminous technical grid.',
  },
];

export interface LabSettings {
  modelPreference: ModelPreference;
  customModelId: string;
  voiceEngine: VoiceEnginePreference;
  speechVoiceURI: string;
  speechPitch: number;
  geminiVoiceName: GeminiVoiceName;
  defaultPlaybackRate: PlaybackRateOption;
  pauseAfterEveryStep: boolean;
  sfxEnabled: boolean;
  benchTheme: BenchThemeId;
  lowQuality3D: boolean;
  graphicsMode: GraphicsQualityMode;
  lowBandwidthMode: boolean;
}

export const SETTINGS_STORAGE_KEY = 'silicore-lab-settings-v1';

export const DEFAULT_LAB_SETTINGS: LabSettings = {
  modelPreference: 'auto',
  customModelId: '',
  voiceEngine: 'device_only',
  speechVoiceURI: '',
  speechPitch: 1,
  geminiVoiceName: 'Kore',
  defaultPlaybackRate: 1,
  pauseAfterEveryStep: false,
  sfxEnabled: true,
  benchTheme: 'blueprint',
  lowQuality3D: false,
  graphicsMode: 'auto',
  lowBandwidthMode: false,
};

export function detectLowEndDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const lowCores =
    typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  return lowMem || lowCores;
}

export function detectSlowConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (
    navigator as unknown as {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g';
}

export interface ModelMenuOption {
  id: Exclude<ModelPreference, 'custom'>;
  label: string;
  costTier: string;
  description: string;
}

export const MODEL_MENU_OPTIONS: ModelMenuOption[] = [
  {
    id: 'auto',
    label: 'Auto (Recommended · Smart Routing)',
    costTier: 'Recommended · Auto Fallback',
    description:
      'Uses Gemini 2.5 Flash for fast doubt chat and circuit generation with automatic Gemini 3.1 Flash-Lite fallback.',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    costTier: 'Default · Balanced & Fast',
    description:
      'Current standard Gemini Flash model for reliable Boolean reasoning, pinout verification, and Hindi tutoring.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    costTier: 'Cheapest · Ultra Fast',
    description:
      'Lowest cost and fastest latency for both live doubt tutoring and quick circuit experiments.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    costTier: 'High Accuracy',
    description:
      'Stronger multi-gate Boolean reasoning and pinout verification for complex combinational circuits.',
  },
];

export const GEMINI_MODEL_ALLOWLIST = [
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

export const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
] as const;

export const GEMINI_VOICE_OPTIONS: GeminiVoiceName[] = [
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Zephyr',
];

const ALLOWED_DIRECT_MODELS = new Set<string>(GEMINI_MODEL_ALLOWLIST);
const ALLOWED_BENCH_THEMES = new Set<BenchThemeId>(['oak', 'graph', 'esd', 'carbon', 'blueprint']);

/**
 * Single place for resolving primary + fallback model IDs for client-side Gemini requests.
 */
export function resolveClientModelChain(
  preference: unknown,
  task: 'generate' | 'doubt' | 'explain',
  customModelId?: string
): { primary: string; fallback: string } {
  const cleanCustom = typeof customModelId === 'string' ? customModelId.trim() : '';
  if (preference === 'custom' && cleanCustom) {
    return { primary: cleanCustom, fallback: 'gemini-2.5-flash' };
  }

  if (typeof preference === 'string' && ALLOWED_DIRECT_MODELS.has(preference)) {
    const fallback =
      preference === 'gemini-2.5-flash' ? 'gemini-3.1-flash-lite' : 'gemini-2.5-flash';
    return { primary: preference, fallback };
  }

  if (task === 'doubt') {
    return { primary: 'gemini-2.5-flash', fallback: 'gemini-3.1-flash-lite' };
  }
  return { primary: 'gemini-2.5-flash', fallback: 'gemini-3.1-flash-lite' };
}

export function loadLabSettings(): LabSettings {
  if (typeof window === 'undefined') return DEFAULT_LAB_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_LAB_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LabSettings>;
    const modelPreference: ModelPreference =
      parsed.modelPreference === 'auto' ||
      parsed.modelPreference === 'gemini-2.5-flash' ||
      parsed.modelPreference === 'gemini-3.1-flash-lite' ||
      parsed.modelPreference === 'gemini-4-hydrogen' ||
      parsed.modelPreference === 'custom'
        ? parsed.modelPreference
        : DEFAULT_LAB_SETTINGS.modelPreference;
    const customModelId =
      typeof parsed.customModelId === 'string' ? parsed.customModelId.trim().slice(0, 100) : '';
    const voiceEngine: VoiceEnginePreference =
      parsed.voiceEngine === 'auto' ? 'auto' : 'device_only';
    const speechVoiceURI =
      typeof parsed.speechVoiceURI === 'string' ? parsed.speechVoiceURI : '';
    const speechPitch =
      typeof parsed.speechPitch === 'number' &&
      Number.isFinite(parsed.speechPitch) &&
      parsed.speechPitch >= 0.7 &&
      parsed.speechPitch <= 1.3
        ? parsed.speechPitch
        : 1;
    const geminiVoiceName: GeminiVoiceName =
      typeof parsed.geminiVoiceName === 'string' &&
      GEMINI_VOICE_OPTIONS.includes(parsed.geminiVoiceName as GeminiVoiceName)
        ? (parsed.geminiVoiceName as GeminiVoiceName)
        : 'Kore';
    const defaultPlaybackRate: PlaybackRateOption =
      parsed.defaultPlaybackRate === 0.85 ||
      parsed.defaultPlaybackRate === 1 ||
      parsed.defaultPlaybackRate === 1.25
        ? parsed.defaultPlaybackRate
        : 1;
    const sfxEnabled =
      typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_LAB_SETTINGS.sfxEnabled;
    const benchTheme: BenchThemeId =
      typeof parsed.benchTheme === 'string' && ALLOWED_BENCH_THEMES.has(parsed.benchTheme as BenchThemeId)
        ? (parsed.benchTheme as BenchThemeId)
        : DEFAULT_LAB_SETTINGS.benchTheme;
    const lowQuality3D =
      typeof parsed.lowQuality3D === 'boolean' ? parsed.lowQuality3D : false;
    const graphicsMode: GraphicsQualityMode =
      parsed.graphicsMode === 'high' || parsed.graphicsMode === 'low' || parsed.graphicsMode === 'auto'
        ? parsed.graphicsMode
        : lowQuality3D
          ? 'low'
          : 'auto';
    const lowBandwidthMode =
      typeof parsed.lowBandwidthMode === 'boolean' ? parsed.lowBandwidthMode : false;
    const pauseAfterEveryStep =
      typeof parsed.pauseAfterEveryStep === 'boolean' ? parsed.pauseAfterEveryStep : false;

    return {
      modelPreference,
      customModelId,
      voiceEngine,
      speechVoiceURI,
      speechPitch,
      geminiVoiceName,
      defaultPlaybackRate,
      pauseAfterEveryStep,
      sfxEnabled,
      benchTheme,
      lowQuality3D: graphicsMode === 'low' ? true : lowQuality3D,
      graphicsMode,
      lowBandwidthMode,
    };
  } catch {
    return DEFAULT_LAB_SETTINGS;
  }
}

export function saveLabSettings(settings: LabSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}
