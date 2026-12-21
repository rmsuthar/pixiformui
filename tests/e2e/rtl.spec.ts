import { expect, test } from '@playwright/test';
import { mountElement } from './helpers';

test.use({ bypassCSP: true });

/** Centroid (x as a fraction of width) of dark pixels only — text and borders, not the card fill. */
async function inkCentroidX(page: import('@playwright/test').Page): Promise<number> {
  return page.locator('canvas').first().evaluate((el: HTMLCanvasElement) => {
    const ctx = el.getContext('2d')!;
    const { width, height } = el;
    const data = ctx.getImageData(0, 0, width, height).data;
    let sumX = 0;
    let count = 0;
    for (let y = 0; y < height; y += 3) {
      for (let x = 0; x < width; x += 3) {
        const i = (y * width + x) * 4;
        if (data[i + 3] > 0 && data[i] + data[i + 1] + data[i + 2] < 300) {
          sumX += x;
          count++;
        }
      }
    }
    return count ? sumX / count / width : 0.5;
  });
}

test('RTL: flipping document dir live re-mirrors the form and its outline', async ({ page }) => {
  await mountElement(
    page,
    `{
      title: 'Direction',
      theme: 'indigo',
      mode: 'light',
      form: { botGuard: false },
      fields: [
        { type: 'checkbox', name: 'agree', label: 'Agree', required: true },
      ],
      onSubmit: async () => ({ ok: true }),
    }`,
  );

  const outline = page.locator('.pixiform-a11y').first();
  await expect(outline).toHaveAttribute('dir', 'ltr');
  const ltrX = await inkCentroidX(page);
  expect(ltrX).toBeLessThan(0.5); // checkbox box + label anchor at the left (start) edge

  // An SPA flipping direction on language switch: no remount, no handle call.
  await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  await expect(outline).toHaveAttribute('dir', 'rtl');
  // Wait for the repaint to settle, then the ink must anchor at the right edge.
  await page.waitForTimeout(150);
  const rtlX = await inkCentroidX(page);
  expect(rtlX).toBeGreaterThan(0.5);
  expect(rtlX).toBeGreaterThan(ltrX + 0.03);

  // And back again.
  await page.evaluate(() => document.documentElement.setAttribute('dir', 'ltr'));
  await expect(outline).toHaveAttribute('dir', 'ltr');
  await page.waitForTimeout(150);
  const backX = await inkCentroidX(page);
  expect(backX).toBeLessThan(0.5);
});
