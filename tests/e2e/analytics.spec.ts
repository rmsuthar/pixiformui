import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// The website's only analytics is Cloudflare Web Analytics (cookieless). Its CSP (site/public/_headers) allows that
// beacon and nothing else from outside, and nothing inline.
test('the website CSP allows Cloudflare Web Analytics only, and nothing inline', () => {
  const csp = /Content-Security-Policy: (.+)/.exec(readFileSync(new globalThis.URL('../../site/public/_headers', import.meta.url), 'utf8'))![1];
  expect(csp).toContain("script-src 'self' https://static.cloudflareinsights.com;");
  expect(csp).toContain("connect-src 'self' https://cloudflareinsights.com;");
  expect(csp).not.toMatch(/google|unsafe-inline|unsafe-eval/);
});

test('no page loads Google Tag Manager or Analytics', async ({ page }) => {
  const google: string[] = [];
  page.on('request', (r) => /googletagmanager|google-analytics/.test(r.url()) && google.push(r.url()));
  await page.goto('/site/playground/index.html');
  await expect(page.locator('#editor-status')).toHaveText(/Valid config/);
  await expect(page.getByRole('link', { name: 'Cookie settings' })).toHaveCount(0);
  expect(google).toEqual([]);
});
