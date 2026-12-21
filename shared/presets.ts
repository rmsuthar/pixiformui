/**
 * Ready-made validations for common identifiers: email, US SSN, Aadhaar, PAN, GSTIN,
 * IFSC, postcodes, card numbers, IBAN and more.
 *
 * Use one on a text field with `preset: 'in.pan'`. It sets the allowed characters, the
 * maximum length, the keyboard and upper-casing, and checks the whole value, including
 * check digits where the format has them (Aadhaar, GSTIN, card numbers, IBAN, CPF, SIN).
 * Your server should run the same check: `checkPreset(name, value)` (or `preset` on a
 * FieldRule, which validateValue applies).
 *
 * A preset checks the format only. It can't tell whether the number was really issued
 * to this person; verify that with the issuing service where it matters.
 *
 * Dependency-free and erasable TypeScript only, so Node can run it with type stripping.
 */

export type PresetInputMode = 'text' | 'email' | 'tel' | 'numeric' | 'url' | 'decimal';

export interface Preset {
  /** Human name, for builders and docs. */
  label: string;
  /** Shown when the value doesn't match. Never contains the value. */
  message: string;
  /** Characters allowed while typing (tested one at a time). */
  allow: RegExp;
  maxLength: number;
  inputMode?: PresetInputMode;
  /** Upper-case (or lower-case) as the person types. */
  upper?: boolean;
  lower?: boolean;
  placeholder?: string;
  /** Separators people commonly type (spaces, dashes) that are removed before checking. */
  strip?: RegExp;
  /** Checks the value after `strip` and case folding. */
  test: (value: string) => boolean;
}

// ------------------------------------------------------------------ check-digit helpers
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** Verhoeff check (Aadhaar). `digits` includes the check digit. */
export function verhoeffValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let c = 0;
  const n = digits.length;
  for (let i = 0; i < n; i++) c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digits.charCodeAt(n - 1 - i) - 48]];
  return c === 0;
}

/** Luhn (mod 10) check: card numbers, Canadian SIN, IMEI. */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** ISO 13616 mod-97 check (IBAN). */
export function ibanValid(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const len = IBAN_LENGTHS[iban.slice(0, 2)];
  if (len !== undefined && iban.length !== len) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of v) rem = (rem * 10 + (d.charCodeAt(0) - 48)) % 97;
  }
  return rem === 1;
}

/** IBAN lengths for common countries; others only need 15–34 characters and a valid check. */
const IBAN_LENGTHS: Record<string, number> = {
  AD: 24, AE: 23, AT: 20, BE: 16, BG: 22, BH: 22, BR: 29, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18,
  EE: 20, EG: 29, ES: 24, FI: 18, FR: 27, GB: 22, GR: 27, HR: 21, HU: 28, IE: 22, IL: 23, IS: 26,
  IT: 27, KW: 30, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PK: 24, PL: 28,
  PT: 25, QA: 29, RO: 24, SA: 24, SE: 24, SI: 19, SK: 24, TR: 26,
};

const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** GSTIN: 2-digit state code, PAN, entity number, 'Z', check character (mod 36). */
export function gstinValid(g: string): boolean {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  const state = +g.slice(0, 2);
  if (!((state >= 1 && state <= 38) || state === 97 || state === 99)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = GST_CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36] === g[14];
}

/** Brazilian CPF with both check digits. */
export function cpfValid(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const check = (len: number) => {
    let s = 0;
    for (let i = 0; i < len; i++) s += (d.charCodeAt(i) - 48) * (len + 1 - i);
    return ((s * 10) % 11) % 10;
  };
  return check(9) === +d[9] && check(10) === +d[10];
}

/** US Social Security Number rules: no 000/666/900-999 area, 00 group or 0000 serial. */
function ssnValid(d: string): boolean {
  if (!/^\d{9}$/.test(d)) return false;
  const area = +d.slice(0, 3);
  if (area === 0 || area === 666 || area >= 900) return false;
  if (d.slice(3, 5) === '00' || d.slice(5) === '0000') return false;
  // Numbers published in advertising, never valid for a person.
  return d !== '078051120' && d !== '219099999' && d !== '123456789';
}

