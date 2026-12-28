/** pixiformui/vue & pixiformui/svelte: lifecycle, async cancellation, live theming and event forwarding.  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url).pathname;

const STUB_VUE = `
  export const __v = {
    mounts: [], handles: [], resolvers: [], mountedHooks: [], unmountHooks: [], watchers: [],
    reset() {
      this.mounts = []; this.handles = []; this.resolvers = [];
      this.mountedHooks = []; this.unmountHooks = []; this.watchers = [];
    },
    triggerMount() { for (const fn of this.mountedHooks) fn(); },
    triggerUnmount() { for (const fn of this.unmountHooks) fn(); },
    flushWatchers() {
      for (const w of this.watchers) {
        const next = w.source();
        const changed = Array.isArray(next)
          ? !w.prev || next.some((v, i) => !Object.is(v, w.prev[i]))
          : !Object.is(next, w.prev);
        if (changed) {
          const old = w.prev;
          w.prev = next;
          w.cb(next, old);
        }
      }
    },
  };
  export function ref(v) { return { value: v }; }
  export function shallowRef(v) { return { value: v }; }
  export function computed(getter) { return { get value() { return getter(); } }; }
  export function onMounted(fn) { __v.mountedHooks.push(fn); }
  export function onBeforeUnmount(fn) { __v.unmountHooks.push(fn); }
  export function watch(source, cb) { __v.watchers.push({ source, cb, prev: source() }); return () => {}; }
  export function h(type, props) { return { type, props }; }
  export function defineComponent(opts) { return opts; }
`;

const STUB_CORE_FOR_VUE = `
  import { __v } from 'vue';
  export function mountPixiForm(host, config) {
    __v.mounts.push({ host, config });
    return new Promise((resolve) => {
      __v.resolvers.push(() => {
        const h = {
          state: 'ready',
          destroyed: false,
          themes: [],
          destroy() { this.destroyed = true; this.state = 'destroyed'; config.on?.destroy?.({}); },
          setTheme(t, m) { this.themes.push([t, m]); },
        };
        __v.handles.push(h);
        resolve(h);
      });
    });
  }
`;

const STUB_CORE_FOR_SVELTE = `
  export const __s = { mounts: [], handles: [], resolvers: [], reset() { this.mounts = []; this.handles = []; this.resolvers = []; } };
  export function mountPixiForm(host, config) {
    __s.mounts.push({ host, config });
    return new Promise((resolve) => {
      __s.resolvers.push(() => {
        const h = {
          state: 'ready',
          destroyed: false,
          themes: [],
          destroy() { this.destroyed = true; this.state = 'destroyed'; config.on?.destroy?.({}); },
          setTheme(t, m) { this.themes.push([t, m]); },
        };
        __s.handles.push(h);
        resolve(h);
      });
    });
  }
`;

async function loadVueHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'pf-vue-'));
  const out = join(dir, 'bundle.mjs');
  await build({
    stdin: {
      contents: `import * as vueStub from 'vue'; export { vueStub }; export * from ${JSON.stringify(join(root, 'src/lib/vue.ts'))};`,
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
        name: 'vue-harness-stubs',
        setup(b) {
          b.onResolve({ filter: /^vue$/ }, () => ({ path: 'vue', namespace: 'stub' }));
          b.onResolve({ filter: /[\\/]src[\\/]lib[\\/]index(\.ts)?$|^\.\/index$/ }, () => ({ path: 'core', namespace: 'stub' }));
          b.onLoad({ filter: /^vue$/, namespace: 'stub' }, () => ({ contents: STUB_VUE, loader: 'js' }));
          b.onLoad({ filter: /^core$/, namespace: 'stub' }, () => ({ contents: STUB_CORE_FOR_VUE, loader: 'js' }));
        },
      },
    ],
  });
  const mod = await import(out);
  return { mod, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

async function loadSvelteHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'pf-svelte-'));
  const out = join(dir, 'bundle.mjs');
  await build({
    stdin: {
      contents: `export { __s } from './index'; export * from ${JSON.stringify(join(root, 'src/lib/svelte.ts'))};`,
      resolveDir: join(root, 'src/lib'),
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    logLevel: 'silent',
    plugins: [
      {
        name: 'svelte-harness-stubs',
        setup(b) {
          b.onResolve({ filter: /[\\/]src[\\/]lib[\\/]index(\.ts)?$|^\.\/index$/ }, () => ({ path: 'core', namespace: 'stub' }));
          b.onLoad({ filter: /^core$/, namespace: 'stub' }, () => ({ contents: STUB_CORE_FOR_SVELTE, loader: 'js' }));
        },
      },
    ],
  });
  const mod = await import(out);
  return { mod, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('pixiformui/vue: usePixiForm mounts, updates theme live, forwards events, and cancels stale mounts', async () => {
  const { mod, cleanup } = await loadVueHarness();
  try {
    const { vueStub, usePixiForm, PixiForm } = mod;
    const { __v } = vueStub;
    __v.reset();

    const events: string[] = [];
    const cfg1 = { fields: [{ type: 'text', name: 'email', label: 'Email' }] };
    const themeRef = vueStub.ref('indigo');
    const modeRef = vueStub.ref('light');
    const cfgRef = vueStub.ref(cfg1);

    const res = usePixiForm(cfgRef, {
      theme: themeRef,
      mode: modeRef,
      onReady: () => events.push('ready'),
      onSuccess: () => events.push('success'),
    });

    res.hostRef.value = { id: 'vue-host' };
    __v.triggerMount();
    assert.equal(__v.mounts.length, 1);

    __v.resolvers[0]();
    await Promise.resolve();
    assert.equal(res.ready.value, true);
    assert.deepEqual(events, ['ready']);

    // Live theme/mode update does not rebuild.
    themeRef.value = 'teal';
    modeRef.value = 'dark';
    __v.flushWatchers();
    assert.equal(__v.mounts.length, 1);
    assert.deepEqual(__v.handles[0].themes, [['teal', 'dark']]);

    // Events stay wired.
    __v.mounts[0].config.on.success({ ok: true });
    assert.deepEqual(events, ['ready', 'success']);

    // Config change destroys old form and mounts new one; unmount before resolve cancels it.
    cfgRef.value = { fields: [{ type: 'text', name: 'name', label: 'Name' }] };
    __v.flushWatchers();
    assert.equal(__v.handles[0].destroyed, true);
    assert.equal(__v.mounts.length, 2);

    __v.triggerUnmount();
    __v.resolvers[1]();
    await Promise.resolve();
    assert.equal(__v.handles[1].destroyed, true);

    // SSR skeleton branch of <PixiForm> component.
    const emitted: unknown[][] = [];
    const render = PixiForm.setup({ config: cfg1, skeleton: true, id: 'ssr-v' }, { emit: (...a: unknown[]) => emitted.push(a) });
    const vnode = render();
    assert.equal(vnode.type, 'div');
    assert.equal(vnode.props.class, 'pixiform-ssr');
    assert.match(vnode.props.innerHTML, /Email/);
  } finally {
    cleanup();
  }
});

test('pixiformui/svelte: pixiform action mounts, updates theme live, swaps config, and cancels stale mounts', async () => {
  const { mod, cleanup } = await loadSvelteHarness();
  try {
    const { __s, pixiform } = mod;
    __s.reset();

    const events: string[] = [];
    const cfg1 = { fields: [{ type: 'text', name: 'email', label: 'Email' }] };
    const node = { id: 'svelte-host' };

    const action = pixiform(node, {
      config: cfg1,
      theme: 'indigo',
      mode: 'light',
      onReady: () => events.push('ready'),
      onSuccess: () => events.push('success-1'),
    });

    assert.equal(__s.mounts.length, 1);
    __s.resolvers[0]();
    await Promise.resolve();
    assert.deepEqual(events, ['ready']);

    // Update theme + callback without changing config: no remount.
    action.update({
      config: cfg1,
      theme: 'teal',
      mode: 'dark',
      onSuccess: () => events.push('success-2'),
    });
    assert.equal(__s.mounts.length, 1);
    assert.deepEqual(__s.handles[0].themes, [['teal', 'dark']]);

    __s.mounts[0].config.on.success({ ok: true });
    assert.deepEqual(events, ['ready', 'success-2']);

    // Swap config -> destroys old and mounts new; destroy() before resolve cancels pending mount.
    const cfg2 = { fields: [{ type: 'text', name: 'name', label: 'Name' }] };
    action.update({ config: cfg2 });
    assert.equal(__s.handles[0].destroyed, true);
    assert.equal(__s.mounts.length, 2);

    action.destroy();
    __s.resolvers[1]();
    await Promise.resolve();
    assert.equal(__s.handles[1].destroyed, true);
  } finally {
    cleanup();
  }
});
