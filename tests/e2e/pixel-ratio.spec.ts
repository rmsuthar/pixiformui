import { expect, test, type Page } from '@playwright/test';

// A 3× screen, so both the default cap (2 on load) and maxPixelRatio are visible in the canvas size.
test.use({ deviceScaleFactor: 3, bypassCSP: true });

/** Mounts a one-field form and returns the canvas density (backing pixels per CSS pixel). */
async function mount(page: Page, extra: Record<string, unknown>): Promise<void> {
  await page.goto('/examples/html/index.html');
  await page.evaluate(async (extra) => {
    const path = '/src/lib/index.ts'; // served by the dev server (Vite), not resolved by tsc
    const { mountPixiForm } = await import(/* @vite-ignore */ path);
    const host = document.createElement('div');
    host.id = 'host';
    host.style.width = '400px';
    document.body.prepend(host);
    try {
      await mountPixiForm(host, { fields: [{ type: 'email', name: 'email', label: 'Email' }], onSubmit: () => ({ ok: true }), ...extra });
    } catch (e) {
      (window as any).__error = (e as Error).message;
    }
  }, extra);
}

const density = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector('#host canvas') as HTMLCanvasElement;
    return Math.round((c.width / c.clientWidth) * 100) / 100;
  });

/** Pretends the browser zoom changed the device pixel ratio (zoom fires 'resize'). */
const zoomTo = (page: Page, ratio: number) =>
  page.evaluate((r) => {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => r });
    window.dispatchEvent(new Event('resize'));
  }, ratio);

test('default: density up to 2 on load, up to 3 after zooming in', async ({ page }) => {
  await mount(page, {});
  expect(await density(page)).toBe(2);
  await zoomTo(page, 4);
  await expect.poll(() => density(page)).toBe(3);
});

test('maxPixelRatio caps the density on load and at every zoom level', async ({ page }) => {
  await mount(page, { maxPixelRatio: 1.5 });
  expect(await density(page)).toBe(1.5);
  await zoomTo(page, 4);
  await page.waitForTimeout(100);
  expect(await density(page)).toBe(1.5);
  await zoomTo(page, 1);
  await expect.poll(() => density(page)).toBe(1); // below the cap, the screen's own density
});

test('maxPixelRatio is kept within 1–3 and must be a number', async ({ page }) => {
  await mount(page, { maxPixelRatio: 0.5 });
  expect(await density(page)).toBe(1);
  await mount(page, { maxPixelRatio: 'high' });
  expect(await page.evaluate(() => (window as any).__error)).toBe('maxPixelRatio must be a number from 1 to 3.');
});
