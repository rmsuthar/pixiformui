/**
 * Country calling codes with national number formats.
 * `pattern`: '#' = digit (display only). `min`/`max`: national significant digits
 * (without the trunk prefix). `trunk`: domestic prefix dropped in international format.
 */
export interface Country {
  iso: string;
  name: string;
  dial: string;
  pattern: string;
  min: number;
  max: number;
  trunk?: string;
}

export const COUNTRIES: Country[] = [
  { iso: 'IN', name: 'India', dial: '91', pattern: '##### #####', min: 10, max: 10, trunk: '0' },
  { iso: 'US', name: 'United States', dial: '1', pattern: '(###) ###-####', min: 10, max: 10 },
  { iso: 'CA', name: 'Canada', dial: '1', pattern: '(###) ###-####', min: 10, max: 10 },
  { iso: 'GB', name: 'United Kingdom', dial: '44', pattern: '#### ######', min: 9, max: 10, trunk: '0' },
  { iso: 'AU', name: 'Australia', dial: '61', pattern: '### ### ###', min: 9, max: 9, trunk: '0' },
  { iso: 'DE', name: 'Germany', dial: '49', pattern: '### ########', min: 6, max: 11, trunk: '0' },
  { iso: 'FR', name: 'France', dial: '33', pattern: '# ## ## ## ##', min: 9, max: 9, trunk: '0' },
  { iso: 'ES', name: 'Spain', dial: '34', pattern: '### ## ## ##', min: 9, max: 9 },
  { iso: 'IT', name: 'Italy', dial: '39', pattern: '### ### ####', min: 6, max: 11 },
  { iso: 'NL', name: 'Netherlands', dial: '31', pattern: '# ########', min: 9, max: 9, trunk: '0' },
  { iso: 'IE', name: 'Ireland', dial: '353', pattern: '## ### ####', min: 7, max: 9, trunk: '0' },
  { iso: 'SE', name: 'Sweden', dial: '46', pattern: '##-### ## ##', min: 7, max: 9, trunk: '0' },
  { iso: 'CH', name: 'Switzerland', dial: '41', pattern: '## ### ## ##', min: 9, max: 9, trunk: '0' },
  { iso: 'TR', name: 'Turkey', dial: '90', pattern: '### ### ## ##', min: 10, max: 10, trunk: '0' },
  { iso: 'RU', name: 'Russia', dial: '7', pattern: '### ###-##-##', min: 10, max: 10, trunk: '8' },
  { iso: 'IL', name: 'Israel', dial: '972', pattern: '##-###-####', min: 8, max: 9, trunk: '0' },
  { iso: 'AE', name: 'United Arab Emirates', dial: '971', pattern: '## ### ####', min: 8, max: 9, trunk: '0' },
  { iso: 'SA', name: 'Saudi Arabia', dial: '966', pattern: '## ### ####', min: 9, max: 9, trunk: '0' },
  { iso: 'EG', name: 'Egypt', dial: '20', pattern: '### ### ####', min: 10, max: 10, trunk: '0' },
  { iso: 'ZA', name: 'South Africa', dial: '27', pattern: '## ### ####', min: 9, max: 9, trunk: '0' },
  { iso: 'NG', name: 'Nigeria', dial: '234', pattern: '### ### ####', min: 10, max: 10, trunk: '0' },
  { iso: 'KE', name: 'Kenya', dial: '254', pattern: '### ######', min: 9, max: 9, trunk: '0' },
  { iso: 'PK', name: 'Pakistan', dial: '92', pattern: '### #######', min: 10, max: 10, trunk: '0' },
  { iso: 'BD', name: 'Bangladesh', dial: '880', pattern: '####-######', min: 10, max: 10, trunk: '0' },
  { iso: 'LK', name: 'Sri Lanka', dial: '94', pattern: '## ### ####', min: 9, max: 9, trunk: '0' },
  { iso: 'NP', name: 'Nepal', dial: '977', pattern: '###-#######', min: 8, max: 10, trunk: '0' },
  { iso: 'CN', name: 'China', dial: '86', pattern: '### #### ####', min: 11, max: 11, trunk: '0' },
  { iso: 'HK', name: 'Hong Kong', dial: '852', pattern: '#### ####', min: 8, max: 8 },
  { iso: 'JP', name: 'Japan', dial: '81', pattern: '##-####-####', min: 9, max: 10, trunk: '0' },
  { iso: 'KR', name: 'South Korea', dial: '82', pattern: '##-####-####', min: 9, max: 10, trunk: '0' },
  { iso: 'SG', name: 'Singapore', dial: '65', pattern: '#### ####', min: 8, max: 8 },
  { iso: 'MY', name: 'Malaysia', dial: '60', pattern: '##-### ####', min: 9, max: 10, trunk: '0' },
  { iso: 'ID', name: 'Indonesia', dial: '62', pattern: '###-####-####', min: 9, max: 12, trunk: '0' },
  { iso: 'PH', name: 'Philippines', dial: '63', pattern: '### ### ####', min: 10, max: 10, trunk: '0' },
  { iso: 'TH', name: 'Thailand', dial: '66', pattern: '## ### ####', min: 9, max: 9, trunk: '0' },
  { iso: 'VN', name: 'Vietnam', dial: '84', pattern: '### ### ####', min: 9, max: 10, trunk: '0' },
  { iso: 'NZ', name: 'New Zealand', dial: '64', pattern: '## ### ####', min: 8, max: 10, trunk: '0' },
  { iso: 'BR', name: 'Brazil', dial: '55', pattern: '(##) #####-####', min: 10, max: 11 },
  { iso: 'MX', name: 'Mexico', dial: '52', pattern: '## #### ####', min: 10, max: 10 },
  { iso: 'AR', name: 'Argentina', dial: '54', pattern: '## ####-####', min: 10, max: 11, trunk: '0' },
];

