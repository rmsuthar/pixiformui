/** Built-in chrome locale packs (pixiformui/locales).  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLocale, createLocalePack, getLocalePack, LOCALE_NAMES, registerLocalePack } from '../src/lib/locales/index.ts';

test('getLocalePack resolves regional tags to base packs and falls back to en', () => {
  assert.ok(LOCALE_NAMES.includes('en') && LOCALE_NAMES.includes('hi') && LOCALE_NAMES.includes('es'));
  assert.equal(getLocalePack('pt-BR').locale, 'pt');
  assert.equal(getLocalePack('fr-CA').submitText, 'Envoyer');
  assert.equal(getLocalePack('xx-UNKNOWN').locale, 'en');
});

test('applyLocale localizes built-in chrome, dates, humanCheck, placeholders, and presets without mutating or clobbering', () => {
  const original: Record<string, unknown> = {
    title: 'Sign up',
    fields: [
      { type: 'email', name: 'email', label: 'Correo', required: true },
      { type: 'date', name: 'dob', label: 'Nacimiento' },
      { type: 'select', name: 'plan', label: 'Plan', options: [{ value: 'a', label: 'A' }] },
      { type: 'humanCheck', name: 'hc', label: 'Control' },
      { type: 'text', name: 'custom', label: 'Nota', required: true, requiredMessage: 'Custom required' },
    ],
    steps: [
      {
        title: 'Step 1',
        fields: [{ type: 'text', name: 'pan', label: 'PAN', preset: 'card.number' }],
      },
    ],
  };

  const localized = applyLocale(original, 'es');
  assert.equal(original.submitText, undefined, 'input config is never mutated');
  assert.equal(localized.submitText, 'Enviar');
  assert.equal(localized.nextText, 'Siguiente');
  assert.equal(localized.backText, 'Atrás');
  assert.equal(localized.stepLabel, 'Paso {n} de {total}');

  const [email, dob, plan, hc, custom] = localized.fields as Record<string, unknown>[];
  assert.equal(email.requiredMessage, 'Correo es obligatorio.');
  assert.match(String(email.presetMessage), /correo electrónico/i);
  assert.equal(dob.locale, 'es');
  assert.equal(dob.placeholder, 'Elige una fecha');
  assert.equal(plan.placeholder, 'Seleccionar…');
  assert.equal(hc.prompt, 'Desliza hasta la marca');
  assert.equal(custom.requiredMessage, 'Custom required', 'explicit messages are preserved');

  const stepField = ((localized.steps as Record<string, unknown>[])[0].fields as Record<string, unknown>[])[0];
  assert.match(String(stepField.presetMessage), /tarjeta/i);
});

test('registerLocalePack allows extending and registering custom community locales', () => {
  const it = createLocalePack('it', { submitText: 'Invia', required: '{label} è obbligatorio.' });
  assert.equal(it.backText, 'Back');
  registerLocalePack('it', { submitText: 'Invia', required: '{label} è obbligatorio.' });
  const out = applyLocale<Record<string, unknown>>({ fields: [{ type: 'text', name: 'name', label: 'Nome', required: true }] }, 'it-IT');
  assert.equal(out.submitText, 'Invia');
  assert.equal((out.fields as Record<string, unknown>[])[0].requiredMessage, 'Nome è obbligatorio.');
});
