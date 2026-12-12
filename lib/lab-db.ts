import Dexie, { type Table } from 'dexie';
import type {
  CircuitState,
  ExperimentPlan,
} from './circuit-types';
import type { LabSettings } from './lab-settings';

export interface StoredCircuitRecord {
  id: 'current';
  circuit: CircuitState;
  sw: number[];
  equation: string;
  inputMap: Record<string, number>;
  outputLed: number;
  placedExtras: Array<{
    id: string;
    componentId: string;
    board: 0 | 1;
    col: number;
    worldX: number;
    worldZ: number;
  }>;
  updatedAt: number;
}

export interface StoredProjectRecord {
  id: string;
  name: string;
  circuit: CircuitState;
  sw: number[];
  equation: string;
  inputMap: Record<string, number>;
  outputLed: number;
  placedExtras: StoredCircuitRecord['placedExtras'];
  updatedAt: number;
}

export interface StoredHistoryRecord {
  seq?: number;
  snapshot: CircuitState;
  savedAt: number;
}

export interface StoredGuideRecord {
  id: 'current';
  plan: ExperimentPlan | null;
  currentStepIdx: number;
  playbackRate: number;
  updatedAt: number;
}

export interface StoredSettingRecord {
  id: string;
  value: unknown;
  updatedAt: number;
}

export interface StoredVoiceCacheRecord {
  id: string;
  audioBase64: string;
  mimeType: string;
  byteSize: number;
  createdAt: number;
}

export interface StoredChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface StoredChatRecord {
  id: string;
  title: string;
  messages: StoredChatMessage[];
  updatedAt: number;
}

export interface LabBackupV1 {
  version: 1;
  exportedAt: string;
  circuit: Omit<StoredCircuitRecord, 'id' | 'updatedAt'> | null;
  projects: StoredProjectRecord[];
  history: CircuitState[];
  guide: Omit<StoredGuideRecord, 'id' | 'updatedAt'> | null;
  settings: Partial<LabSettings> | null;
}

export interface DbWriteResult {
  ok: boolean;
  quotaExceeded?: boolean;
  error?: string;
}

class SilicoreLabDB extends Dexie {
  circuit!: Table<StoredCircuitRecord, string>;
  projects!: Table<StoredProjectRecord, string>;
  history!: Table<StoredHistoryRecord, number>;
  guide!: Table<StoredGuideRecord, string>;
  settings!: Table<StoredSettingRecord, string>;
  voiceCache!: Table<StoredVoiceCacheRecord, string>;
  chats!: Table<StoredChatRecord, string>;

  constructor() {
    super('silicore-lab-db');
    this.version(1).stores({
      circuit: 'id',
      projects: 'id, updatedAt',
      history: '++seq',
      guide: 'id',
      settings: 'id',
    });
    this.version(2).stores({
      circuit: 'id',
      projects: 'id, updatedAt',
      history: '++seq',
      guide: 'id',
      settings: 'id',
      voiceCache: 'id, createdAt',
      chats: 'id, updatedAt',
    });
  }
}

let dbInstance: SilicoreLabDB | null = null;
let idbUnavailable = false;

// In-memory fallback when IndexedDB is unavailable (private mode / blocked storage)
const memoryFallback = {
  circuit: null as StoredCircuitRecord | null,
  projects: new Map<string, StoredProjectRecord>(),
  history: [] as CircuitState[],
  guide: null as StoredGuideRecord | null,
  settings: new Map<string, unknown>(),
  voiceCache: new Map<string, StoredVoiceCacheRecord>(),
  chats: new Map<string, StoredChatRecord>(),
};

export function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    (typeof e.message === 'string' && e.message.toLowerCase().includes('quota'))
  );
}

export function isIndexedDbAvailable(): boolean {
  if (idbUnavailable) return false;
  if (typeof indexedDB === 'undefined') return false;
  return true;
}

export function getLabDb(): SilicoreLabDB | null {
  if (idbUnavailable || typeof indexedDB === 'undefined') {
    return null;
  }
  if (!dbInstance) {
    try {
      dbInstance = new SilicoreLabDB();
    } catch {
      idbUnavailable = true;
      return null;
    }
  }
  return dbInstance;
}