/** Regional-indicator flag emoji for an ISO code (falls back to the code where unsupported). */
export function flagEmoji(iso: string): string {
  return String.fromCodePoint(...[...iso.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** Applies a '#' pattern to digits; extra digits are appended after a space. */
export function formatNational(digits: string, pattern: string): string {
  let out = '';
  let i = 0;
  for (const ch of pattern) {
    if (i >= digits.length) break;
    if (ch === '#') out += digits[i++];
    else out += ch;
  }
  if (i < digits.length) out += (out ? ' ' : '') + digits.slice(i);
  // Drop trailing separators (a loop, not a regex: linear on any input).
  let end = out.length;
  while (end > 0 && /[\s\-–(]/.test(out[end - 1])) end--;
  return out.slice(0, end);
}

/**
 * Leading-digit rules for national significant numbers (after the trunk prefix): `any` for
 * every valid number, `mobile` for mobile numbers. Countries without a rule only get the length check.
 */
export const PHONE_RULES: Record<string, { any?: RegExp; mobile?: RegExp }> = {
  IN: { any: /^[1-9]/, mobile: /^[6-9]/ },
  US: { any: /^[2-9]\d{2}[2-9]/, mobile: /^[2-9]\d{2}[2-9]/ },
  CA: { any: /^[2-9]\d{2}[2-9]/, mobile: /^[2-9]\d{2}[2-9]/ },
  GB: { any: /^[1-37-9]/, mobile: /^7[1-57-9]/ },
  AU: { any: /^[2-478]/, mobile: /^4/ },
  DE: { any: /^[1-9]/, mobile: /^1[5-7]/ },
  FR: { any: /^[1-9]/, mobile: /^[67]/ },
  ES: { any: /^[6-9]/, mobile: /^[67]/ },
  IT: { any: /^[03]/, mobile: /^3/ },
  NL: { any: /^[1-9]/, mobile: /^6/ },
  IE: { any: /^[1-9]/, mobile: /^8[3-9]/ },
  SE: { any: /^[1-9]/, mobile: /^7[02369]/ },
  CH: { any: /^[1-9]/, mobile: /^7[5-9]/ },
  TR: { any: /^[2-58]/, mobile: /^5/ },
  RU: { any: /^[3489]/, mobile: /^9/ },
  IL: { any: /^[2-9]/, mobile: /^5/ },
  AE: { any: /^[2-9]/, mobile: /^5/ },
  SA: { any: /^[1-9]/, mobile: /^5/ },
  EG: { any: /^[1-9]/, mobile: /^1[0125]/ },
  ZA: { any: /^[1-8]/, mobile: /^[6-8]/ },
  NG: { any: /^[1-9]/, mobile: /^[789]/ },
  KE: { any: /^[1-9]/, mobile: /^(7|1[01])/ },
  PK: { any: /^[1-9]/, mobile: /^3/ },
  BD: { any: /^[1-9]/, mobile: /^1[3-9]/ },
  LK: { any: /^[1-9]/, mobile: /^7/ },
  NP: { any: /^[1-9]/, mobile: /^9[78]/ },
  CN: { any: /^[1-9]/, mobile: /^1[3-9]/ },
  HK: { any: /^[2-9]/, mobile: /^[4-9]/ },
  JP: { any: /^[1-9]/, mobile: /^[789]0/ },
  KR: { any: /^[1-9]/, mobile: /^1\d/ },
  SG: { any: /^[3689]/, mobile: /^[89]/ },
  MY: { any: /^[1-9]/, mobile: /^1/ },
  ID: { any: /^[2-9]/, mobile: /^8/ },
  PH: { any: /^[2-9]/, mobile: /^9/ },
  TH: { any: /^[2-9]/, mobile: /^[689]/ },
  VN: { any: /^[2-9]/, mobile: /^[35789]/ },
  NZ: { any: /^[2-9]/, mobile: /^2/ },
  BR: { any: /^[1-9]{2}/, mobile: /^[1-9]{2}9\d{8}$/ },
  MX: { any: /^[1-9]/ },
  AR: { any: /^[1-9]/ },
};

/** null when `national` (digits, no trunk prefix) is a valid number for the country. */
export function phoneNumberError(country: Country, national: string, opts: { mobileOnly?: boolean } = {}): string | null {
  const n = national.length;
  if (!/^\d+$/.test(national) || n < country.min || n > country.max) {
    const len = country.min === country.max ? `${country.min}` : `${country.min}–${country.max}`;
    return `Enter a valid ${country.name} number (${len} digits).`;
  }
  if (country.dial.length + n > 15) return 'Phone numbers can have at most 15 digits.';
  const rule = PHONE_RULES[country.iso];
  if (opts.mobileOnly && rule?.mobile && !rule.mobile.test(national)) return `Enter a mobile number for ${country.name}.`;
  if (rule?.any && !rule.any.test(national)) return `Enter a valid ${country.name} number.`;
  return null;
}

/**
 * Server-side check of an E.164 number ('+919876543210'): picks the country from the
 * dial code (`countries` narrows it, e.g. ['IN', 'US']) and applies the same rules as PhoneInput.
 */
export function validatePhone(
  e164: unknown,
  opts: { countries?: string[]; mobileOnly?: boolean } = {},
): { ok: true; country: string; national: string } | { ok: false; message: string } {
  if (typeof e164 !== 'string' || !/^\+[1-9]\d{6,14}$/.test(e164)) return { ok: false, message: 'Enter a phone number in international format, like +14155550123.' };
  const digits = e164.slice(1);
  const list = COUNTRIES.filter((c) => digits.startsWith(c.dial) && (!opts.countries || opts.countries.includes(c.iso)));
  if (!list.length) return { ok: false, message: 'Numbers from this country aren’t accepted here.' };
  let firstError = '';
  // Longest dial code first; shared codes (+1 US/CA) accept the first country that passes.
  for (const c of list.sort((a, b) => b.dial.length - a.dial.length)) {
    const national = digits.slice(c.dial.length);
    const err = phoneNumberError(c, national, opts);
    if (!err) return { ok: true, country: c.iso, national };
    firstError ||= err;
  }
  return { ok: false, message: firstError };
}
