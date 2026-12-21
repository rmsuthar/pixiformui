import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// Real touch drags are sent through the Chrome DevTools protocol.
test.skip(({ browserName }) => browserName !== 'chromium', 'touch drags use CDP (Chromium only)');

/** A real touch drag (touchstart → touchmove… → touchend) via the DevTools protocol. */
async function drag(page: Page, x: number, y: number, dx: number, dy: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const point = (px: number, py: number) => [{ x: Math.round(px), y: Math.round(py) }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(x, y) });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x + (dx * i) / 10, y + (dy * i) / 10) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(250);
}

test('signing with a mostly-vertical touch drag draws ink and never scrolls the page', async ({ page }) => {
  await page.goto('/tests/e2e/pages/signature.html');
  await expect(page.locator('canvas').first()).toBeVisible();

  // A point inside the pad body (below the label, away from the Undo/Clear buttons).
  const p = await page.evaluate(() => {
    const c = (window as any).__handle.get('sig');
    const b = c.getBounds();
    const r = document.querySelector('#f canvas')!.getBoundingClientRect();
    return { x: r.left + b.x + b.width * 0.3, y: r.top + b.y + b.height * 0.65 };
  });

  // A signer’s stroke travels vertically as much as horizontally — exactly the
  // gesture the browser would otherwise take over for page scrolling.
  await drag(page, p.x, p.y, 60, -90);

  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const strokes = await page.evaluate(() => (window as any).__handle.get('sig').getStrokes().length);
  expect(strokes).toBeGreaterThan(0);
  const value = await page.evaluate(() => (window as any).__handle.values().sig);
  expect(String(value)).not.toBe('');
});
