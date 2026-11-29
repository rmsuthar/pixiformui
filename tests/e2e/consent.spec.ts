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

test('Google Tag Manager loads for every visitor; Cookie settings turns it off (remembered) and back on', async ({ page }) => {
  await page.route('**/js/consent.js', (route) => route.fulfill({ path: SCRIPT, contentType: 'text/javascript' }));
  const google: string[] = [];
  await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => {
    google.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });
  await page.goto(URL);
  const panel = page.getByRole('region', { name: 'Analytics cookies' });
  await expect.poll(() => google.length).toBe(1);
  expect(google[0]).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-NRNFPSN9');
  expect(await page.evaluate(() => (window as unknown as { dataLayer: { event?: string }[] }).dataLayer[0].event)).toBe('gtm.js');
  await expect(panel).toBeHidden(); // no banner

  // Turn off: the page reloads without Google, and stays that way.
  await page.getByRole('link', { name: 'Cookie settings' }).click();
  await expect(panel).toContainText('uses Google Analytics');
  await Promise.all([page.waitForEvent('load'), panel.getByRole('button', { name: 'Turn off analytics' }).click()]);
  await page.reload();
  await expect(page.locator('#editor-status')).toHaveText(/Valid config/);
  expect(google).toHaveLength(1);

  // Turn back on.
  await page.getByRole('link', { name: 'Cookie settings' }).click();
  await expect(panel).toContainText('turned off');
  await panel.getByRole('button', { name: 'Turn on analytics' }).click();
  await expect.poll(() => google.length).toBe(2);
});
