import { PRESETS, checkPreset, isPresetName, normalizePreset, type Preset, type PresetName } from '../../shared/presets';
import type { Validator } from './core/Control';
import { Formatters, type TextInputFormatter } from './security/formatters';
import type { TextInputOptions } from './controls/TextInput';

export { PRESETS, PRESET_NAMES, checkPreset, normalizePreset, isPresetName, type Preset, type PresetName } from '../../shared/presets';
export { luhnValid, verhoeffValid, ibanValid, gstinValid, cpfValid } from '../../shared/presets';

/** A control validator for a preset. Its analytics code is 'preset'. */
export function presetValidator(name: PresetName, message?: string): Validator<string> {
  if (!isPresetName(name)) throw new Error(`Unknown preset "${String(name)}"`);
  const v: Validator<string> = (value) => checkPreset(name, typeof value === 'string' ? value : '', message);
  v.code = 'preset';
  return v;
}

/**
 * Text field options for a preset: allowed characters, length, keyboard, case and the check.
 * Your own options win, and your validators run after the preset's.
 *
 *   new TextInput(ui, presetOptions('in.pan', { name: 'pan', label: 'PAN', required: true }))
 */
export function presetOptions<T extends Partial<TextInputOptions>>(name: PresetName, opts: T & { presetMessage?: string }): T {
  const p: Preset = PRESETS[name];
  if (!p) throw new Error(`Unknown preset "${String(name)}"`);
  const { presetMessage, ...rest } = opts;
  const formatters: TextInputFormatter[] = [];
  if (p.upper) formatters.push(Formatters.upperCase());
  if (p.lower) formatters.push(Formatters.lowerCase());
  return {
    allow: p.allow,
    maxLength: p.maxLength,
    ...(p.inputMode ? { inputMode: p.inputMode } : {}),
    ...(p.placeholder ? { placeholder: p.placeholder } : {}),
    ...rest,
    formatters: [...formatters, ...(rest.formatters ?? [])],
    validators: [presetValidator(name, presetMessage), ...(rest.validators ?? [])],
  } as unknown as T;
}

/** The submitted value for a preset field: separators removed and case folded. */
export function presetValue(name: PresetName, value: string): string {
  return normalizePreset(name, value);
}
