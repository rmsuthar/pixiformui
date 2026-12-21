/** pixiformui/signature: SignaturePad vector strokes, SVG/JSON/PNG serialization, pointer & keyboard interactions.  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { lightTheme } from '../src/lib/theme.ts';
import type { FederatedPointerEvent } from '../src/lib/render/canvas.ts';

const root = new URL('../', import.meta.url).pathname;

// Bundle signature & ssr modules once via esbuild so extensionless imports inside src/lib/ resolve cleanly in Node ESM.
const bundleDir = mkdtempSync(join(tmpdir(), 'pf-sig-'));
const bundleEntry = async (entry: string) => {
  const out = join(bundleDir, entry.replace(/\W/g, '_') + '.mjs');
  await build({
    entryPoints: [new URL(entry, import.meta.url).pathname],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    logLevel: 'silent',
  });
  return import(out);
};
const sigMod = await bundleEntry('../src/lib/signature.ts');
const ssrMod = await bundleEntry('../src/lib/ssr.ts');
rmSync(bundleDir, { recursive: true, force: true });

function withDomStubs<T>(fn: () => T | Promise<T>): T | Promise<T> {
  const prevDoc = globalThis.document;
  const prevPath = globalThis.Path2D;
  const prevKey = globalThis.KeyboardEvent;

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
    lineCap: 'butt',
    lineJoin: 'miter',
    measureText: (s: string) => ({ width: s.length * 7 }),
    fillRect() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    fill() {},
    stroke() {},
  };
  (globalThis as Record<string, unknown>).Path2D = FakePath2D;
  (globalThis as Record<string, unknown>).KeyboardEvent = class {
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    constructor(_type: string, init: { key: string; ctrlKey?: boolean; metaKey?: boolean }) {
      this.key = init.key;
      this.ctrlKey = !!init.ctrlKey;
      this.metaKey = !!init.metaKey;
    }
  };
  (globalThis as Record<string, unknown>).document = {
    createElement: (tag: string) =>
      tag === 'canvas'
        ? { width: 0, height: 0, getContext: () => fakeCtx, toDataURL: (t: string) => `data:${t};base64,FAKE` }
        : { style: {}, setAttribute() {} },
  };
  const restore = () => {
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Path2D = prevPath;
    (globalThis as Record<string, unknown>).KeyboardEvent = prevKey;
  };
  try {
    const res = fn();
    if (res && typeof (res as Promise<T>).then === 'function') {
      return (res as Promise<T>).finally(restore);
    }
    restore();
    return res;
  } catch (err) {
    restore();
    throw err;
  }
}

function makeMockUI() {
  const listeners = new Map<string, Set<{ fn: (...a: unknown[]) => void; ctx: unknown }>>();
  const announcements: string[] = [];
  const touch = { claims: 0, releases: 0 };
  const ui = {
    theme: lightTheme,
    focus: {
      claimed: false,
      pointerCaptured: false,
      gestureMoved: false,
      register() {},
      unregister() {},
      focus() {},
      blur() {},
      sync() {},
    },
    tooltip: { isOpen: false, anchor: null, show() {}, hide() {}, toggle() {} },
    ownTouch: () => {
      touch.claims++;
      return () => touch.releases++;
    },
    announcer: { announce: (msg: string) => announcements.push(msg) },
    on(ev: string, fn: (...a: unknown[]) => void, ctx?: unknown) {
      let set = listeners.get(ev);
      if (!set) listeners.set(ev, (set = new Set()));
      set.add({ fn, ctx });
    },
    off(ev: string, fn: (...a: unknown[]) => void, ctx?: unknown) {
      const set = listeners.get(ev);
      if (!set) return;
      for (const item of [...set]) {
        if (item.fn === fn && item.ctx === ctx) set.delete(item);
      }
    },
  };
  return { ui, announcements, touch };
}

function ptrEvent(x: number, y: number, pointerId = 1): FederatedPointerEvent {
  return {
    pointerId,
    pointerType: 'mouse',
    button: 0,
    getLocalPosition: () => ({ x, y }),
    stopPropagation() {},
  } as unknown as FederatedPointerEvent;
}

test('strokesToSvg and parseSignatureValue round-trip smoothly', () => {
  assert.equal(sigMod.strokesToSvg([], 320, 140), '');
  const strokes = [
    [
      { x: 10, y: 20, t: 0 },
      { x: 25, y: 35, t: 10 },
      { x: 50, y: 22, t: 25 },
      { x: 80, y: 40, t: 40 },
    ],
    [{ x: 120, y: 60, t: 0 }],
  ];
  const svg = sigMod.strokesToSvg(strokes, 320, 140, { penColor: 0x2563eb, penWidth: 2.5 });
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 320 140"/);
  assert.ok(svg.includes('stroke="#2563eb"'));
  assert.ok(svg.includes('Q'));

  const parsed = sigMod.parseSignatureValue(svg);
  assert.ok(parsed && parsed.strokes.length === 2);
  assert.equal(parsed.width, 320);
  assert.equal(parsed.height, 140);
  assert.equal(sigMod.parseSignatureValue('not-an-svg'), null);
});

test('SignaturePad captures pointer drawing, undo, clear, keyboard shortcuts and validation', async () => {
  await withDomStubs(async () => {
    const { ui, announcements, touch } = makeMockUI();
    const pad = new sigMod.SignaturePad(ui, { name: 'sig', label: 'Signature', required: true });

    // The pad claims touch for its lifetime (signing must never scroll the page), released on destroy.
    assert.equal(touch.claims, 1);
    assert.equal(pad.isEmpty(), true);
    assert.equal(pad.getValue(), '');
    assert.equal(await pad.validate(), 'Signature is required.');

    // Draw stroke 1
    pad.body.emit('pointerdown', ptrEvent(20, 50));
    assert.equal(ui.focus.pointerCaptured, true);
    pad.body.emit('globalpointermove', ptrEvent(40, 60));
    pad.body.emit('globalpointermove', ptrEvent(70, 55));
    pad.body.emit('pointerup', ptrEvent(70, 55));
    assert.equal(ui.focus.pointerCaptured, false);

    // Draw stroke 2
    pad.body.emit('pointerdown', ptrEvent(90, 40));
    pad.body.emit('globalpointermove', ptrEvent(115, 70));
    pad.body.emit('pointerup', ptrEvent(115, 70));

    assert.equal(pad.isEmpty(), false);
    assert.equal(pad.getStrokes().length, 2);
    assert.match(pad.getValue(), /^<svg /);
    assert.equal(await pad.validate(), null);

    // Ctrl+Z undoes the last stroke
    assert.equal(pad.handleKeyDown(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true })), true);
    assert.equal(pad.getStrokes().length, 1);
    assert.match(announcements.at(-1) ?? '', /undone/i);

    // Delete clears completely
    assert.equal(pad.handleKeyDown(new KeyboardEvent('keydown', { key: 'Delete' })), true);
    assert.equal(pad.isEmpty(), true);
    assert.equal(pad.getValue(), '');

    // Round-trip setValue with SVG
    const sampleSvg = sigMod.strokesToSvg([[{ x: 12, y: 18, t: 0 }, { x: 60, y: 40, t: 20 }]], 320, 140);
    pad.setValue(sampleSvg);
    assert.equal(pad.getStrokes().length, 1);
    assert.match(pad.toJSON(), /"strokes":/);
    assert.equal(pad.toDataURL('image/png'), 'data:image/png;base64,FAKE');

    pad.destroy();
    assert.equal(touch.releases, 1);
  });
});

test('signatureField helper, png format, and SSR skeleton', () => {
  withDomStubs(() => {
    const { ui } = makeMockUI();
    const cfg = sigMod.signatureField({ name: 'sig', label: 'Sign', required: true, format: 'png' });
    assert.equal(cfg.type, 'custom');
    const pad = (cfg as { create: (u: typeof ui) => InstanceType<typeof sigMod.SignaturePad> }).create(ui);
    pad.setStrokes([[{ x: 10, y: 10, t: 0 }, { x: 50, y: 50, t: 10 }]]);
    assert.equal(pad.getValue(), 'data:image/png;base64,FAKE');
    pad.destroy();
  });

  const html = ssrMod.pixiformSkeleton({
    fields: [{ type: 'signature', name: 'sig', label: 'Your signature', required: true }],
  });
  assert.ok(html.includes('Your signature *'));
  assert.ok(html.includes('pf-skel-box pf-skel-rows4'));

  const distPkg = join(root, 'dist-lib/package.json');
  if (existsSync(distPkg)) {
    const pkg = JSON.parse(readFileSync(distPkg, 'utf8'));
    assert.equal(pkg.exports['./signature'].import, './pixiformui-signature.js');
    assert.ok(pkg.sideEffects.includes('./pixiformui-signature.js'));
  }
});
