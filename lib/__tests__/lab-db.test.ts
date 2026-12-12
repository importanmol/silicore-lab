import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAllChats,
  clearAllLocalData,
  clearVoiceCache,
  deleteChatRecord,
  exportBackup,
  getCachedVoiceAudio,
  hashVoiceCacheKey,
  importBackup,
  listChats,
  loadCircuitState,
  loadGuideState,
  loadHistorySnapshots,
  putCachedVoiceAudio,
  renameChatRecord,
  resetDbForTests,
  saveChatRecord,
  saveCircuitState,
  saveGuideState,
  saveHistorySnapshots,
  validateBackupPayload,
} from '../lab-db';
import type { CircuitState } from '../circuit-types';

describe('lab-db IndexedDB persistence', () => {
  beforeEach(async () => {
    resetDbForTests();
    await clearAllLocalData();
  });

  it('saves and restores circuit state', async () => {
    const circuit: CircuitState = {
      ics: [{ id: 'ic-1', type: '7408', board: 0, col: 10 }],
      wires: [{ id: 'w-1', a: 't:vcc0', b: 'r:tp:20', color: 'red' }],
    };
    const res = await saveCircuitState({
      circuit,
      sw: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      equation: 'A · B',
      inputMap: { A: 9, B: 8 },
      outputLed: 9,
      placedExtras: [],
    });
    expect(res.ok).toBe(true);

    const loaded = await loadCircuitState();
    expect(loaded?.circuit.ics).toHaveLength(1);
    expect(loaded?.circuit.wires).toHaveLength(1);
    expect(loaded?.equation).toBe('A · B');
    expect(loaded?.sw[0]).toBe(1);
  });

  it('keeps only the last 30 undo history snapshots', async () => {
    const snapshots: CircuitState[] = Array.from({ length: 45 }, (_, i) => ({
      ics: [{ id: `ic-${i}`, type: '7408', board: 0, col: 10 }],
      wires: [],
    }));

    await saveHistorySnapshots(snapshots);
    const loaded = await loadHistorySnapshots();
    expect(loaded).toHaveLength(30);
    expect(loaded[0].ics[0].id).toBe('ic-15');
    expect(loaded[29].ics[0].id).toBe('ic-44');
  });

  it('exports and imports a validated versioned JSON backup', async () => {
    await saveCircuitState({
      circuit: {
        ics: [{ id: 'ic-99', type: '7432', board: 1, col: 20 }],
        wires: [],
      },
      sw: new Array(16).fill(0),
      equation: 'A + B',
      inputMap: { A: 9, B: 8 },
      outputLed: 9,
      placedExtras: [],
    });
    await saveGuideState({
      plan: null,
      currentStepIdx: 2,
      playbackRate: 1.25,
    });

    const backup = await exportBackup();
    const jsonText = JSON.stringify(backup);

    await clearAllLocalData();
    expect(await loadCircuitState()).toBeNull();

    await importBackup(jsonText);
    const restoredCircuit = await loadCircuitState();
    const restoredGuide = await loadGuideState();

    expect(restoredCircuit?.circuit.ics[0].id).toBe('ic-99');
    expect(restoredCircuit?.equation).toBe('A + B');
    expect(restoredGuide?.currentStepIdx).toBe(2);
    expect(restoredGuide?.playbackRate).toBe(1.25);
  });

  it('rejects malformed or unsupported backup payloads', () => {
    expect(() => validateBackupPayload({ version: 99 })).toThrow(/Unsupported backup version/);
    expect(() =>
      validateBackupPayload({
        version: 1,
        circuit: { circuit: { ics: 'bad', wires: [] }, sw: [] },
      })
    ).toThrow();
  });

  it('caches and clears Gemini voice audio by hash key', async () => {
    const key = hashVoiceCacheKey('अब हम ब्रेडबोर्ड पर।', 'Kore', 'gemini-3.8-flash-lite-tts');
    await putCachedVoiceAudio(key, 'UklGRg==', 'audio/wav');
    const hit = await getCachedVoiceAudio(key);
    expect(hit?.audioBase64).toBe('UklGRg==');
    expect(hit?.mimeType).toBe('audio/wav');

    await clearVoiceCache();
    expect(await getCachedVoiceAudio(key)).toBeNull();
  });

  it('saves, lists, renames, deletes, and clears Doubt Chat history', async () => {
    await saveChatRecord({
      id: 'chat-1',
      title: 'Pin 14 doubt',
      messages: [
        { id: 'u1', role: 'user', content: 'Pin 14 kyun hai?', timestamp: 1000 },
        { id: 'a1', role: 'assistant', content: 'Pin 14 +5V VCC hai.', timestamp: 1001 },
      ],
      updatedAt: 1001,
    });
    let chats = await listChats();
    expect(chats).toHaveLength(1);
    expect(chats[0].title).toBe('Pin 14 doubt');

    await renameChatRecord('chat-1', 'VCC Pin 14');
    chats = await listChats();
    expect(chats[0].title).toBe('VCC Pin 14');

    await deleteChatRecord('chat-1');
    expect(await listChats()).toHaveLength(0);

    await saveChatRecord({
      id: 'chat-2',
      title: 'Test',
      messages: [],
      updatedAt: 2000,
    });
    await clearAllChats();
    expect(await listChats()).toHaveLength(0);
  });
});
