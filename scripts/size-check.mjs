// Fails if the published bundles grow past their gzip budgets (npm run size; runs in CI).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGETS = {
  'dist-lib/pixiformui.standalone.js': 72 * 1024, // embedding surface, minified (≈64 KB in 0.1.6: + proof-of-work, human check; +2 KB in 0.1.12 for multi-step forms; +5 KB in 0.1.18 for presets/phone; +2 KB in 0.1.25 for RTL mirroring; −5.6 KB in 0.1.26: standalone now exports only the embedding surface instead of the whole API — budget lowered to bank the diet)
  'dist-lib/pixiformui-ssr.js': 8 * 1024, // pixiformui/ssr: skeleton + its CSS
  'dist-lib/pixiformui-file.standalone.js': 75 * 1024, // standalone + file uploads, minified (+4 KB in 0.1.18 for presets; +2 KB in 0.1.25 alongside the standalone raise; −5.6 KB in 0.1.26 from the standalone export trim — budget lowered to bank it)
  'dist-lib/pixiformui-file.js': 8 * 1024,
  'dist-lib/pixiformui-exam.js': 6 * 1024, // pixiformui/exam (the core comes from pixiformui)
  'dist-lib/pixiformui-translate.js': 4 * 1024, // pixiformui/translate (no dependencies) // pixiformui/file: file field + PFF1 encryption (the core comes from pixiformui)
  'dist-lib/pixiformui-locales.js': 8 * 1024, // pixiformui/locales: built-in chrome locale packs
  'dist-lib/pixiformui-drafts.js': 4 * 1024, // pixiformui/drafts: AES-256-GCM autosave + PFE1 draft sealing
  'dist-lib/pixiformui-react.js': 4 * 1024, // pixiformui/react: <PixiForm> component & usePixiForm hook (external react/core/ssr)
  'dist-lib/pixiformui-vue.js': 4 * 1024, // pixiformui/vue: <PixiForm> component & usePixiForm composable (external vue/core/ssr)
  'dist-lib/pixiformui-svelte.js': 4 * 1024, // pixiformui/svelte: use:pixiform Svelte action (external core)
  'dist-lib/pixiformui-signature.js': 6 * 1024, // pixiformui/signature: SignaturePad control (external core)
  'dist-lib/pixiformui.js': 98 * 1024, // ES module, unminified with comments; apps minify it (≈84 KB in 0.1.6; +1 KB budget in 0.1.10 for the pop-out dialog, +2 KB in 0.1.12 for multi-step forms; +7 KB in 0.1.18 for preset validations and phone rules)
};
let failed = false;
for (const [file, budget] of Object.entries(BUDGETS)) {
  const size = gzipSync(readFileSync(new URL(`../${file}`, import.meta.url)), { level: 9 }).length;
  const ok = size <= budget;
  failed ||= !ok;
  console.log(`${ok ? '✓' : '✗'} ${file}: ${(size / 1024).toFixed(1)} KB gzip (budget ${(budget / 1024).toFixed(0)} KB)`);
  if (ok && size > budget * 0.9) console.warn(`  ⚠ ${file}: within 10% of its budget — plan a diet before the next feature, do not just raise it.`);
}
if (failed) {
  console.error('Bundle size budget exceeded. Trim the code or raise the budget deliberately in scripts/size-check.mjs.');
  process.exit(1);
}
