import { expect, test, type Page } from '@playwright/test';
import { focusField, mountElement } from './helpers';

test.use({ bypassCSP: true }); // Firefox applies the page CSP to evaluate()

const CONFIG = `{
  title: 'KYC',
  form: { botGuard: false },
  fields: [
    { type: 'email', name: 'email', label: 'Email', required: true },
    { type: 'text', name: 'pan', label: 'PAN', required: true, preset: 'in.pan' },
    { type: 'text', name: 'aadhaar', label: 'Aadhaar', preset: 'in.aadhaar', presetMessage: 'Check your Aadhaar number.' },
    { type: 'text', name: 'ssn', label: 'SSN', preset: 'us.ssn' },
    { type: 'text', name: 'loose', label: 'Loose email', preset: false },
    { type: 'phone', name: 'mobile', label: 'Mobile', defaultCountry: 'IN', mobileOnly: true },
  ],
  onSubmit: (v) => { window.__sent = v; return { ok: true }; },
}`;

const el = (page: Page, expr: string) => page.evaluate((e) => new Function('h', 'el', `return ${e}`)((document.getElementById('f') as any).handle, document.getElementById('f')), expr);

test.beforeEach(async ({ page }) => {
  await mountElement(page, CONFIG);
});

test('presets check the value and email fields check their format by default', async ({ page }) => {
  await el(page, `h.get('email').setValue('ada@example')`);
  await el(page, `h.get('pan').setValue('ABCDE1234F')`);
  await el(page, `h.get('aadhaar').setValue('2345 6789 0123')`);
  await el(page, `h.get('ssn').setValue('666-12-3456')`);
  await el(page, `h.get('loose').setValue('anything')`);
  await el(page, `h.get('mobile').setValue('+911123456789')`);
  const r1 = (await el(page, 'el.submit()')) as { fieldErrors: Record<string, string> };
  expect(r1.fieldErrors).toEqual({
    email: 'Enter a valid email address, like name@example.com.',
    pan: 'Enter a valid PAN, like ABCPE1234F.',
    aadhaar: 'Check your Aadhaar number.',
    ssn: 'Enter a valid Social Security number, like 123-45-6789.',
    mobile: 'Enter a mobile number for India.',
  });

  await el(page, `h.get('email').setValue('ada@example.com')`);
  await el(page, `h.get('pan').setValue('ABCPE1234F')`);
  await el(page, `h.get('aadhaar').setValue('')`);
  await el(page, `h.get('ssn').setValue('123-45-6788')`);
  await el(page, `h.get('mobile').setValue('+919876543210')`);
  const r2 = (await el(page, 'el.submit()')) as { ok: boolean };
  expect(r2.ok).toBe(true);
  const sent = await page.evaluate(() => (window as any).__sent);
  expect(sent).toMatchObject({ email: 'ada@example.com', pan: 'ABCPE1234F', ssn: '123-45-6788', mobile: '+919876543210' });
});

test('typing into a preset field keeps only allowed characters, upper-cased, up to its length', async ({ page }) => {
  await focusField(page, 'PAN');
  await page.keyboard.type('ab-cp e1234f99', { delay: 3 });
  expect(await el(page, `h.get('pan').getValue()`)).toBe('ABCPE1234F');
});
