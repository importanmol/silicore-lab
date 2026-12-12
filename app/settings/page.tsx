'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  HardDrive,
  KeyRound,
  Loader2,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  BENCH_THEMES,
  DEFAULT_LAB_SETTINGS,
  GEMINI_VOICE_OPTIONS,
  MODEL_MENU_OPTIONS,
  detectSlowConnection,
  loadLabSettings,
  saveLabSettings,
  resolveClientModelChain,
  type BenchThemeId,
  type GeminiVoiceName,
  type GraphicsQualityMode,
  type LabSettings,
  type ModelPreference,
  type PlaybackRateOption,
} from '@/lib/lab-settings';
import {
  removeKey,
  saveKey,
  useStoredKey,
} from '@/lib/key-store';
import { testGeminiKeyClient } from '@/lib/ai-lab';
import {
  clearAllLocalData,
  clearVoiceCache,
  exportBackup,
  importBackup,
  saveSettingValue,
} from '@/lib/lab-db';
import {
  getAvailableSpeechVoices,
  hasHindiSpeechVoice,
  isHindiVoice,
} from '@/lib/voice-engine';
import { triggerPwaInstall, usePwaState } from '@/lib/pwa-install';

export default function SettingsPage() {
  const [settings, setSettings] = useState<LabSettings>(DEFAULT_LAB_SETTINGS);
  const [savedToast, setSavedToast] = useState<boolean>(false);
  const [noKeyReason, setNoKeyReason] = useState<boolean>(false);

  // Gemini API Key state
  const storedKey = useStoredKey();
  const [keyInput, setKeyInput] = useState<string>('');
  const [showKeyInput, setShowKeyInput] = useState<boolean>(false);
  const [rememberOnDevice, setRememberOnDevice] = useState<boolean>(true);
  const [keyStatus, setKeyStatus] = useState<{
    kind: 'idle' | 'testing' | 'ok' | 'error';
    message: string;
  }>({ kind: 'idle', message: '' });

  // SpeechSynthesis voices
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState<boolean>(false);

  // Backup / Delete all local data state
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [voiceCacheMsg, setVoiceCacheMsg] = useState<string | null>(null);
  const [storageEstimate, setStorageEstimate] = useState<{ usageMb: string; quotaMb: string } | null>(null);
  const [slowConnection, setSlowConnection] = useState<boolean>(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);
  const [deletingData, setDeletingData] = useState<boolean>(false);
  const pwa = usePwaState();

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setSettings(loadLabSettings());
      setSlowConnection(detectSlowConnection());
      const params = new URLSearchParams(window.location.search);
      if (params.get('reason') === 'no-key') {
        setNoKeyReason(true);
      }
      if (navigator.storage?.estimate) {
        void navigator.storage.estimate().then((est) => {
          if (typeof est.usage === 'number' && typeof est.quota === 'number') {
            setStorageEstimate({
              usageMb: (est.usage / (1024 * 1024)).toFixed(2),
              quotaMb: (est.quota / (1024 * 1024)).toFixed(0),
            });
          }
        }).catch(() => {});
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoicesLoaded(true);
      return;
    }
    const refreshVoices = () => {
      const list = getAvailableSpeechVoices();
      setVoices(list);
      setVoicesLoaded(true);
    };
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, []);

  const updateSettings = (patch: Partial<LabSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveLabSettings(next);
      void saveSettingValue('lab-settings', next);
      return next;
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const resetDefaults = () => {
    saveLabSettings(DEFAULT_LAB_SETTINGS);
    void saveSettingValue('lab-settings', DEFAULT_LAB_SETTINGS);
    setSettings(DEFAULT_LAB_SETTINGS);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setKeyStatus({ kind: 'error', message: 'Enter an API key before saving.' });
      return;
    }
    await saveKey(trimmed, rememberOnDevice);
    setKeyInput('');
    setShowKeyInput(false);
    setNoKeyReason(false);
    setKeyStatus({
      kind: 'ok',
      message: rememberOnDevice
        ? 'Key saved on this device.'
        : 'Key saved for this tab only (will clear when tab closes).',
    });
  };

  const handleTestKey = async () => {
    const candidate = keyInput.trim() || storedKey.key || '';
    if (!candidate) {
      setKeyStatus({
        kind: 'error',
        message: 'Enter or save a Gemini API key first.',
      });
      return;
    }
    setKeyStatus({ kind: 'testing', message: 'Testing key with Google Gemini…' });
    const { primary } = resolveClientModelChain(
      settings.modelPreference,
      'doubt',
      settings.customModelId
    );
    const result = await testGeminiKeyClient({ apiKey: candidate, model: primary });
    if (result.ok) {
      setKeyStatus({ kind: 'ok', message: `Key works (${result.model})` });
    } else {
      setKeyStatus({ kind: 'error', message: result.message });
    }
  };

  const handleRemoveKey = async () => {
    await removeKey();
    setKeyInput('');
    setKeyStatus({ kind: 'idle', message: 'Key removed from this browser.' });
  };

  const handleExportBackup = async () => {
    setBackupMsg(null);
    try {
      const payload = await exportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `silicore-lab-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupMsg({ kind: 'ok', text: 'Backup exported as JSON.' });
    } catch (err) {
      setBackupMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to export backup.',
      });
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupMsg(null);
    try {
      const text = await file.text();
      await importBackup(text);
      setSettings(loadLabSettings());
      setBackupMsg({
        kind: 'ok',
        text: 'Backup imported and restored. Return to Lab to view your circuit.',
      });
    } catch (err) {
      setBackupMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Invalid backup file.',
      });
    }
  };

  const handleDeleteAllLocalData = async () => {
    setDeletingData(true);
    try {
      await clearAllLocalData();
      await removeKey();
      setSettings(DEFAULT_LAB_SETTINGS);
      setKeyInput('');
      setKeyStatus({ kind: 'idle', message: '' });
      setConfirmDeleteOpen(false);
      setBackupMsg({
        kind: 'ok',
        text: 'All local circuits, history, settings, and API keys have been deleted.',
      });
    } finally {
      setDeletingData(false);
    }
  };

  const hindiVoices = voices.filter(isHindiVoice);
  const deviceHasHindiVoice = hasHindiSpeechVoice(voices);
  const activeChain = resolveClientModelChain(
    settings.modelPreference,
    'generate',
    settings.customModelId
  );

  return (
    <div className="lab-scroll h-screen w-screen overflow-y-auto bg-[#0c0f14] text-[#e8edf5]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#232a35] bg-[#10141b] px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/lab"
            prefetch={false}
            className="flex items-center gap-1.5 rounded-lg border border-[#2a323f] bg-[#161b24] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Lab
          </Link>
          <Link
            href="/"
            prefetch={false}
            className="hidden sm:inline-flex items-center rounded-lg border border-[#2a323f] bg-[#161b24] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#f97316] hover:text-white"
          >
            Home
          </Link>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f97316] text-[#140a04]">
              <Cpu className="h-4 w-4" />
            </span>
            <h1 className="font-display text-xl font-bold tracking-wider text-white">
              Silicore Lab Settings
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {savedToast && (
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-400">
              <Check className="h-3.5 w-3.5" /> Saved
            </span>
          )}
          <button
            type="button"
            onClick={resetDefaults}
            className="flex items-center gap-1.5 rounded-lg border border-[#2a323f] bg-[#161b24] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-16 sm:px-6">
        {noKeyReason && !storedKey.key && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-950/35 p-4 text-xs text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <div className="font-semibold text-amber-200">
                Gemini API key required for AI features
              </div>
              <p className="mt-0.5 leading-relaxed text-amber-100/85">
                Add your own Google Gemini API key below to use AI Hindi Guide, Doubt Tutor, or
                Component Explainer. Manual wiring, ICs, switches, LEDs, and truth tables work
                without a key.
              </p>
            </div>
          </div>
        )}

        {/* Section 1: Bring Your Own Gemini API Key */}
        <section
          id="gemini-api-key"
          className="rounded-xl border border-[#f97316]/35 bg-[#12161d] p-5"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#241b16] text-[#f97316]">
              <KeyRound className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-semibold tracking-wide text-white">
                Gemini API key
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                Your key stays on this device and is sent only to Google; we never store it on any
                server.
              </p>
            </div>
          </div>

          {/* Saved key status */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#222936] bg-[#0e1218] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={`h-4 w-4 ${storedKey.key ? 'text-emerald-400' : 'text-slate-500'}`}
              />
              {storedKey.key ? (
                <span className="font-mono text-slate-100">
                  Saved key: <strong className="text-emerald-300">{storedKey.masked}</strong>
                </span>
              ) : (
                <span className="text-slate-400">No key saved yet</span>
              )}
            </div>
            {storedKey.key && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  storedKey.mode === 'remembered'
                    ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/50'
                    : 'bg-sky-950/60 text-sky-300 border border-sky-700/50'
                }`}
              >
                {storedKey.mode === 'remembered'
                  ? 'Remembered on this device'
                  : 'Tab-only (clears on close)'}
              </span>
            )}
          </div>

          <form onSubmit={handleSaveKey} className="mt-4 space-y-3" autoComplete="off">
            <div className="relative flex items-center">
              <input
                type={showKeyInput ? 'text' : 'password'}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder={
                  storedKey.key ? 'Enter a new Gemini API key to replace…' : 'Paste your Gemini API key (AIza…)'
                }
                autoComplete="off"
                spellCheck={false}
                data-1p-ignore="true"
                data-lpignore="true"
                data-form-type="other"
                aria-label="Gemini API key"
                className="w-full rounded-lg border border-[#2c3442] bg-[#0d1016] py-2 pl-3 pr-10 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#f97316] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKeyInput((prev) => !prev)}
                aria-label={showKeyInput ? 'Hide API key' : 'Show API key'}
                className="absolute right-2 rounded p-1 text-slate-400 hover:text-white"
              >
                {showKeyInput ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={rememberOnDevice}
                onChange={(e) => setRememberOnDevice(e.target.checked)}
                className="h-4 w-4 rounded border-[#333c4a] bg-[#0d1016] accent-[#f97316]"
              />
              <span>
                Remember on this device{' '}
                <span className="text-slate-400">
                  (unchecked = session only, cleared when tab closes)
                </span>
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="rounded-lg bg-[#f97316] px-3.5 py-2 text-xs font-semibold text-[#140a04] transition-colors hover:bg-[#fb923c]"
              >
                Save key
              </button>
              <button
                type="button"
                onClick={handleTestKey}
                disabled={keyStatus.kind === 'testing'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2c3442] bg-[#161b24] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316] hover:text-white disabled:opacity-50"
              >
                {keyStatus.kind === 'testing' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Test key
              </button>
              {storedKey.key && (
                <button
                  type="button"
                  onClick={handleRemoveKey}
                  className="rounded-lg border border-rose-800/60 bg-rose-950/35 px-3.5 py-2 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-900/50"
                >
                  Remove key
                </button>
              )}
            </div>
          </form>

          {keyStatus.message && (
            <div
              role="status"
              className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                keyStatus.kind === 'ok'
                  ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-200'
                  : keyStatus.kind === 'error'
                    ? 'border-rose-700/60 bg-rose-950/40 text-rose-200'
                    : 'border-[#2a323f] bg-[#0e1218] text-slate-300'
              }`}
            >
              {keyStatus.message}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#202733] pt-3 text-[11px] text-slate-400">
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#fb923c] hover:underline"
            >
              Get a free key at Google AI Studio
              <ExternalLink className="h-3 w-3" />
            </a>
            <span>Tip: Use a key with a spending cap and remove it on shared computers.</span>
          </div>
        </section>

        {/* Section 2: AI Model Selection */}
        <section className="rounded-xl border border-[#252d3a] bg-[#12161d] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#241b16] text-[#f97316]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wide text-white">
                AI Model Selection
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Choose a default Gemini model or enter any custom Gemini model ID.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="model-picker"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Model
              </label>
              <select
                id="model-picker"
                value={settings.modelPreference}
                onChange={(e) =>
                  updateSettings({ modelPreference: e.target.value as ModelPreference })
                }
                className="w-full rounded-lg border border-[#2c3442] bg-[#0d1016] px-3 py-2 text-xs text-white focus:border-[#f97316] focus:outline-none"
              >
                {MODEL_MENU_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.costTier}
                  </option>
                ))}
                <option value="custom">Custom model ID</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="custom-model-id"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Custom model ID (optional)
              </label>
              <input
                id="custom-model-id"
                type="text"
                value={settings.customModelId}
                onChange={(e) => {
                  const val = e.target.value;
                  updateSettings({
                    customModelId: val,
                    modelPreference: val.trim() ? 'custom' : settings.modelPreference === 'custom' ? 'auto' : settings.modelPreference,
                  });
                }}
                placeholder="e.g. gemini-2.5-pro or gemini-2.5-flash-lite"
                spellCheck={false}
                className="w-full rounded-lg border border-[#2c3442] bg-[#0d1016] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#f97316] focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-[#222936] bg-[#0e1218] p-3 font-mono text-[11px] text-slate-300">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-slate-400">Active primary model:</span>
                <span className="text-emerald-300">{activeChain.primary}</span>
              </div>
              <div className="mt-1 flex flex-wrap justify-between gap-2">
                <span className="text-slate-400">Automatic fallback:</span>
                <span className="text-sky-300">{activeChain.fallback}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Voice & Hindi Narration */}
        <section className="rounded-xl border border-[#252d3a] bg-[#12161d] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#152233] text-sky-400">
              <Wand2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wide text-white">
                Hindi Voice Narration
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Uses your browser&apos;s built-in hi-IN speech synthesis by default, with optional
                Gemini voice using your key.
              </p>
            </div>
          </div>

          {/* Browser Hindi Voice Picker */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="speech-voice-picker"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Device Hindi Voice (speechSynthesis hi-IN)
              </label>
              <select
                id="speech-voice-picker"
                value={settings.speechVoiceURI}
                onChange={(e) => updateSettings({ speechVoiceURI: e.target.value })}
                className="w-full rounded-lg border border-[#2c3442] bg-[#0d1016] px-3 py-2 text-xs text-white focus:border-[#f97316] focus:outline-none"
              >
                <option value="">Auto-select best hi-IN voice</option>
                {hindiVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
                {hindiVoices.length === 0 &&
                  voices.slice(0, 12).map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
              </select>
              {voicesLoaded && !deviceHasHindiVoice && (
                <p className="mt-1.5 rounded-md border border-amber-700/40 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200">
                  No Hindi (hi-IN) voice was detected on this device. Step text is always shown on
                  screen, or you can enable Gemini voice below.
                </p>
              )}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Speech Pitch</span>
                <span className="font-mono text-slate-400">{settings.speechPitch.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={settings.speechPitch}
                onChange={(e) => updateSettings({ speechPitch: Number(e.target.value) })}
                className="w-full accent-[#f97316]"
              />
            </div>
          </div>

          {/* Optional Gemini Voice Toggle */}
          <div className="rounded-lg border border-[#252d3a] bg-[#161b24] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Use Gemini voice</div>
                <div className="text-[11px] text-slate-400">
                  Calls Gemini TTS directly from your browser with your key; automatically falls
                  back to speechSynthesis on any error.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.voiceEngine === 'auto'}
                onClick={() =>
                  updateSettings({
                    voiceEngine: settings.voiceEngine === 'auto' ? 'device_only' : 'auto',
                  })
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  settings.voiceEngine === 'auto' ? 'bg-[#f97316]' : 'bg-[#2c3442]'
                }`}
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                    settings.voiceEngine === 'auto' ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {settings.voiceEngine === 'auto' && (
              <div>
                <label
                  htmlFor="gemini-voice-name"
                  className="mb-1 block text-[11px] font-medium text-slate-300"
                >
                  Gemini Voice Preset
                </label>
                <select
                  id="gemini-voice-name"
                  value={settings.geminiVoiceName}
                  onChange={(e) =>
                    updateSettings({ geminiVoiceName: e.target.value as GeminiVoiceName })
                  }
                  className="w-full rounded-lg border border-[#2c3442] bg-[#0d1016] px-3 py-1.5 text-xs text-white focus:border-[#f97316] focus:outline-none"
                >
                  {GEMINI_VOICE_OPTIONS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#232a35] pt-2.5">
              <button
                type="button"
                onClick={async () => {
                  await clearVoiceCache();
                  setVoiceCacheMsg('Cached Gemini voice clips cleared.');
                  window.setTimeout(() => setVoiceCacheMsg(null), 2200);
                }}
                className="rounded-lg border border-[#2c3442] bg-[#11151d] px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#f97316] hover:text-white"
              >
                Clear voice cache
              </button>
              {voiceCacheMsg && (
                <span className="text-[11px] text-emerald-300">{voiceCacheMsg}</span>
              )}
            </div>
          </div>
        </section>

        {/* Section 4: Workbench Pacing, Audio & 3D Quality */}
        <section className="rounded-xl border border-[#252d3a] bg-[#12161d] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#19231d] text-emerald-400">
              <Gauge className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wide text-white">
                Workbench Pacing, Audio &amp; Performance
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Customize default assembly speed, sound effects, and 3D rendering quality.
              </p>
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-slate-300">Default Assembly Pace</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { rate: 0.85, label: '0.85x · Calm' },
                  { rate: 1, label: '1.0x · Standard' },
                  { rate: 1.25, label: '1.25x · Quick' },
                ] as { rate: PlaybackRateOption; label: string }[]
              ).map((item) => (
                <button
                  key={item.rate}
                  type="button"
                  onClick={() => updateSettings({ defaultPlaybackRate: item.rate })}
                  className={`rounded-lg border py-2 text-xs font-medium transition-colors ${
                    settings.defaultPlaybackRate === item.rate
                      ? 'border-[#f97316] bg-[#f97316] text-[#140a04]'
                      : 'border-[#262e3b] bg-[#161b24] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#252d3a] bg-[#161b24] px-3.5 py-3">
            <div>
              <div className="text-xs font-semibold text-white">
                Pause after every step (tap Next)
              </div>
              <div className="text-[11px] text-slate-400">
                Wait for you to tap Next before moving to the next assembly step
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.pauseAfterEveryStep)}
              onClick={() =>
                updateSettings({ pauseAfterEveryStep: !settings.pauseAfterEveryStep })
              }
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.pauseAfterEveryStep ? 'bg-[#f97316]' : 'bg-[#2c3442]'
              }`}
            >
              <span
                className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                  settings.pauseAfterEveryStep ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#252d3a] bg-[#161b24] px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <Volume2 className="h-4 w-4 text-slate-300" />
              <div>
                <div className="text-xs font-semibold text-white">Hardware Foley Sound Effects</div>
                <div className="text-[11px] text-slate-400">
                  Toggle switch clicks, IC insertion snap, and jumper wire plug audio
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.sfxEnabled}
              onClick={() => updateSettings({ sfxEnabled: !settings.sfxEnabled })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.sfxEnabled ? 'bg-[#f97316]' : 'bg-[#2c3442]'
              }`}
            >
              <span
                className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                  settings.sfxEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-slate-300">Graphics Quality</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto (Adaptive)' },
                  { id: 'high', label: 'High (Shadows)' },
                  { id: 'low', label: 'Low (30 fps cap)' },
                ] as { id: GraphicsQualityMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateSettings({
                      graphicsMode: opt.id,
                      lowQuality3D: opt.id === 'low',
                    })
                  }
                  className={`rounded-lg border py-2 text-xs font-medium transition-colors ${
                    settings.graphicsMode === opt.id
                      ? 'border-[#f97316] bg-[#f97316] text-[#140a04]'
                      : 'border-[#262e3b] bg-[#161b24] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Auto adapts resolution scale if frame time rises. Low caps at 1x pixel ratio &amp; 30
              fps without soft shadows.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#252d3a] bg-[#161b24] px-3.5 py-3">
            <div>
              <div className="text-xs font-semibold text-white">
                Low-bandwidth mode {slowConnection && <span className="text-amber-300">(Auto-detected)</span>}
              </div>
              <div className="text-[11px] text-slate-400">
                Skips optional preloads, lowers 3D quality, and shows download size before loading 3D lab
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.lowBandwidthMode}
              onClick={() => updateSettings({ lowBandwidthMode: !settings.lowBandwidthMode })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.lowBandwidthMode ? 'bg-[#f97316]' : 'bg-[#2c3442]'
              }`}
            >
              <span
                className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                  settings.lowBandwidthMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Section 5: 3D Workbench Desk Theme */}
        <section className="rounded-xl border border-[#252d3a] bg-[#12161d] p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1d2233] text-indigo-300">
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wide text-white">
                3D Workbench Desk Theme
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Switch your physical lab desk surface.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {BENCH_THEMES.map((theme) => {
              const active = settings.benchTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => updateSettings({ benchTheme: theme.id as BenchThemeId })}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? 'border-[#f97316] bg-[#1c1714]'
                      : 'border-[#262e3b] bg-[#161b24] hover:border-slate-500'
                  }`}
                >
                  <span
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/20"
                    style={{ backgroundColor: theme.swatch }}
                  >
                    <span
                      className="h-3 w-3 rounded-sm"
                      style={{ backgroundColor: theme.accent }}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{theme.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#f97316]" />}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                      {theme.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 6: Local Data & Backup */}
        <section className="rounded-xl border border-[#252d3a] bg-[#12161d] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1d222c] text-slate-300">
              <HardDrive className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wide text-white">
                Local Data &amp; Backup
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Your circuit, undo history, guide progress, and settings are stored locally in
                IndexedDB on this device.
              </p>
              {storageEstimate && (
                <p className="mt-1 font-mono text-[11px] text-slate-300">
                  Browser storage used: {storageEstimate.usageMb} MB / {storageEstimate.quotaMb} MB
                </p>
              )}
              <p className="mt-1 text-[11px] text-slate-400">
                Tip: Export a JSON backup periodically so your circuits stay safe across device resets.{' '}
                <a
                  href="mailto:importanmol@gmail.com?subject=Silicore%20Lab%20feedback"
                  className="text-[#fb923c] hover:underline"
                >
                  Feedback
                </a>
              </p>
            </div>
          </div>

          {!pwa.isStandalone && (pwa.canInstall || pwa.isIosSafari) && (
            <div className="rounded-lg border border-[#252d3a] bg-[#161b24] p-3 text-xs text-slate-200">
              {pwa.canInstall ? (
                <div className="flex items-center justify-between gap-2">
                  <span>Install Silicore Lab for offline use and full-screen standalone mode.</span>
                  <button
                    type="button"
                    onClick={() => void triggerPwaInstall()}
                    className="shrink-0 rounded-lg bg-[#f97316] px-3 py-1.5 text-xs font-semibold text-[#140a04] hover:bg-[#fb923c]"
                  >
                    Install app
                  </button>
                </div>
              ) : (
                <span>
                  On iOS Safari: tap <strong>Share</strong> then{' '}
                  <strong>Add to Home Screen</strong> to install Silicore Lab.
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2c3442] bg-[#161b24] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316] hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Export backup
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2c3442] bg-[#161b24] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316] hover:text-white">
              <Upload className="h-3.5 w-3.5" />
              Import backup
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportBackup}
                className="sr-only"
              />
            </label>

            {!confirmDeleteOpen && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-800/60 bg-rose-950/35 px-3.5 py-2 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-900/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete all local data
              </button>
            )}
          </div>

          {confirmDeleteOpen && (
            <div className="rounded-lg border border-rose-700/60 bg-rose-950/40 p-3.5 text-xs text-rose-100 space-y-2.5">
              <p className="font-semibold">
                Delete all local circuits, saved projects, undo history, settings, and API keys?
              </p>
              <p className="text-rose-200/80">This cannot be undone unless you exported a backup.</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deletingData}
                  onClick={handleDeleteAllLocalData}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {deletingData ? 'Deleting…' : 'Confirm delete all'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="rounded-lg border border-[#2c3442] bg-[#161b24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {backupMsg && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                backupMsg.kind === 'ok'
                  ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-200'
                  : 'border-rose-700/60 bg-rose-950/40 text-rose-200'
              }`}
            >
              {backupMsg.text}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
