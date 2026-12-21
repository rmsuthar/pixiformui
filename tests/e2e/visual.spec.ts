import { expect, test } from '@playwright/test';
import { focusField, mountElement } from './helpers';

test.use({ bypassCSP: true });

test('canvas paints non-blank controls, changes pixels across light/dark theme and error state', async ({ page }) => {
  await mountElement(
    page,
    `{
      title: 'Visual Check',
      theme: 'indigo',
      mode: 'light',
      form: { botGuard: false },
      fields: [
        { type: 'email', name: 'email', label: 'Work email', required: true },
        { type: 'password', name: 'pw', label: 'Password', required: true },
      ],
      onSubmit: async () => ({ ok: true }),
    }`,
  );

  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThan(200);
  expect(box!.height).toBeGreaterThan(150);

  // Sample canvas pixels to verify actual painted content (not blank transparent frame)
  const sampleCanvas = () =>
    canvas.evaluate((el: HTMLCanvasElement) => {
      const ctx = el.getContext('2d')!;
      const { width, height } = el;
      const data = ctx.getImageData(0, 0, width, height).data;
      let nonTransparent = 0;
      const distinct = new Set<number>();
      // Sample every 17th pixel for speed across high-DPI canvases
      for (let i = 0; i < data.length; i += 4 * 17) {
        if (data[i + 3] > 0) nonTransparent++;
        if (distinct.size < 64) distinct.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      }
      // Also compute a simple checksum of sampled RGB values
      let checksum = 0;
      for (let i = 0; i < data.length; i += 4 * 31) {
        checksum = (checksum * 31 + data[i] + data[i + 1] + data[i + 2]) >>> 0;
      }
      return { width, height, nonTransparent, distinctColors: distinct.size, checksum };
    });

  const light = await sampleCanvas();
  expect(light.nonTransparent).toBeGreaterThan(100);
  expect(light.distinctColors).toBeGreaterThan(8);

  // Screenshot capture smoke check (produces a valid PNG buffer)
  const shot = await canvas.screenshot();
  expect(shot.byteLength).toBeGreaterThan(1000);

  // Trigger validation error state and confirm canvas visually repaints
  await focusField(page, 'Submit');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const withError = await sampleCanvas();
  expect(withError.checksum).not.toBe(light.checksum);

  // Switch theme mode to dark and confirm canvas pixels change dramatically
  await page.evaluate(() => {
    const h = (document.getElementById('f') as HTMLElement & { handle: { setTheme(t: string, m: 'dark'): void } }).handle;
    h.setTheme('indigo', 'dark');
  });
  await page.waitForTimeout(150);
  const dark = await sampleCanvas();
  expect(dark.checksum).not.toBe(withError.checksum);
});
