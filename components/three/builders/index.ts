import type { ComponentEntry } from '@/lib/components/schema';
import { buildDipIC } from './dip-ic';
import { buildAxialResistor, computeResistorBands, type ResistorColorBand } from './resistor';
import { buildCeramicCapacitor, buildElectrolyticCapacitor } from './capacitor';
import { buildLed5mm, buildLedBarGraph, buildSevenSegmentDisplay } from './led-display';
import {
  buildAxialDiode,
  buildDipSwitchBank,
  buildInductor,
  buildPotentiometer,
  buildPushButton,
  buildSourceOrTool,
  buildToggleSwitch,
  buildTransistorTO92,
} from './switches-semis';
import {
  type BuilderOptions,
  type BuiltComponent3D,
  disposeThreeGroup,
  PITCH,
  type PinAttachmentPoint,
} from './types';

export {
  computeResistorBands,
  disposeThreeGroup,
  PITCH,
  type BuilderOptions,
  type BuiltComponent3D,
  type PinAttachmentPoint,
  type ResistorColorBand,
};

/**
 * Single factory dispatcher returning a grounded, parametric 3D THREE.Group
 * with exported local & world pin attachment points for any component in COMPONENT_REGISTRY.
 */
export function buildComponent3D(
  component: ComponentEntry,
  options: BuilderOptions = {}
): BuiltComponent3D {
  switch (component.modelKey) {
    case 'dip-ic':
      return buildDipIC(component, options);
    case 'resistor-axial':
      return buildAxialResistor(component, options);
    case 'capacitor-ceramic':
      return buildCeramicCapacitor(component, options);
    case 'capacitor-electrolytic':
      return buildElectrolyticCapacitor(component, options);
    case 'led-5mm':
      return buildLed5mm(component, options);
    case 'seven-segment':
      return buildSevenSegmentDisplay(component, options);
    case 'led-bar':
      return buildLedBarGraph(component, options);
    case 'toggle-switch':
      return buildToggleSwitch(component);
    case 'dip-switch':
      return buildDipSwitchBank(component);
    case 'push-button':
    case 'pulser':
      return buildPushButton(component);
    case 'potentiometer':
    case 'rotary-switch':
      return buildPotentiometer(component, options);
    case 'diode-axial':
      return buildAxialDiode(component);
    case 'transistor-to92':
      return buildTransistorTO92(component, options);
    case 'inductor':
      return buildInductor(component);
    case 'source-module':
    case 'jumper-wire':
    case 'probe-tool':
    default:
      return buildSourceOrTool(component, options);
  }
}
