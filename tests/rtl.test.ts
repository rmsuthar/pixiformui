/** RTL layout and text-direction mirroring across Row, Control, Checkbox, Switch, RadioGroup, Select, Slider & FieldGroup.  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { lightTheme } from '../src/lib/theme.ts';

const bundleDir = mkdtempSync(join(tmpdir(), 'pf-rtl-'));
const bundleOut = join(bundleDir, 'lib.mjs');
await build({
  stdin: {
    contents: `
      export { Row } from './src/lib/layout.ts';
      export { Checkbox } from './src/lib/controls/Checkbox.ts';
      export { Switch } from './src/lib/controls/Switch.ts';
      export { RadioGroup } from './src/lib/controls/RadioGroup.ts';
      export { Select } from './src/lib/controls/Select.ts';
      export { Slider } from './src/lib/controls/Slider.ts';
      export { FieldGroup } from './src/lib/FieldGroup.ts';
      export { Container } from './src/lib/render/canvas.ts';
    `,
    resolveDir: new URL('../', import.meta.url).pathname,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: bundleOut,
  logLevel: 'silent',
});
const lib = await import(bundleOut);
rmSync(bundleDir, { recursive: true, force: true });

function withCanvasStub<T>(fn: () => T): T {
  const prevDoc = globalThis.document;
  const prevPath = globalThis.Path2D;
  const prevWin = globalThis.window;

  class FakePath2D {
    rect() {}
    roundRect() {}
    moveTo() {}
    lineTo() {}
    quadraticCurveTo() {}
    arc() {}
    closePath() {}
    addPath() {}
  }
  const fakeCtx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    measureText: (s: string) => ({ width: s.length * 7 }),
  };
  (globalThis as Record<string, unknown>).Path2D = FakePath2D;
  (globalThis as Record<string, unknown>).window = { setTimeout, clearTimeout };
  (globalThis as Record<string, unknown>).document = {
    createElement: (tag: string) =>
      tag === 'canvas'
        ? { width: 0, height: 0, getContext: () => fakeCtx }
        : { style: {}, setAttribute() {} },
  };
  try {
    return fn();
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Path2D = prevPath;
    (globalThis as Record<string, unknown>).window = prevWin;
  }
}

function makeUi(rtl: boolean) {
  let isRtl = rtl;
  const listeners = new Map<string, Set<{ fn: (...a: unknown[]) => void; ctx: unknown }>>();
  return {
    get rtl() {
      return isRtl;
    },
    set rtl(v: boolean) {
      isRtl = v;
      for (const item of [...(listeners.get('themechange') ?? [])]) item.fn.call(item.ctx);
    },
    theme: lightTheme,
    app: { screen: { width: 800, height: 600 }, canvas: { parentElement: null } },
    overlay: { addChild() {}, removeChild() {}, toLocal: (p: { x: number; y: number }) => p },
    ticker: { add() {}, remove() {} },
    focus: {
      claimed: false,
      pointerCaptured: false,
      gestureMoved: false,
      current: null,
      register() {},
      unregister() {},
      focus() {},
      blur() {},
      sync() {},
    },
    tooltip: { isOpen: false, anchor: null, show() {}, hide() {}, toggle() {} },
    announcer: { announce() {} },
    on(ev: string, fn: (...a: unknown[]) => void, ctx?: unknown) {
      let set = listeners.get(ev);
      if (!set) listeners.set(ev, (set = new Set()));
      set.add({ fn, ctx });
    },
    off() {},
    emit() {},
  };
}

test('Row reverses column positions in RTL while stacking identically below breakpoint', () => {
  const a = new lib.Container();
  const b = new lib.Container();
  Object.defineProperty(a, 'layoutHeight', { value: 40 });
  Object.defineProperty(b, 'layoutHeight', { value: 40 });
  let rtl = false;
  const row = new lib.Row([a, b], 16, 480, () => rtl);

  row.layout(500);
  assert.equal(a.position.x, 0);
  assert.equal(b.position.x, 258);

  rtl = true;
  row.layout(500);
  assert.equal(a.position.x, 258, 'first field sits on the right in RTL');
  assert.equal(b.position.x, 0, 'second field sits on the left in RTL');

  row.layout(360);
  assert.equal(a.position.x, 0);
  assert.equal(b.position.x, 0);
  assert.equal(b.position.y, 56);
});

test('Checkbox, Switch, RadioGroup, Select, Slider and FieldGroup mirror coordinates in RTL', () => {
  withCanvasStub(() => {
    const ui = makeUi(false);
    const w = 320;

    // Checkbox inlineLabel jumps left and box moves right on RTL toggle
    const cb = new lib.Checkbox(ui, { name: 'terms', label: 'Accept', width: w });
    const cbLtrX = (cb as unknown as { inlineLabel: { x: number } }).inlineLabel.x;
    assert.ok(cbLtrX > 0 && cbLtrX < 40);

    ui.rtl = true;
    cb.layout(w);
    const cbRtlX = (cb as unknown as { inlineLabel: { x: number } }).inlineLabel.x;
    assert.equal(cbRtlX, 0);

    // Switch title shifts right when track moves to left (x = 0)
    ui.rtl = false;
    const sw = new lib.Switch(ui, { name: 'notify', label: 'Alerts', width: w });
    assert.equal((sw as unknown as { title: { x: number } }).title.x, 0);
    ui.rtl = true;
    sw.layout(w);
    assert.ok((sw as unknown as { title: { x: number } }).title.x > 40);

    // Select valueText right-aligns in RTL
    const sel = new lib.Select(ui, {
      name: 'role',
      label: 'Role',
      width: w,
      options: [{ value: 'a', label: 'Admin' }],
      value: 'a',
    });
    const selRtlX = (sel as unknown as { valueText: { x: number } }).valueText.x;
    assert.ok(selRtlX > 200, `expected RTL select valueText near right edge, got ${selRtlX}`);

    // Slider valueText moves to left (x = 0) in RTL
    const slider = new lib.Slider(ui, { name: 'vol', label: 'Volume', width: w, value: 50 });
    assert.equal((slider as unknown as { valueText: { x: number } }).valueText.x, 0);

    // RadioGroup items flow right-to-left in RTL
    const rg = new lib.RadioGroup(ui, {
      name: 'tier',
      label: 'Tier',
      direction: 'horizontal',
      width: w,
      options: [{ value: '1', label: 'One' }, { value: '2', label: 'Two' }],
    });
    const items = (rg as unknown as { items: { x: number; w: number }[] }).items;
    assert.ok(items[0].x > items[1].x, 'first radio item placed to the right of second in RTL');

    // FieldGroup title shifts past chevron/badge reserve in RTL
    const fg = new lib.FieldGroup(ui, { title: 'Section', collapsible: true, width: w });
    assert.ok((fg as unknown as { titleText: { x: number } }).titleText.x > 0);
  });
});
