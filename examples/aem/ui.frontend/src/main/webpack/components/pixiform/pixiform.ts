// Mounts a PixiFormUI form on every element the Secure Form component renders. Import this file from
// ui.frontend/src/main/webpack/site/main.ts so it is bundled into clientlib-site.
import { mountPixiForm, type PixiFormConfig, type PixiFormHandle } from 'pixiformui';

const SELECTOR = '[data-pixiform-config]';
const handles = new WeakMap<HTMLElement, PixiFormHandle>();
const pending = new WeakSet<HTMLElement>();

async function mount(el: HTMLElement): Promise<void> {
  if (handles.has(el) || pending.has(el)) return;
  pending.add(el);
  try {
    let config = JSON.parse(el.dataset.pixiformConfig ?? '{}') as PixiFormConfig;
    const cloud = el.dataset.cloudConfig;
    if (cloud) {
      // A PixiForm Cloud form: its saved design (with Cloud's submit settings), then the dialog's texts on top.
      // Cloud only answers this site if it is in the form's allowed sites.
      const res = await fetch(cloud, { credentials: 'omit' });
      const body = (await res.json().catch(() => ({}))) as { config?: PixiFormConfig; message?: string };
      if (!res.ok || !body.config) throw new Error(body.message ?? `Cloud answered ${res.status}`);
      config = { ...body.config, ...config };
    }
    const action = el.dataset.action || '';
    const session = el.dataset.session || '';
    if (action) config.action = action;
    if (session) config.session = session;
    // The library only posts to another site (such as PixiForm Cloud) when it is listed, and only over HTTPS.
    const target = action ? new URL(action, location.href) : null;
    if (target && target.origin !== location.origin && target.protocol === 'https:') {
      config.submitOptions = { ...config.submitOptions, allowedOrigins: [target.origin] };
    }
    // Configs from the dialog are JSON. Add validators or onSubmit code here, by field name, if you need them.
    const handle = await mountPixiForm(el, config);
    if (el.isConnected) handles.set(el, handle);
    else handle.destroy(); // removed while loading (the editor re-renders after each dialog save)
  } catch (err) {
    console.error('Secure Form: could not mount', err);
    if (!handles.has(el)) el.textContent = 'This form couldn’t be loaded. Please try again later.';
  } finally {
    pending.delete(el);
  }
}

function unmount(el: HTMLElement): void {
  handles.get(el)?.destroy(); // wipes secrets from memory and removes the canvas
  handles.delete(el);
}

function each(node: Node, fn: (el: HTMLElement) => void): void {
  if (!(node instanceof HTMLElement)) return;
  if (node.matches(SELECTOR)) fn(node);
  node.querySelectorAll<HTMLElement>(SELECTOR).forEach(fn);
}

function start(): void {
  each(document.body, (el) => void mount(el));
  // The AEM page editor replaces a component's markup after each dialog save.
  new MutationObserver((records) => {
    for (const r of records) {
      r.removedNodes.forEach((n) => each(n, unmount));
      r.addedNodes.forEach((n) => each(n, (el) => void mount(el)));
    }
  }).observe(document.body, { childList: true, subtree: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
