import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// The website's analytics consent (site/public/js/consent.js): nothing goes to Google until "Accept".
// The dev server doesn't serve site/public, so the script is served from disk here.
const URL = '/site/playground/index.html';
const SCRIPT = new globalThis.URL('../../site/public/js/consent.js', import.meta.url).pathname;
// The dev server's own CSP is the library's strict one; the website's CSP (site/public/_headers) is checked below.
test.use({ bypassCSP: true });

test('the website CSP allows Google Tag Manager, Google Analytics and Cloudflare Web Analytics, and nothing inline', () => {
  const csp = /Content-Security-Policy: (.+)/.exec(readFileSync(new globalThis.URL('../../site/public/_headers', import.meta.url), 'utf8'))![1];
  expect(csp).toContain("script-src 'self' https://www.googletagmanager.com https://static.cloudflareinsights.com;");
  expect(csp).toMatch(/connect-src [^;]*https:\/\/cloudflareinsights\.com/); // Cloudflare Web Analytics (cookieless)
  expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.google-analytics\.com/);
  expect(csp).not.toContain('unsafe-inline');
  expect(csp).not.toContain('unsafe-eval');
});

test('Google Tag Manager loads only after Accept; Decline is remembered; Cookie settings reopens the choice', async ({ page }) => {
  await page.route('**/js/consent.js', (route) => route.fulfill({ path: SCRIPT, contentType: 'text/javascript' }));
  const google: string[] = [];
  await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => {
    google.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });
  await page.goto(URL);
  const banner = page.getByRole('region', { name: 'Analytics cookies' });
  await expect(banner).toBeVisible();
  expect(google).toEqual([]);

  // Decline: the banner goes, nothing is loaded, and it stays that way after a reload.
  await banner.getByRole('button', { name: 'Decline' }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(page.locator('#editor-status')).toHaveText(/Valid config/);
  await expect(banner).toBeHidden();
  expect(google).toEqual([]);

  // Cookie settings → Accept: GTM loads with the site's container, and again on the next page view.
  await page.getByRole('link', { name: 'Cookie settings' }).click();
  await banner.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => google.length).toBe(1);
  expect(google[0]).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-NRJL22PJ');
  expect(await page.evaluate(() => (window as unknown as { dataLayer: { event?: string }[] }).dataLayer[0].event)).toBe('gtm.js');
  await page.reload();
  await expect.poll(() => google.length).toBe(2);
  await expect(banner).toBeHidden();
});