export async function probeIndexedDb(): Promise<boolean> {
  const db = getLabDb();
  if (!db) {
    idbUnavailable = true;
    return false;
  }
  try {
    await db.open();
    return true;
  } catch {
    idbUnavailable = true;
    return false;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function loadCircuitState(): Promise<StoredCircuitRecord | null> {
  const db = getLabDb();
  if (!db) return memoryFallback.circuit;
  try {
    return (await db.circuit.get('current')) ?? memoryFallback.circuit;
  } catch {
    idbUnavailable = true;
    return memoryFallback.circuit;
  }
}

export async function saveCircuitState(
  record: Omit<StoredCircuitRecord, 'id' | 'updatedAt'>
): Promise<DbWriteResult> {
  const full: StoredCircuitRecord = {
    ...record,
    id: 'current',
    updatedAt: Date.now(),
  };
  memoryFallback.circuit = full;

  const db = getLabDb();
  if (!db) return { ok: true };

  try {
    await db.circuit.put(full);
    return { ok: true };
  } catch (err) {
    if (isQuotaError(err)) {
      return {
        ok: false,
        quotaExceeded: true,
        error: 'Browser storage is full. Export a backup or delete unused projects.',
      };
    }
    idbUnavailable = true;
    return { ok: false, error: 'IndexedDB write failed; using temporary memory.' };
  }
}

export async function loadHistorySnapshots(): Promise<CircuitState[]> {
  const db = getLabDb();
  if (!db) return memoryFallback.history.slice(-30);
  try {
    const rows = await db.history.orderBy('seq').toArray();
    return rows.slice(-30).map((r) => r.snapshot);
  } catch {
    return memoryFallback.history.slice(-30);
  }
}

export async function saveHistorySnapshots(snapshots: CircuitState[]): Promise<DbWriteResult> {
  const trimmed = snapshots.slice(-30);
  memoryFallback.history = trimmed;

  const db = getLabDb();
  if (!db) return { ok: true };

  try {
    await db.transaction('rw', db.history, async () => {
      await db.history.clear();
      if (trimmed.length > 0) {
        const now = Date.now();
        await db.history.bulkAdd(
          trimmed.map((snapshot, i) => ({ snapshot, savedAt: now + i }))
        );
      }
    });
    return { ok: true };
  } catch (err) {
    if (isQuotaError(err)) {
      return {
        ok: false,
        quotaExceeded: true,
        error: 'Browser storage is full while saving undo history.',
      };
    }
    return { ok: false, error: 'Failed to persist undo history.' };
  }
}

export async function loadGuideState(): Promise<StoredGuideRecord | null> {
  const db = getLabDb();
  if (!db) return memoryFallback.guide;
  try {
    return (await db.guide.get('current')) ?? memoryFallback.guide;
  } catch {
    return memoryFallback.guide;
  }
}

export async function saveGuideState(
  record: Omit<StoredGuideRecord, 'id' | 'updatedAt'>
): Promise<DbWriteResult> {
  const full: StoredGuideRecord = {
    ...record,
    id: 'current',
    updatedAt: Date.now(),
  };
  memoryFallback.guide = full;

  const db = getLabDb();
  if (!db) return { ok: true };

  try {
    await db.guide.put(full);
    return { ok: true };
  } catch (err) {
    if (isQuotaError(err)) {
      return {
        ok: false,
        quotaExceeded: true,
        error: 'Browser storage is full while saving guide progress.',
      };
    }
    return { ok: false, error: 'Failed to persist guide progress.' };
  }
}

export async function loadSettingValue<T>(id: string): Promise<T | null> {
  const db = getLabDb();
  if (!db) {
    return (memoryFallback.settings.get(id) as T | undefined) ?? null;
  }
  try {
    const row = await db.settings.get(id);
    if (row) return row.value as T;
    return (memoryFallback.settings.get(id) as T | undefined) ?? null;
  } catch {
    return (memoryFallback.settings.get(id) as T | undefined) ?? null;
  }
}

export async function saveSettingValue(id: string, value: unknown): Promise<DbWriteResult> {
  memoryFallback.settings.set(id, value);
  const db = getLabDb();
  if (!db) return { ok: true };
  try {
    await db.settings.put({ id, value, updatedAt: Date.now() });
    return { ok: true };
  } catch (err) {
    if (isQuotaError(err)) {
      return {
        ok: false,
        quotaExceeded: true,
        error: 'Browser storage is full while saving settings.',
      };
    }
    return { ok: false, error: 'Failed to save setting.' };
  }
}

export async function removeSettingValue(id: string): Promise<void> {
  memoryFallback.settings.delete(id);
  const db = getLabDb();
  if (!db) return;
  try {
    await db.settings.delete(id);
  } catch {
    // ignore
  }
}

export async function listProjects(): Promise<StoredProjectRecord[]> {
  const db = getLabDb();
  if (!db) return Array.from(memoryFallback.projects.values());
  try {
    return await db.projects.orderBy('updatedAt').reverse().toArray();
  } catch {
    return Array.from(memoryFallback.projects.values());
  }
}

export async function saveProject(project: StoredProjectRecord): Promise<DbWriteResult> {
  memoryFallback.projects.set(project.id, project);
  const db = getLabDb();
  if (!db) return { ok: true };
  try {
    await db.projects.put(project);
    return { ok: true };
  } catch (err) {
    if (isQuotaError(err)) {
      return {
        ok: false,
        quotaExceeded: true,
        error: 'Browser storage is full. Cannot save project.',
      };
    }
    return { ok: false, error: 'Failed to save project.' };
  }
}

export async function deleteProject(id: string): Promise<void> {
  memoryFallback.projects.delete(id);
  const db = getLabDb();
  if (!db) return;
  try {
    await db.projects.delete(id);
  } catch {
    // ignore
  }
}

export async function exportBackup(): Promise<LabBackupV1> {
  const [circuit, projects, history, guide, settings] = await Promise.all([
    loadCircuitState(),
    listProjects(),
    loadHistorySnapshots(),
    loadGuideState(),
    loadSettingValue<Partial<LabSettings>>('lab-settings'),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    circuit: circuit
      ? {
          circuit: circuit.circuit,
          sw: circuit.sw,
          equation: circuit.equation,
          inputMap: circuit.inputMap,
          outputLed: circuit.outputLed,
          placedExtras: circuit.placedExtras ?? [],
        }
      : null,
    projects,
    history: history.slice(-30),
    guide: guide
      ? {
          plan: guide.plan,
          currentStepIdx: guide.currentStepIdx,
          playbackRate: guide.playbackRate,
        }
      : null,
    settings: settings ?? null,
  };
}

export function validateBackupPayload(raw: unknown): LabBackupV1 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup file must be a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    throw new Error(`Unsupported backup version: ${String(obj.version ?? 'missing')}.`);
  }

  if (obj.circuit !== null && obj.circuit !== undefined) {
    const c = obj.circuit as Record<string, unknown>;
    if (!c.circuit || typeof c.circuit !== 'object') {
      throw new Error('Backup circuit data is invalid.');
    }
    const inner = c.circuit as Record<string, unknown>;
    if (!Array.isArray(inner.ics) || !Array.isArray(inner.wires)) {
      throw new Error('Backup circuit must contain ics and wires arrays.');
    }
    if (!Array.isArray(c.sw) || c.sw.length !== 16) {
      throw new Error('Backup switch state must have 16 entries.');
    }
  }

  if (obj.projects !== undefined && !Array.isArray(obj.projects)) {
    throw new Error('Backup projects field must be an array.');
  }

  if (obj.history !== undefined && !Array.isArray(obj.history)) {
    throw new Error('Backup history field must be an array.');
  }

  return obj as unknown as LabBackupV1;
}

export async function importBackup(rawText: string): Promise<LabBackupV1> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }

  const backup = validateBackupPayload(parsed);

  if (backup.circuit) {
    const res = await saveCircuitState(backup.circuit);
    if (!res.ok && res.quotaExceeded) throw new Error(res.error);
  }

  if (Array.isArray(backup.projects)) {
    for (const proj of backup.projects) {
      if (proj && typeof proj.id === 'string' && typeof proj.name === 'string') {
        await saveProject(proj);
      }
    }
  }

  if (Array.isArray(backup.history)) {
    await saveHistorySnapshots(backup.history.slice(-30));
  }

  if (backup.guide) {
    await saveGuideState(backup.guide);
  }

  if (backup.settings) {
    await saveSettingValue('lab-settings', backup.settings);
  }

  return backup;
}

