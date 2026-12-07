/** Unit tests for preset validations and phone country rules.  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, PRESET_NAMES, checkPreset, normalizePreset, verhoeffValid, type Preset, type PresetName } from '../shared/presets.ts';
import { validateValue, type FieldRule } from '../shared/rules.ts';
import { COUNTRIES, PHONE_RULES, phoneNumberError, validatePhone } from '../src/lib/controls/countries.ts';

/** Appends a Verhoeff check digit (the way Aadhaar numbers are issued). */
function withVerhoeff(base: string): string {
  for (let d = 0; d <= 9; d++) if (verhoeffValid(base + d)) return base + d;
  throw new Error(`no check digit for ${base}`);
}

const ok = (name: PresetName, ...values: string[]) => {
  for (const v of values) assert.equal(checkPreset(name, v), null, `${name} should accept "${v}"`);
};
const bad = (name: PresetName, ...values: string[]) => {
  for (const v of values) assert.equal(checkPreset(name, v), PRESETS[name].message, `${name} should refuse "${v}"`);
};

test('every preset is well formed and accepts its own placeholder', () => {
  for (const name of PRESET_NAMES) {
    const p: Preset = PRESETS[name];
    assert.ok(p.label && p.message && p.maxLength > 0, name);
    assert.ok(!/[gy]/.test(p.allow.flags), `${name}: allow must not be global/sticky`);
    if (p.placeholder && !['MM/YY', 'name@bank', '1234 5678 9012', '1234 5678 9012 3456', '123-45-6789'].includes(p.placeholder)) {
      assert.equal(checkPreset(name, p.placeholder), null, `${name} placeholder "${p.placeholder}"`);
    }
  }
  assert.throws(() => checkPreset('nope' as PresetName, 'x'), /Unknown preset/);
});

test('empty values pass (required is checked separately); non-strings and huge input fail', () => {
  assert.equal(checkPreset('in.pan', ''), null);
  assert.equal(checkPreset('in.pan', undefined), null);
  assert.equal(checkPreset('in.pan', 42), PRESETS['in.pan'].message);
  assert.equal(checkPreset('email', 'a'.repeat(10_000) + '@x.com'), PRESETS.email.message);
  assert.equal(checkPreset('in.pan', 'x', 'PAN looks wrong.'), 'PAN looks wrong.');
});

test('email', () => {
  ok('email', 'name@example.com', 'Name.Last+tag@Example.co.in', "o'brien@mail.ie");
  bad('email', 'name@', '@example.com', 'a..b@x.com', '.a@x.com', 'a.@x.com', 'a@x', 'a@x.c', 'a@-x.com', 'a b@x.com', 'a@x.com.');
});

test('url and phone (E.164)', () => {
  ok('url', 'https://example.com', 'http://sub.example.co.uk/path?q=1');
  ok('url', 'http://localhost:8787/hook', 'https://localhost', 'http://app.localhost:3000', 'http://127.0.0.1:8080/x', 'http://[::1]:3000/');
  bad('url', 'example.com', 'ftp://example.com', 'javascript:alert(1)', 'https://intranet', 'https://example.', 'https://user:pw@example.com', 'https:// example.com');
  ok('phone', '+919876543210', '+1 415 555 0123', '+44-7911-123456');
  bad('phone', '9876543210', '+0123456789', '+1234', '+1234567890123456');
});

test('India: Aadhaar uses the Verhoeff check digit', () => {
  const a = withVerhoeff('23456789012');
  ok('in.aadhaar', a, `${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}`);
  const wrong = a.slice(0, 11) + ((+a[11] + 1) % 10);
  bad('in.aadhaar', wrong, '12345678901', '2345 6789 01');
  // Starts with 0 or 1: never issued, even with a correct check digit.
  bad('in.aadhaar', withVerhoeff('03456789012'), withVerhoeff('13456789012'));
  assert.equal(normalizePreset('in.aadhaar', ` ${a.slice(0, 4)} ${a.slice(4, 8)}-${a.slice(8)} `), a);
});

test('India: PAN, GSTIN, IFSC, PIN, UPI, voter ID, passport, vehicle', () => {
  ok('in.pan', 'ABCPE1234F', 'abcpe1234f', 'AAACB1234Z');
  bad('in.pan', 'ABCDE1234F' /* D isn't a holder type */, 'ABCP1234F', 'ABCPE12345', '1BCPE1234F');
  ok('in.gstin', '27AAPFU0939F1ZV', '29AAGCB7383J1Z4');
  bad('in.gstin', '27AAPFU0939F1ZW' /* check char */, '40AAPFU0939F1ZV' /* state */, '27AAPFU0939F1XV');
  ok('in.ifsc', 'SBIN0001234', 'hdfc0ABC123');
  bad('in.ifsc', 'SBIN1001234', 'SBI0001234');
  ok('in.pincode', '110001', '560034');
  bad('in.pincode', '011001', '11001', '1100011');
  ok('in.upi', 'name@okaxis', 'first.last-1@ybl');
  bad('in.upi', 'name', 'n@1bank', '@okaxis');
  ok('in.voterId', 'ABC1234567');
  bad('in.voterId', 'AB12345678');
  ok('in.passport', 'A1234567');
  bad('in.passport', 'A0234567', '12345678');
  ok('in.vehicle', 'MH12AB1234', 'mh 12 ab 1234', 'DL3C1234', '22BH1234AA');
  bad('in.vehicle', 'M12AB1234', 'MH12AB123');
});

