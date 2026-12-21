/** pixiformui/react: SSR skeleton rendering, StrictMode mount cancellation, theme updates and event forwarding.  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url).pathname;

const STUB_REACT = `
  export const __h = {
    refs: [], states: [], effects: [], cleanups: [], refIdx: 0, stateIdx: 0, effectIdx: 0,
    mounts: [], handles: [], resolvers: [],
    resetTree() {
      this.refs = [];
      this.states = [];
      this.effects = [];
      this.cleanups = [];
      this.refIdx = 0;
      this.stateIdx = 0;
      this.effectIdx = 0;
    },
    begin() { this.refIdx = 0; this.stateIdx = 0; this.effectIdx = 0; },
    flush() {
      for (let i = 0; i < this.effects.length; i++) {
        const fn = this.effects[i];
        if (!fn) continue;
        this.effects[i] = null;
        if (this.cleanups[i]) this.cleanups[i]();
        const c = fn();
        if (typeof c === 'function') this.cleanups[i] = c;
      }
    },
    unmount() { for (const c of this.cleanups) if (c) c(); this.cleanups = []; },
  };
  export function createElement(type, props) { return { type, props }; }
  export function useRef(init) { const i = __h.refIdx++; if (!__h.refs[i]) __h.refs[i] = { current: init }; return __h.refs[i]; }
  export function useState(init) {
    const i = __h.stateIdx++;
    if (!(i in __h.states)) __h.states[i] = typeof init === 'function' ? init() : init;
    return [__h.states[i], (v) => { __h.states[i] = typeof v === 'function' ? v(__h.states[i]) : v; }];
  }
  export function useEffect(fn, deps) {
    const i = __h.effectIdx++;
    const prev = __h.refs[500 + i];
    const dirty = !prev || !deps || deps.length !== prev.length || deps.some((d, x) => !Object.is(d, prev[x]));
    __h.refs[500 + i] = deps;
    if (dirty) __h.effects[i] = fn;
  }
  export function useMemo(fn) { return fn(); }
`;

const STUB_CORE = `
  import { __h } from 'react';
  export function mountPixiForm(host, config) {
    __h.mounts.push({ host, config });
    return new Promise((resolve) => {
      __h.resolvers.push(() => {
        const h = {
          state: 'ready',
          destroyed: false,
          themes: [],
          destroy() { this.destroyed = true; this.state = 'destroyed'; config.on?.destroy?.({}); },
          setTheme(t, m) { this.themes.push([t, m]); },
        };
        __h.handles.push(h);
        resolve(h);
      });
    });
  }
`;

async function loadReactHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'pf-react-'));
  const out = join(dir, 'bundle.mjs');
  await build({
    stdin: {
      contents: `import * as reactStub from 'react'; export { reactStub }; export * from ${JSON.stringify(join(root, 'src/lib/react.ts'))};`,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    logLevel: 'silent',
    plugins: [
      {
        name: 'react-harness-stubs',
        setup(b) {
          b.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'stub' }));
          b.onResolve({ filter: /[\\/]src[\\/]lib[\\/]index(\.ts)?$|^\.\/index$/ }, () => ({ path: 'core', namespace: 'stub' }));
          b.onLoad({ filter: /^react$/, namespace: 'stub' }, () => ({ contents: STUB_REACT, loader: 'js' }));
          b.onLoad({ filter: /^core$/, namespace: 'stub' }, () => ({ contents: STUB_CORE, loader: 'js' }));
        },
      },
    ],
  });
  const mod = await import(out);
  return { mod, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('built dist-lib/pixiformui-react.js (when present) has use client directive and external imports', () => {
  const distFile = join(root, 'dist-lib/pixiformui-react.js');
  if (!existsSync(distFile)) return;
  const code = readFileSync(distFile, 'utf8');
  assert.match(code, /^"use client";/);
  assert.ok(code.includes('from"react"') || code.includes("from 'react'"));
  assert.ok(code.includes('from"pixiformui"') || code.includes("from 'pixiformui'"));
  assert.ok(code.includes('from"pixiformui/ssr"') || code.includes("from 'pixiformui/ssr'"));
});

test('PixiForm renders SSR skeleton HTML when skeleton=true and skips it otherwise', async () => {
  const { mod, cleanup } = await loadReactHarness();
  try {
    const config = { title: 'Sign <in>', fields: [{ type: 'email' as const, name: 'email', label: 'Email', required: true }] };
    const withSkel = mod.PixiForm({ config, skeleton: true, className: 'box', id: 'f1' });
    assert.equal(withSkel.type, 'div');
    assert.equal(withSkel.props.id, 'f1');
    assert.equal(withSkel.props.className, 'box');
    assert.equal(withSkel.props.suppressHydrationWarning, true);
    assert.ok(withSkel.props.dangerouslySetInnerHTML.__html.includes('Sign &lt;in&gt;'));
    assert.ok(withSkel.props.dangerouslySetInnerHTML.__html.includes('Email *'));

    const plain = mod.PixiForm({ config });
    assert.equal(plain.props.dangerouslySetInnerHTML, undefined);
  } finally {
    cleanup();
  }
});

test('usePixiForm handles StrictMode double-mount, live theme updates and reactive event callbacks', async () => {
  const { mod, cleanup } = await loadReactHarness();
  try {
    const { __h } = mod.reactStub;
    const readyHandles: unknown[] = [];
    const successes: string[] = [];
    const config = {
      fields: [],
      theme: 'indigo' as const,
      on: { success: (e: { result: { message?: string } }) => successes.push(`cfg:${e.result.message}`) },
    };

    // StrictMode mount 1 + attach DOM host
    __h.begin();
    const res1 = mod.usePixiForm(config, { theme: 'indigo', onReady: (h: unknown) => readyHandles.push(h) });
    (res1.ref as { current: unknown }).current = { tagName: 'DIV' };
    __h.flush();
    assert.equal(__h.mounts.length, 1);

    // StrictMode cleanup fires BEFORE mount #1 resolves -> resolves late -> destroyed immediately, no onReady
    __h.unmount();
    __h.resolvers[0]();
    await Promise.resolve();
    assert.equal(__h.handles[0].destroyed, true, 'cancelled mount is destroyed immediately');
    assert.equal(readyHandles.length, 0, 'cancelled mount does not fire onReady');

    // StrictMode mount 2 (fresh component instance / remounted tree)
    __h.resetTree();
    __h.begin();
    const res2 = mod.usePixiForm(config, {
      theme: 'indigo',
      onReady: (h: unknown) => readyHandles.push(h),
      onSuccess: (e: { result: { message?: string } }) => successes.push(`prop1:${e.result.message}`),
    });
    (res2.ref as { current: unknown }).current = { tagName: 'DIV' };
    __h.flush();
    __h.resolvers[1]();
    await Promise.resolve();
    assert.equal(__h.handles[1].destroyed, false);
    assert.equal(readyHandles.length, 1);

    // Re-render with live theme change + new inline onSuccess callback -> NO remount, live setTheme, fresh callback runs
    __h.begin();
    const res3 = mod.usePixiForm(config, {
      theme: 'teal',
      mode: 'dark',
      onSuccess: (e: { result: { message?: string } }) => successes.push(`prop2:${e.result.message}`),
    });
    __h.flush();
    assert.equal(__h.mounts.length, 2, 'theme/callback change does not remount');
    assert.deepEqual(__h.handles[1].themes, [['teal', 'dark']]);
    assert.equal(res3.ready, true);

    __h.mounts[1].config.on.success({ result: { ok: true, message: 'ok' } });
    assert.deepEqual(successes, ['cfg:ok', 'prop2:ok']);

    __h.unmount();
    assert.equal(__h.handles[1].destroyed, true);
  } finally {
    cleanup();
  }
});