function cardExpiryValid(v: string, now = new Date()): boolean {
  const m = /^(0[1-9]|1[0-2])\/?(\d{2})$/.exec(v);
  if (!m) return false;
  const month = +m[1];
  const year = 2000 + +m[2];
  const nowKey = now.getFullYear() * 12 + now.getMonth();
  const key = year * 12 + (month - 1);
  return key >= nowKey && key <= nowKey + 20 * 12;
}

function ipv4Valid(v: string): boolean {
  const parts = v.split('.');
  return parts.length === 4 && parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && +p <= 255);
}

const EMAIL =
  /^(?!\.)(?!.*\.\.)[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}(?<!\.)@(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

// ------------------------------------------------------------------ the presets
const SPACES = /[\s]/g;
const SPACES_DASHES = /[\s-]/g;

export const PRESETS = {
  // ---- general
  email: {
    label: 'Email address',
    message: 'Enter a valid email address, like name@example.com.',
    allow: /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~@-]/,
    maxLength: 254,
    inputMode: 'email',
    lower: true,
    placeholder: 'name@example.com',
    test: (v) => EMAIL.test(v),
  },
  url: {
    label: 'Web address',
    message: 'Enter a full web address starting with https://.',
    allow: /[^\s<>"`]/,
    maxLength: 2048,
    inputMode: 'url',
    placeholder: 'https://example.com',
    test: (v) => {
      if (!/^https?:\/\/[^\s]/i.test(v)) return false;
      let u: URL;
      try {
        u = new URL(v);
      } catch {
        return false;
      }
      if (u.username || u.password) return false;
      const host = u.hostname.toLowerCase();
      // A domain with a dot (example.com, 192.168.0.1), or a local development address.
      return /^[^.]+(\.[^.]+)+$/.test(host) || host === 'localhost' || host.endsWith('.localhost') || host === '[::1]';
    },
  },
  phone: {
    label: 'Phone (international)',
    message: 'Use international format with the country code, like +14155550123.',
    allow: /[0-9+]/,
    maxLength: 16,
    inputMode: 'tel',
    placeholder: '+14155550123',
    strip: SPACES_DASHES,
    test: (v) => /^\+[1-9]\d{7,14}$/.test(v),
  },
  name: {
    label: 'Person’s name',
    message: 'Use letters, spaces, apostrophes, dots or hyphens.',
    allow: /[\p{L}\p{M} .'-]/u,
    maxLength: 80,
    test: (v) => /^\p{L}[\p{L}\p{M} .'-]*$/u.test(v) && !/\s{2}/.test(v),
  },
  username: {
    label: 'Username',
    message: 'Use 3–24 lowercase letters, digits or _, starting with a letter.',
    allow: /[a-z0-9_]/,
    maxLength: 24,
    lower: true,
    test: (v) => /^[a-z][a-z0-9_]{2,23}$/.test(v),
  },
  'card.number': {
    label: 'Card number',
    message: 'Enter a valid card number.',
    allow: /[0-9 ]/,
    maxLength: 23,
    inputMode: 'numeric',
    placeholder: '1234 5678 9012 3456',
    strip: SPACES_DASHES,
    test: (v) => /^\d{12,19}$/.test(v) && luhnValid(v),
  },
  'card.expiry': {
    label: 'Card expiry (MM/YY)',
    message: 'Enter a valid expiry date as MM/YY.',
    allow: /[0-9/]/,
    maxLength: 5,
    inputMode: 'numeric',
    placeholder: 'MM/YY',
    strip: SPACES,
    test: (v) => cardExpiryValid(v),
  },
  'card.cvc': {
    label: 'Card security code',
    message: 'Enter the 3 or 4 digit security code.',
    allow: /[0-9]/,
    maxLength: 4,
    inputMode: 'numeric',
    test: (v) => /^\d{3,4}$/.test(v),
  },
  iban: {
    label: 'IBAN',
    message: 'Enter a valid IBAN.',
    allow: /[A-Za-z0-9 ]/,
    maxLength: 42,
    upper: true,
    placeholder: 'GB82 WEST 1234 5698 7654 32',
    strip: SPACES,
    test: (v) => ibanValid(v),
  },
  bic: {
    label: 'SWIFT / BIC code',
    message: 'Enter a valid 8 or 11 character SWIFT/BIC code.',
    allow: /[A-Za-z0-9]/,
    maxLength: 11,
    upper: true,
    test: (v) => /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v),
  },
  ipv4: {
    label: 'IPv4 address',
    message: 'Enter a valid IPv4 address, like 192.168.0.1.',
    allow: /[0-9.]/,
    maxLength: 15,
    inputMode: 'decimal',
    test: (v) => ipv4Valid(v),
  },
  hexColor: {
    label: 'Hex colour',
    message: 'Enter a colour like #1a73e8.',
    allow: /[#0-9A-Fa-f]/,
    maxLength: 7,
    lower: true,
    test: (v) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(v),
  },

  // ---- India
  'in.aadhaar': {
    label: 'Aadhaar number (India)',
    message: 'Enter a valid 12-digit Aadhaar number.',
    allow: /[0-9 ]/,
    maxLength: 14,
    inputMode: 'numeric',
    placeholder: '1234 5678 9012',
    strip: SPACES_DASHES,
    test: (v) => /^[2-9]\d{11}$/.test(v) && verhoeffValid(v),
  },
  'in.pan': {
    label: 'PAN (India)',
    message: 'Enter a valid PAN, like ABCPE1234F.',
    allow: /[A-Za-z0-9]/,
    maxLength: 10,
    upper: true,
    placeholder: 'ABCPE1234F',
    // 4th letter is the holder type: Person, Company, Firm, HUF, AOP, Trust, BOI, Local authority, AJP, Government.
    test: (v) => /^[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z]$/.test(v),
  },
  'in.gstin': {
    label: 'GSTIN (India)',
    message: 'Enter a valid 15-character GSTIN.',
    allow: /[A-Za-z0-9]/,
    maxLength: 15,
    upper: true,
    placeholder: '27AAPFU0939F1ZV',
    test: (v) => gstinValid(v),
  },
  'in.ifsc': {
    label: 'IFSC code (India)',
    message: 'Enter a valid 11-character IFSC code, like SBIN0001234.',
    allow: /[A-Za-z0-9]/,
    maxLength: 11,
    upper: true,
    placeholder: 'SBIN0001234',
    test: (v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v),
  },
  'in.pincode': {
    label: 'PIN code (India)',
    message: 'Enter a valid 6-digit PIN code.',
    allow: /[0-9]/,
    maxLength: 6,
    inputMode: 'numeric',
    test: (v) => /^[1-9]\d{5}$/.test(v),
  },
  'in.upi': {
    label: 'UPI ID (India)',
    message: 'Enter a valid UPI ID, like name@bank.',
    allow: /[A-Za-z0-9.\-_@]/,
    maxLength: 100,
    lower: true,
    placeholder: 'name@bank',
    test: (v) => /^[a-z0-9][a-z0-9.\-_]{1,63}@[a-z][a-z0-9]{1,63}$/.test(v),
  },
  'in.voterId': {
    label: 'Voter ID / EPIC (India)',
    message: 'Enter a valid voter ID, like ABC1234567.',
    allow: /[A-Za-z0-9]/,
    maxLength: 10,
    upper: true,
    test: (v) => /^[A-Z]{3}\d{7}$/.test(v),
  },
  'in.passport': {
    label: 'Passport number (India)',
    message: 'Enter a valid passport number, like A1234567.',
    allow: /[A-Za-z0-9]/,
    maxLength: 8,
    upper: true,
    test: (v) => /^[A-Z][1-9]\d{6}$/.test(v),
  },
  'in.vehicle': {
    label: 'Vehicle registration (India)',
    message: 'Enter a valid registration number, like MH12AB1234.',
    allow: /[A-Za-z0-9 -]/,
    maxLength: 13,
    upper: true,
    strip: SPACES_DASHES,
    test: (v) => /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(v) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(v),
  },

  // ---- United States
  'us.ssn': {
    label: 'Social Security number (US)',
    message: 'Enter a valid Social Security number, like 123-45-6789.',
    allow: /[0-9-]/,
    maxLength: 11,
    inputMode: 'numeric',
    placeholder: '123-45-6789',
    strip: SPACES_DASHES,
    test: (v) => ssnValid(v),
  },
  'us.ein': {
    label: 'Employer ID number (US)',
    message: 'Enter a valid EIN, like 12-3456789.',
    allow: /[0-9-]/,
    maxLength: 10,
    inputMode: 'numeric',
    strip: SPACES_DASHES,
    test: (v) => /^\d{9}$/.test(v) && !/^(00|07|08|09|17|18|19|28|29|49|69|70|78|79|89|96|97)/.test(v),
  },
  'us.zip': {
    label: 'ZIP code (US)',
    message: 'Enter a 5-digit ZIP code, or ZIP+4.',
    allow: /[0-9-]/,
    maxLength: 10,
    inputMode: 'numeric',
    test: (v) => /^\d{5}(-\d{4})?$/.test(v),
  },
  'us.routing': {
    label: 'Bank routing number (US)',
    message: 'Enter a valid 9-digit routing number.',
    allow: /[0-9]/,
    maxLength: 9,
    inputMode: 'numeric',
    test: (v) => {
      if (!/^\d{9}$/.test(v)) return false;
      const d = [...v].map(Number);
      return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0;
    },
  },

  // ---- other countries
  'uk.postcode': {
    label: 'Postcode (UK)',
    message: 'Enter a valid UK postcode, like SW1A 1AA.',
    allow: /[A-Za-z0-9 ]/,
    maxLength: 8,
    upper: true,
    strip: SPACES,
    test: (v) => /^([A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}|GIR0AA)$/.test(v),
  },
  'uk.nino': {
    label: 'National Insurance number (UK)',
    message: 'Enter a valid National Insurance number, like AB 12 34 56 C.',
    allow: /[A-Za-z0-9 ]/,
    maxLength: 13,
    upper: true,
    strip: SPACES,
    test: (v) => /^(?!BG|GB|NK|KN|TN|NT|ZZ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z]\d{6}[A-D]$/.test(v),
  },
  'ca.postal': {
    label: 'Postal code (Canada)',
    message: 'Enter a valid postal code, like K1A 0B1.',
    allow: /[A-Za-z0-9 ]/,
    maxLength: 7,
    upper: true,
    strip: SPACES,
    test: (v) => /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\d[ABCEGHJ-NPRSTV-Z]\d$/.test(v),
  },
  'ca.sin': {
    label: 'Social Insurance number (Canada)',
    message: 'Enter a valid 9-digit Social Insurance number.',
    allow: /[0-9 -]/,
    maxLength: 11,
    inputMode: 'numeric',
    strip: SPACES_DASHES,
    test: (v) => /^[1-79]\d{8}$/.test(v) && luhnValid(v),
  },
  'au.postcode': {
    label: 'Postcode (Australia)',
    message: 'Enter a valid 4-digit postcode.',
    allow: /[0-9]/,
    maxLength: 4,
    inputMode: 'numeric',
    test: (v) => /^\d{4}$/.test(v),
  },
  'de.plz': {
    label: 'Postleitzahl (Germany)',
    message: 'Enter a valid 5-digit postcode.',
    allow: /[0-9]/,
    maxLength: 5,
    inputMode: 'numeric',
    test: (v) => /^(?!00)\d{5}$/.test(v),
  },
  'br.cpf': {
    label: 'CPF (Brazil)',
    message: 'Enter a valid CPF, like 123.456.789-09.',
    allow: /[0-9.-]/,
    maxLength: 14,
    inputMode: 'numeric',
    strip: /[\s.-]/g,
    test: (v) => cpfValid(v),
  },
} satisfies Record<string, Preset>;

export type PresetName = keyof typeof PRESETS;

export const PRESET_NAMES = /*@__PURE__*/ Object.keys(PRESETS) as PresetName[];

export function isPresetName(name: unknown): name is PresetName {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, name);
}

/** The canonical value: separators removed and case folded, e.g. '2345 6789 0124' → '234567890124'. */
export function normalizePreset(name: PresetName, value: string): string {
  const p: Preset = PRESETS[name];
  let v = value.trim();
  if (p.strip) v = v.replace(p.strip, '');
  if (p.upper) v = v.toUpperCase();
  if (p.lower) v = v.toLowerCase();
  return v;
}

/** null when the value is empty or matches; otherwise the preset's message (or `message`). */
export function checkPreset(name: PresetName, value: unknown, message?: string): string | null {
  if (!isPresetName(name)) throw new Error(`Unknown preset "${String(name)}"`);
  if (value === undefined || value === null || value === '') return null;
  const p: Preset = PRESETS[name];
  if (typeof value !== 'string' || value.length > p.maxLength * 2) return message ?? p.message;
  return p.test(normalizePreset(name, value)) ? null : (message ?? p.message);
}