export async function clearAllLocalData(): Promise<void> {
  memoryFallback.circuit = null;
  memoryFallback.projects.clear();
  memoryFallback.history = [];
  memoryFallback.guide = null;
  memoryFallback.settings.clear();
  memoryFallback.voiceCache.clear();
  memoryFallback.chats.clear();

  const db = getLabDb();
  if (db) {
    try {
      await db.transaction(
        'rw',
        [db.circuit, db.projects, db.history, db.guide, db.settings, db.voiceCache, db.chats],
        async () => {
          await db.circuit.clear();
          await db.projects.clear();
          await db.history.clear();
          await db.guide.clear();
          await db.settings.clear();
          await db.voiceCache.clear();
          await db.chats.clear();
        }
      );
    } catch {
      // ignore
    }
  }

  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('silicore-lab-v2');
      window.localStorage.removeItem('dl-adtkp-lab-v2');
      window.localStorage.removeItem('silicore-lab-settings-v1');
      window.localStorage.removeItem('silicore-gemini-key-v1');
      window.sessionStorage.removeItem('silicore-gemini-key-v1');
    }
  } catch {
    // ignore blocked storage
  }
}

export function hashVoiceCacheKey(speech: string, voice: string, model: string): string {
  const input = `${model}::${voice}::${speech}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `v1-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

const MAX_VOICE_CACHE_BYTES = 12 * 1024 * 1024;
const MAX_VOICE_CACHE_ENTRIES = 45;

export async function getCachedVoiceAudio(id: string): Promise<StoredVoiceCacheRecord | null> {
  const mem = memoryFallback.voiceCache.get(id);
  if (mem) return mem;
  const db = getLabDb();
  if (!db) return null;
  try {
    return (await db.voiceCache.get(id)) ?? null;
  } catch {
    return null;
  }
}

export async function putCachedVoiceAudio(
  id: string,
  audioBase64: string,
  mimeType: string
): Promise<void> {
  const byteSize = audioBase64.length;
  const record: StoredVoiceCacheRecord = {
    id,
    audioBase64,
    mimeType,
    byteSize,
    createdAt: Date.now(),
  };
  memoryFallback.voiceCache.set(id, record);

  const db = getLabDb();
  if (!db) return;
  try {
    await db.voiceCache.put(record);
    const all = await db.voiceCache.orderBy('createdAt').toArray();
    let totalBytes = all.reduce((acc, r) => acc + (r.byteSize || 0), 0);
    let idx = 0;
    while (
      (all.length - idx > MAX_VOICE_CACHE_ENTRIES || totalBytes > MAX_VOICE_CACHE_BYTES) &&
      idx < all.length - 1
    ) {
      const oldest = all[idx];
      await db.voiceCache.delete(oldest.id);
      memoryFallback.voiceCache.delete(oldest.id);
      totalBytes -= oldest.byteSize || 0;
      idx++;
    }
  } catch {
    // ignore cache quota errors
  }
}

export async function clearVoiceCache(): Promise<void> {
  memoryFallback.voiceCache.clear();
  const db = getLabDb();
  if (!db) return;
  try {
    await db.voiceCache.clear();
  } catch {
    // ignore
  }
}

const MAX_STORED_CHATS = 25;
const MAX_MESSAGES_PER_CHAT = 40;

export async function listChats(): Promise<StoredChatRecord[]> {
  const db = getLabDb();
  if (!db) {
    return Array.from(memoryFallback.chats.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  try {
    return await db.chats.orderBy('updatedAt').reverse().toArray();
  } catch {
    return Array.from(memoryFallback.chats.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export async function saveChatRecord(chat: StoredChatRecord): Promise<void> {
  const trimmed: StoredChatRecord = {
    ...chat,
    messages: chat.messages.slice(-MAX_MESSAGES_PER_CHAT),
    updatedAt: chat.updatedAt || Date.now(),
  };
  memoryFallback.chats.set(trimmed.id, trimmed);

  const db = getLabDb();
  if (!db) return;
  try {
    await db.chats.put(trimmed);
    const all = await db.chats.orderBy('updatedAt').reverse().toArray();
    if (all.length > MAX_STORED_CHATS) {
      for (const extra of all.slice(MAX_STORED_CHATS)) {
        await db.chats.delete(extra.id);
        memoryFallback.chats.delete(extra.id);
      }
    }
  } catch {
    // ignore
  }
}

export async function renameChatRecord(id: string, title: string): Promise<void> {
  const clean = title.trim().slice(0, 80);
  if (!clean) return;
  const mem = memoryFallback.chats.get(id);
  if (mem) {
    memoryFallback.chats.set(id, { ...mem, title: clean, updatedAt: Date.now() });
  }
  const db = getLabDb();
  if (!db) return;
  try {
    const existing = await db.chats.get(id);
    if (existing) {
      await db.chats.put({ ...existing, title: clean, updatedAt: Date.now() });
    }
  } catch {
    // ignore
  }
}

export async function deleteChatRecord(id: string): Promise<void> {
  memoryFallback.chats.delete(id);
  const db = getLabDb();
  if (!db) return;
  try {
    await db.chats.delete(id);
  } catch {
    // ignore
  }
}

export async function clearAllChats(): Promise<void> {
  memoryFallback.chats.clear();
  const db = getLabDb();
  if (!db) return;
  try {
    await db.chats.clear();
  } catch {
    // ignore
  }
}

export function resetDbForTests(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  idbUnavailable = false;
  memoryFallback.circuit = null;
  memoryFallback.projects.clear();
  memoryFallback.history = [];
  memoryFallback.guide = null;
  memoryFallback.settings.clear();
  memoryFallback.voiceCache.clear();
  memoryFallback.chats.clear();
}
