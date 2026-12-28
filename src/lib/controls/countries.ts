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

export const COUNTRIES: Country[] = (
  'IN|India|91|##### #####|10|10|0\n' +
  'US|United States|1|(###) ###-####|10|10\n' +
  'CA|Canada|1|(###) ###-####|10|10\n' +
  'GB|United Kingdom|44|#### ######|9|10|0\n' +
  'AU|Australia|61|### ### ###|9|9|0\n' +
  'DE|Germany|49|### ########|6|11|0\n' +
  'FR|France|33|# ## ## ## ##|9|9|0\n' +
  'ES|Spain|34|### ## ## ##|9|9\n' +
  'IT|Italy|39|### ### ####|6|11\n' +
  'NL|Netherlands|31|# ########|9|9|0\n' +
  'IE|Ireland|353|## ### ####|7|9|0\n' +
  'SE|Sweden|46|##-### ## ##|7|9|0\n' +
  'CH|Switzerland|41|## ### ## ##|9|9|0\n' +
  'TR|Turkey|90|### ### ## ##|10|10|0\n' +
  'RU|Russia|7|### ###-##-##|10|10|8\n' +
  'IL|Israel|972|##-###-####|8|9|0\n' +
  'AE|United Arab Emirates|971|## ### ####|8|9|0\n' +
  'SA|Saudi Arabia|966|## ### ####|9|9|0\n' +
  'EG|Egypt|20|### ### ####|10|10|0\n' +
  'ZA|South Africa|27|## ### ####|9|9|0\n' +
  'NG|Nigeria|234|### ### ####|10|10|0\n' +
  'KE|Kenya|254|### ######|9|9|0\n' +
  'PK|Pakistan|92|### #######|10|10|0\n' +
  'BD|Bangladesh|880|####-######|10|10|0\n' +
  'LK|Sri Lanka|94|## ### ####|9|9|0\n' +
  'NP|Nepal|977|###-#######|8|10|0\n' +
  'CN|China|86|### #### ####|11|11|0\n' +
  'HK|Hong Kong|852|#### ####|8|8\n' +
  'JP|Japan|81|##-####-####|9|10|0\n' +
  'KR|South Korea|82|##-####-####|9|10|0\n' +
  'SG|Singapore|65|#### ####|8|8\n' +
  'MY|Malaysia|60|##-### ####|9|10|0\n' +
  'ID|Indonesia|62|###-####-####|9|12|0\n' +
  'PH|Philippines|63|### ### ####|10|10|0\n' +
  'TH|Thailand|66|## ### ####|9|9|0\n' +
  'VN|Vietnam|84|### ### ####|9|10|0\n' +
  'NZ|New Zealand|64|## ### ####|8|10|0\n' +
  'BR|Brazil|55|(##) #####-####|10|11\n' +
  'MX|Mexico|52|## #### ####|10|10\n' +
  'AR|Argentina|54|## ####-####|10|11|0'
).split('\n').map((row): Country => {
  const [iso, name, dial, pattern, min, max, trunk] = row.split('|');
  return trunk ? { iso, name, dial, pattern, min: +min, max: +max, trunk } : { iso, name, dial, pattern, min: +min, max: +max };
});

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