test('US: SSN rules, EIN, ZIP, routing number', () => {
  ok('us.ssn', '123-45-6788', '001010001', '899-99-9999');
  bad('us.ssn', '000-12-3456', '666-12-3456', '900-12-3456', '123-00-4567', '123-45-0000', '078-05-1120', '123-45-678');
  ok('us.ein', '12-3456789');
  bad('us.ein', '00-1234567', '1234567');
  ok('us.zip', '94105', '94105-1234');
  bad('us.zip', '9410', '94105-12');
  ok('us.routing', '021000021', '011000015');
  bad('us.routing', '021000022');
});

test('UK, Canada, Australia, Germany, Brazil', () => {
  ok('uk.postcode', 'SW1A 1AA', 'ec1a1bb', 'M1 1AE', 'GIR 0AA');
  bad('uk.postcode', 'SW1A1A', '12345');
  ok('uk.nino', 'AB 12 34 56 C', 'ce123456d');
  bad('uk.nino', 'QQ123456C');
  bad('uk.nino', 'BG123456A', 'AB123456E', 'DA123456A');
  ok('ca.postal', 'K1A 0B1', 'm5v3l9');
  bad('ca.postal', 'D1A 0B1', 'K1A0B');
  ok('ca.sin', '130 692 544', '130-692-544');
  bad('ca.sin', '130 692 545', '046 454 286' /* 0: samples only */, '830692544');
  ok('au.postcode', '2000');
  ok('de.plz', '10115');
  bad('de.plz', '00123');
  ok('br.cpf', '529.982.247-25', '52998224725');
  bad('br.cpf', '529.982.247-26', '111.111.111-11');
});

test('cards, IBAN, BIC, IPv4, colour', () => {
  ok('card.number', '4111 1111 1111 1111', '5555555555554444', '378282246310005');
  bad('card.number', '4111 1111 1111 1112', '1234');
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear() % 100).padStart(2, '0');
  const lastYear = String((d.getFullYear() - 1) % 100).padStart(2, '0');
  ok('card.expiry', `${mm}/${yy}`, `12/${String((d.getFullYear() + 3) % 100).padStart(2, '0')}`);
  bad('card.expiry', `${mm}/${lastYear}`, '13/30', '1/30');
  ok('card.cvc', '123', '1234');
  bad('card.cvc', '12');
  ok('iban', 'GB82 WEST 1234 5698 7654 32', 'de89370400440532013000');
  bad('iban', 'GB82WEST12345698765433', 'GB82WEST1234569876543' /* wrong length for GB */);
  ok('bic', 'DEUTDEFF', 'deutdeff500');
  bad('bic', 'DEUTDEF', 'DEUT1EFF');
  ok('ipv4', '192.168.0.1', '0.0.0.0', '255.255.255.255');
  bad('ipv4', '256.1.1.1', '01.2.3.4', '1.2.3');
  ok('hexColor', '#1A73E8', '#fff');
  bad('hexColor', '1a73e8', '#ffff');
});

test('a FieldRule with preset is checked by validateValue (the server path)', () => {
  const rule: FieldRule = { label: 'PAN', type: 'text', required: true, preset: 'in.pan' };
  assert.equal(validateValue(rule, 'ABCPE1234F'), null);
  assert.equal(validateValue(rule, 'nope'), PRESETS['in.pan'].message);
  assert.equal(validateValue({ ...rule, presetMessage: 'Check your PAN.' }, 'nope'), 'Check your PAN.');
  assert.equal(validateValue(rule, ''), 'PAN is required.');
});

test('phone: per-country length, leading digits and mobile-only', () => {
  const c = (iso: string) => COUNTRIES.find((x) => x.iso === iso)!;
  assert.equal(phoneNumberError(c('IN'), '9876543210', { mobileOnly: true }), null);
  assert.equal(phoneNumberError(c('IN'), '1123456789'), null); // Delhi landline
  assert.equal(phoneNumberError(c('IN'), '1123456789', { mobileOnly: true }), 'Enter a mobile number for India.');
  assert.match(phoneNumberError(c('IN'), '0987654321')!, /valid India number/);
  assert.match(phoneNumberError(c('IN'), '98765')!, /10 digits/);
  assert.match(phoneNumberError(c('US'), '1155550123')!, /valid United States number/); // area code can't start with 1
  assert.match(phoneNumberError(c('US'), '4151550123')!, /valid United States number/); // exchange can't start with 1
  assert.equal(phoneNumberError(c('GB'), '7911123456', { mobileOnly: true }), null);
  assert.match(phoneNumberError(c('GB'), '2071234567', { mobileOnly: true })!, /mobile/);
  assert.equal(phoneNumberError(c('BR'), '11987654321', { mobileOnly: true }), null);
  assert.match(phoneNumberError(c('BR'), '1132654321', { mobileOnly: true })!, /mobile/);
  for (const iso of Object.keys(PHONE_RULES)) assert.ok(COUNTRIES.some((x) => x.iso === iso), `rule for unknown country ${iso}`);
});

test('validatePhone picks the country from E.164 (server side)', () => {
  assert.deepEqual(validatePhone('+919876543210'), { ok: true, country: 'IN', national: '9876543210' });
  assert.deepEqual(validatePhone('+14155550123'), { ok: true, country: 'US', national: '4155550123' });
  assert.equal(validatePhone('+447911123456', { countries: ['IN', 'US'] }).ok, false);
  assert.equal(validatePhone('+912071234567', { mobileOnly: true }).ok, false);
  assert.equal(validatePhone('9876543210').ok, false);
  assert.equal(validatePhone(12345).ok, false);
});
