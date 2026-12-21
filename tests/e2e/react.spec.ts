import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { focusField } from './helpers';

// The React example is a real Vite app using the published wrapper from dist-lib;
// build it once (relative base so the dev server can serve it from its folder).
test.beforeAll(() => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
  execSync('npx vite build --base=./', { cwd: join(root, 'examples/react'), stdio: 'pipe' });
});

test.use({ bypassCSP: true });

test('React: <PixiForm> mounts once (StrictMode), re-themes live, and submits through React state', async ({ page }) => {
  await page.goto('/examples/react/dist/index.html');

  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  // StrictMode double-invokes effects in dev; the wrapper must still mount exactly one form.
  await expect(page.locator('canvas')).toHaveCount(1);
  for (const label of ['Email', 'Password', 'Authenticator code', 'Keep me signed in']) {
    await expect(page.locator(`.pixiform-a11y [aria-label^="${label}"]`).first()).toBeAttached();
  }

  const checksum = () =>
    canvas.evaluate((el: HTMLCanvasElement) => {
      const data = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
      let s = 0;
      for (let i = 0; i < data.length; i += 4 * 31) s = (s * 31 + data[i] + data[i + 1] + data[i + 2]) >>> 0;
      return s;
    });
  const before = await checksum();
  await page.getByRole('button', { name: 'teal' }).click();
  await expect.poll(checksum).not.toBe(before); // theme prop updated the live form

  await focusField(page, 'Email');
  await page.keyboard.type('ada@example.com');
  await focusField(page, 'Password');
  await page.keyboard.type('correct horse battery');
  await focusField(page, 'Authenticator code');
  await page.keyboard.type('123456');

  await focusField(page, 'Sign in');
  await page.keyboard.press('Enter');
  await expect(page.locator('li', { hasText: 'submitted ada@example.com' })).toBeVisible();
});
