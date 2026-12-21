/**
 * Live interactive mini-playgrounds injected under each control section in
 * Guide §5 (/docs/guide/controls-reference/). Built to /js/control-playgrounds.js.
 */
import { Secret, mountPixiForm, type FieldConfig, type PixiFormHandle } from '../src/lib';
import '../src/lib/signature';

interface ControlDemo {
  /** Prefix of the heading id (e.g. '51-textinput'). */
  prefix: string;
  field: FieldConfig;
  hint?: string;
}

const DEMOS: ControlDemo[] = [
  {
    prefix: '51-textinput',
    field: { type: 'text', name: 'fullName', label: 'Full name', placeholder: 'Ada Lovelace', required: true, maxLength: 60 },
  },
  {
    prefix: '52-textarea',
    field: { type: 'textarea', name: 'bio', label: 'Bio', placeholder: 'Tell us about your project…', rows: 3, maxLength: 240, showCounter: true },
  },
  {
    prefix: '53-passwordinput',
    field: { type: 'password', name: 'password', label: 'Password', placeholder: 'At least 12 characters', required: true, strengthMeter: true },
    hint: 'Password values remain Secret handles (never plaintext DOM strings).',
  },
  {
    prefix: '54-checkbox',
    field: { type: 'checkbox', name: 'terms', label: 'I accept the terms of service', required: true },
  },
  {
    prefix: '55-switch',
    field: { type: 'switch', name: 'updates', label: 'Receive security advisories', value: true },
  },
  {
    prefix: '56-radiogroup',
    field: {
      type: 'radio',
      name: 'plan',
      label: 'Plan',
      value: 'pro',
      direction: 'horizontal',
      options: [
        { value: 'free', label: 'Free' },
        { value: 'pro', label: 'Pro' },
        { value: 'team', label: 'Team' },
      ],
    },
  },
  {
    prefix: '57-select',
    field: {
      type: 'select',
      name: 'country',
      label: 'Region',
      placeholder: 'Choose region…',
      options: [
        { value: 'in', label: 'India' },
        { value: 'us', label: 'United States' },
        { value: 'gb', label: 'United Kingdom' },
        { value: 'de', label: 'Germany' },
        { value: 'jp', label: 'Japan' },
      ],
    },
  },
  {
    prefix: '58-slider',
    field: { type: 'slider', name: 'volume', label: 'Volume', min: 0, max: 100, step: 5, value: 45, format: (v: number) => `${v}%` },
  },
  {
    prefix: '59-button',
    field: { type: 'text', name: 'preview', label: 'Preview input', placeholder: 'Type then click Submit below' },
    hint: 'Built-in Submit & Reset buttons render at the bottom of the form.',
  },
  {
    prefix: '510-humancheck',
    field: { type: 'humancheck', name: 'human', label: 'Quick verification' },
    hint: 'HumanCheck returns true when solved and is omitted from submitted values.',
  },
  {
    prefix: '511-otpinput',
    field: { type: 'otp', name: 'code', label: 'One-time code', length: 6, groupSize: 3 },
    hint: 'Sensitive credential stored in wipeable memory.',
  },
  {
    prefix: '512-datepicker',
    field: { type: 'date', name: 'meeting', label: 'Schedule date', min: 'today', time: { step: 30, hour12: true, defaultTime: '10:00' } },
  },
  {
    prefix: '513-phoneinput',
    field: { type: 'phone', name: 'mobile', label: 'Mobile number', defaultCountry: 'IN', preferredCountries: ['IN', 'US', 'GB'] },
  },
  {
    prefix: '514-signaturepad',
    field: { type: 'signature', name: 'signature', label: 'Signature', height: 120, placeholder: 'Sign with mouse or touch' },
  },
];

function formatValue(v: unknown): string {
  if (v instanceof Secret) return `Secret(length=${v.length})`;
  if (v === undefined || v === null || v === '') return '(empty)';
  if (typeof v === 'string') return v.length > 72 ? `${v.slice(0, 69)}… (${v.length} chars)` : v;
  return JSON.stringify(v);
}

const headings = Array.from(document.querySelectorAll<HTMLHeadingElement>('#content h3[id]'));

for (const demo of DEMOS) {
  const h3 = headings.find((h) => h.id.startsWith(demo.prefix));
  if (!h3) continue;

  const wrap = document.createElement('section');
  wrap.className = 'ctrl-play';
  wrap.setAttribute('aria-label', `Interactive playground: ${h3.textContent?.replace(/#$/, '').trim() ?? demo.field.type}`);

  const bar = document.createElement('div');
  bar.className = 'ctrl-play-bar';

  const title = document.createElement('span');
  title.className = 'ctrl-play-title';
  title.textContent = 'Interactive preview';

  const actions = document.createElement('div');
  actions.className = 'ctrl-play-actions';

  let mode: 'light' | 'dark' | 'auto' = 'auto';
  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'ctrl-play-btn';
  modeBtn.textContent = 'Theme: Auto';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'ctrl-play-btn';
  resetBtn.textContent = 'Reset';

  actions.append(modeBtn, resetBtn);
  bar.append(title, actions);

  const host = document.createElement('div');
  host.className = 'ctrl-play-host';

  const out = document.createElement('div');
  out.className = 'ctrl-play-out';
  const outLabel = document.createElement('strong');
  outLabel.textContent = 'Value: ';
  const outCode = document.createElement('code');
  outCode.textContent = '(empty)';
  out.append(outLabel, outCode);

  if (demo.hint) {
    const hint = document.createElement('small');
    hint.className = 'ctrl-play-hint';
    hint.textContent = ` · ${demo.hint}`;
    out.append(hint);
  }

  wrap.append(bar, host, out);
  h3.insertAdjacentElement('afterend', wrap);

  let formHandle: PixiFormHandle | null = null;
  const fieldName = demo.field.type === 'group' ? '' : ((demo.field as { name?: string }).name ?? '');

  const syncReadout = () => {
    if (!formHandle || !fieldName) return;
    outCode.textContent = formatValue(formHandle.get(fieldName)?.getValue());
  };

  void mountPixiForm(host, {
    load: 'visible',
    loadMargin: '180px',
    card: false,
    privacyScreen: false,
    toasts: false,
    maxWidth: 460,
    theme: 'indigo',
    mode,
    form: { botGuard: false, rateLimit: false },
    fields: [demo.field],
    submitText: demo.prefix === '59-button' ? 'Submit preview' : 'Validate',
    resetText: '',
    on: {
      load: () => syncReadout(),
      change: () => syncReadout(),
      reset: () => syncReadout(),
      invalid: () => syncReadout(),
    },
    onSubmit: async (vals) => {
      outCode.textContent = formatValue(vals[fieldName]);
      return { ok: true, message: 'OK' };
    },
  }).then((h) => {
    formHandle = h;
    syncReadout();
  });

  modeBtn.addEventListener('click', () => {
    mode = mode === 'auto' ? 'light' : mode === 'light' ? 'dark' : 'auto';
    modeBtn.textContent = `Theme: ${mode[0].toUpperCase()}${mode.slice(1)}`;
    formHandle?.setTheme('indigo', mode);
  });

  resetBtn.addEventListener('click', () => {
    formHandle?.reset();
    syncReadout();
  });
}
