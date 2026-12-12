import { z } from 'zod';
import {
  type CategoryId,
  type ComponentEntry,
  ComponentEntrySchema,
  LIBRARY_FOLDERS,
  type LibraryFolder,
} from './schema';
import { LOGIC_GATE_ICS } from './ics/logic-gates';
import { FLIP_FLOP_ICS } from './ics/flip-flops';
import { COUNTER_ICS } from './ics/counters';
import { SHIFT_REGISTER_ICS } from './ics/shift-registers';
import { DECODER_ENCODER_ICS } from './ics/decoders-encoders';
import { MUX_DEMUX_ICS } from './ics/mux-demux';
import { ARITHMETIC_ICS } from './ics/arithmetic';
import { MEMORY_ICS } from './ics/memory';
import { TIMERS_MISC_ICS } from './ics/timers-misc';
import { PASSIVE_AND_MISC_COMPONENTS } from './passive';

export * from './schema';

const RAW_COMPONENTS: ComponentEntry[] = [
  ...LOGIC_GATE_ICS,
  ...FLIP_FLOP_ICS,
  ...COUNTER_ICS,
  ...SHIFT_REGISTER_ICS,
  ...DECODER_ENCODER_ICS,
  ...MUX_DEMUX_ICS,
  ...ARITHMETIC_ICS,
  ...MEMORY_ICS,
  ...TIMERS_MISC_ICS,
  ...PASSIVE_AND_MISC_COMPONENTS,
];

/**
 * Startup validation using Zod. Guarantees every component in the registry
 * matches the schema, has unique IDs, sequential pin numbering, and exact truth table rows.
 */
function validateRegistry(entries: ComponentEntry[]): ComponentEntry[] {
  const validated = z.array(ComponentEntrySchema).parse(entries);
  const seenIds = new Set<string>();

  for (const item of validated) {
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate component id detected in registry: ${item.id}`);
    }
    seenIds.add(item.id);

    if (item.pins.length !== item.footprint.pinCount) {
      throw new Error(
        `Pin count mismatch for ${item.id}: footprint.pinCount=${item.footprint.pinCount}, pins.length=${item.pins.length}`
      );
    }

    for (let i = 0; i < item.pins.length; i++) {
      if (item.pins[i].number !== i + 1) {
        throw new Error(
          `Non-sequential pin numbering on ${item.id} at index ${i}: expected ${i + 1}, got ${item.pins[i].number}`
        );
      }
    }

    if (item.behavior.kind === 'truthTable') {
      const expectedRows = 1 << item.behavior.inputs.length;
      if (item.behavior.rows.length !== expectedRows) {
        throw new Error(
          `Truth table row count mismatch on ${item.id}: expected ${expectedRows}, got ${item.behavior.rows.length}`
        );
      }
    }
  }

  return validated;
}

export const COMPONENT_REGISTRY: readonly ComponentEntry[] = Object.freeze(
  validateRegistry(RAW_COMPONENTS)
);

export const COMPONENT_BY_ID: ReadonlyMap<string, ComponentEntry> = new Map(
  COMPONENT_REGISTRY.map((c) => [c.id, c])
);

export const COMPONENT_BY_PART: ReadonlyMap<string, ComponentEntry> = new Map(
  COMPONENT_REGISTRY.map((c) => [c.partNumber.toUpperCase(), c])
);

export const COMPONENTS_BY_CATEGORY: ReadonlyMap<CategoryId, ComponentEntry[]> = (() => {
  const map = new Map<CategoryId, ComponentEntry[]>();
  for (const item of COMPONENT_REGISTRY) {
    const arr = map.get(item.category);
    if (arr) arr.push(item);
    else map.set(item.category, [item]);
  }
  return map;
})();

export function getComponentById(id: string): ComponentEntry | undefined {
  return COMPONENT_BY_ID.get(id);
}

export function getComponentByPartNumber(partNumber: string): ComponentEntry | undefined {
  return COMPONENT_BY_PART.get(partNumber.trim().toUpperCase());
}

/**
 * Lightweight fuzzy scorer supporting English, part numbers, tags, and Devanagari Hindi.
 * Returns score > 0 on match (higher = better match), 0 when no match.
 */
export function scoreComponentMatch(component: ComponentEntry, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const part = component.partNumber.toLowerCase();
  const name = component.name.toLowerCase();
  const shortName = component.shortName.toLowerCase();
  const desc = component.description.toLowerCase();
  const descHi = component.descriptionHi.toLowerCase();
  const tags = component.tags.map((t) => t.toLowerCase());
  const used = component.commonlyUsedIn.map((u) => u.toLowerCase());

  if (part === q) return 120;
  if (part.startsWith(q)) return 100;
  if (part.includes(q)) return 85;
  if (shortName.includes(q)) return 80;
  if (name.includes(q)) return 72;
  if (tags.some((t) => t === q)) return 95;
  if (tags.some((t) => t.includes(q))) return 70;
  if (descHi.includes(q) || desc.includes(q)) return 55;
  if (used.some((u) => u.includes(q))) return 45;

  // Subsequence fuzzy match on part + name + tags (handles typos like "740" or "flpflp")
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    const combined = `${part} ${name} ${shortName} ${tags.join(' ')} ${descHi}`;
    if (tokens.every((tok) => combined.includes(tok))) return 65;
  }

  const hay = `${part} ${shortName} ${name} ${tags.join(' ')}`;
  let qi = 0;
  let consecutive = 0;
  let bonus = 0;
  for (let i = 0; i < hay.length && qi < q.length; i++) {
    if (hay[i] === q[qi]) {
      qi++;
      consecutive++;
      bonus += consecutive > 1 ? 2 : 1;
    } else {
      consecutive = 0;
    }
  }
  if (qi === q.length && q.length >= 2) {
    return Math.min(40, 12 + bonus);
  }

  return 0;
}

export function searchComponents(query: string): ComponentEntry[] {
  const q = query.trim();
  if (!q) return [...COMPONENT_REGISTRY];
  return COMPONENT_REGISTRY.map((c) => ({ c, score: scoreComponentMatch(c, q) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.c);
}

export function countFolderItems(folder: LibraryFolder, allowedIds?: Set<string>): number {
  let total = 0;
  if (folder.categoryId) {
    const items = COMPONENTS_BY_CATEGORY.get(folder.categoryId) ?? [];
    total += allowedIds ? items.filter((i) => allowedIds.has(i.id)).length : items.length;
  }
  if (folder.children) {
    for (const child of folder.children) {
      total += countFolderItems(child, allowedIds);
    }
  }
  return total;
}

export { LIBRARY_FOLDERS };
