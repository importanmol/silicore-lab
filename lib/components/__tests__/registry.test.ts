import { describe, expect, it } from 'vitest';
import {
  COMPONENT_REGISTRY,
  COMPONENT_BY_ID,
  ComponentEntrySchema,
  searchComponents,
} from '../registry';

describe('Component Library Registry (Single Source of Truth)', () => {
  it('validates every component against the Zod schema and has unique IDs', () => {
    expect(COMPONENT_REGISTRY.length).toBeGreaterThan(75);
    const ids = new Set<string>();
    for (const comp of COMPONENT_REGISTRY) {
      const parsed = ComponentEntrySchema.safeParse(comp);
      expect(parsed.success, `Zod validation failed for ${comp.id}`).toBe(true);
      expect(ids.has(comp.id), `Duplicate ID ${comp.id}`).toBe(false);
      ids.add(comp.id);
    }
  });

  it('ensures every component has sequential 1..N pin numbering matching footprint.pinCount', () => {
    for (const comp of COMPONENT_REGISTRY) {
      expect(comp.pins.length, `${comp.id} pinCount mismatch`).toBe(comp.footprint.pinCount);
      comp.pins.forEach((pin, idx) => {
        expect(pin.number, `${comp.id} pin ${idx} number`).toBe(idx + 1);
        expect(pin.name.trim().length).toBeGreaterThan(0);
        expect(pin.description.trim().length).toBeGreaterThan(0);
        expect(pin.descriptionHi.trim().length).toBeGreaterThan(0);
      });
    }
  });

  it('verifies every IC has exactly one VCC pin and one GND pin', () => {
    const ics = COMPONENT_REGISTRY.filter((c) => c.kind === 'ic');
    expect(ics.length).toBeGreaterThanOrEqual(45);

    for (const ic of ics) {
      const vccPins = ic.pins.filter((p) => p.type === 'vcc');
      const gndPins = ic.pins.filter((p) => p.type === 'gnd');
      expect(vccPins.length, `${ic.id} (${ic.partNumber}) must have exactly 1 VCC pin`).toBe(1);
      expect(gndPins.length, `${ic.id} (${ic.partNumber}) must have exactly 1 GND pin`).toBe(1);
      expect(ic.pins.length % 2, `${ic.id} DIP package must have even pin count`).toBe(0);
    }
  });

  it('verifies every truth table has exactly 2^N rows and valid input/output lengths', () => {
    const gateICs = COMPONENT_REGISTRY.filter((c) => c.behavior.kind === 'truthTable');
    expect(gateICs.length).toBeGreaterThanOrEqual(12);

    for (const comp of gateICs) {
      if (comp.behavior.kind !== 'truthTable') continue;
      const expectedRows = 1 << comp.behavior.inputs.length;
      expect(comp.behavior.rows.length, `${comp.id} truth table row count`).toBe(expectedRows);

      const seenInputCombos = new Set<string>();
      for (const row of comp.behavior.rows) {
        expect(row.in.length).toBe(comp.behavior.inputs.length);
        expect(row.out.length).toBe(comp.behavior.outputs.length);
        const key = row.in.join('');
        expect(seenInputCombos.has(key), `${comp.id} duplicate truth table row ${key}`).toBe(false);
        seenInputCombos.add(key);
      }
    }
  });

  it('verifies well-known non-standard power pinouts (7476, 7490, 7483, NE555)', () => {
    const ic7476 = COMPONENT_BY_ID.get('ic-7476')!;
    expect(ic7476.pins.find((p) => p.type === 'vcc')?.number).toBe(5);
    expect(ic7476.pins.find((p) => p.type === 'gnd')?.number).toBe(13);

    const ic7490 = COMPONENT_BY_ID.get('ic-7490')!;
    expect(ic7490.pins.find((p) => p.type === 'vcc')?.number).toBe(5);
    expect(ic7490.pins.find((p) => p.type === 'gnd')?.number).toBe(10);

    const ic7483 = COMPONENT_BY_ID.get('ic-7483')!;
    expect(ic7483.pins.find((p) => p.type === 'vcc')?.number).toBe(5);
    expect(ic7483.pins.find((p) => p.type === 'gnd')?.number).toBe(12);

    const ne555 = COMPONENT_BY_ID.get('ic-ne555')!;
    expect(ne555.pins.find((p) => p.type === 'vcc')?.number).toBe(8);
    expect(ne555.pins.find((p) => p.type === 'gnd')?.number).toBe(1);
  });

  it('supports fuzzy search across part numbers, English names, tags, and Hindi Devanagari', () => {
    const nandResults = searchComponents('NAND');
    expect(nandResults.some((c) => c.id === 'ic-7400')).toBe(true);

    const numResults = searchComponents('7400');
    expect(numResults[0]?.id).toBe('ic-7400');

    const hindiInverterResults = searchComponents('इन्वर्टर');
    expect(hindiInverterResults.some((c) => c.id === 'ic-7404')).toBe(true);

    const hindiResistorResults = searchComponents('प्रतिरोधक');
    expect(hindiResistorResults.some((c) => c.category === 'passive-resistors')).toBe(true);
  });
});
