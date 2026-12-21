/** Encrypted draft autosave (pixiformui/drafts).  npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { clearEncryptedDraft, enableDraftAutosave, loadEncryptedDraft, saveEncryptedDraft, sealDraftSnapshot, type DraftStorage } from '../src/lib/drafts.ts';
import { loadKey, openEnvelope } from '../server/pfe.ts';
import type { PixiFormHandle } from '../src/lib/mount.ts';

function memoryStorage(): DraftStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

test('saveEncryptedDraft and loadEncryptedDraft encrypt with AES-GCM, keep plaintext unreadable, and reject tampering/expiry', async () => {
  const storage = memoryStorage();
  const key = 'draft:signup';
  await saveEncryptedDraft(key, { email: 'ada@example.com', plan: 'pro', ignoreFn: () => {} }, { storage, ttlMs: 60_000 });

  const raw = storage.getItem(key);
  assert.ok(raw && raw.startsWith('pfdr1.'), 'stored value must carry PFDR1 header');
  assert.ok(!raw.includes('ada@example.com'), 'plaintext email must never appear in storage');

  const loaded = await loadEncryptedDraft(key, { storage });
  assert.ok(loaded);
  assert.deepEqual(loaded.data, { email: 'ada@example.com', plan: 'pro' });

  // Wrong key (AAD mismatch) or tampered ciphertext fails cleanly and wipes storage
  assert.equal(await loadEncryptedDraft('draft:other', { storage: { ...storage, getItem: () => raw } }), null);
  const chars = [...raw];
  chars[chars.length - 4] = chars[chars.length - 4] === 'A' ? 'B' : 'A';
  storage.setItem(key, chars.join(''));
  assert.equal(await loadEncryptedDraft(key, { storage }), null);
  assert.equal(storage.getItem(key), null, 'tampered draft is wiped');

  // Expired drafts reject and wipe
  await saveEncryptedDraft(key, { email: 'old@example.com' }, { storage, ttlMs: 1000 });
  const realNow = Date.now;
  Date.now = () => realNow() + 5000;
  try {
    assert.equal(await loadEncryptedDraft(key, { storage }), null);
    assert.equal(storage.getItem(key), null);
  } finally {
    Date.now = realNow;
  }
});

test('passphrase-derived keys isolate drafts cleanly', async () => {
  const storage = memoryStorage();
  await saveEncryptedDraft('k1', { name: 'Grace' }, { storage, secret: undefined, key: 'user-session-secret-1' } as never);
  const ok = await loadEncryptedDraft('k1', { storage, key: 'user-session-secret-1' });
  assert.deepEqual(ok?.data, { name: 'Grace' });
  assert.equal(await loadEncryptedDraft('k1', { storage, key: 'wrong-secret' }), null);
});

test('enableDraftAutosave restores saved values, omits secrets/humanCheck, saves on change, and clears on success', async () => {
  const storage = memoryStorage();
  const key = 'draft:form';
  await saveEncryptedDraft(key, { name: 'Ada', plan: 'team' }, { storage });

  const listeners = new Map<string, Set<() => void>>();
  let applied: Record<string, unknown> | null = null;
  let serializeArgs: unknown = null;
  const mockHandle = {
    controls: {
      name: { secure: false, sensitive: false, getValue: () => 'Ada' },
      password: { secure: true, sensitive: true, getValue: () => 'secret' },
      hc: { secure: false, sensitive: false, accessibleHint: true, getValue: () => true },
    },
    form: {
      async serialize(opts: unknown) {
        serializeArgs = opts;
        return { name: 'Ada Lovelace', hc: true };
      },
      setValues(vals: Record<string, unknown>) {
        applied = vals;
        return { applied: Object.keys(vals), skipped: {} };
      },
    },
    on(type: string, fn: () => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
      return () => listeners.get(type)?.delete(fn);
    },
  } as unknown as PixiFormHandle;

  let restoredCount = 0;
  const autosave = await enableDraftAutosave(mockHandle, {
    storageKey: key,
    storage,
    debounceMs: 50,
    onRestore: () => restoredCount++,
  });

  assert.equal(restoredCount, 1);
  assert.deepEqual(applied, { name: 'Ada', plan: 'team' });

  // Trigger change and wait for debounce
  for (const fn of listeners.get('change') ?? []) fn();
  await new Promise((r) => setTimeout(r, 90));
  assert.deepEqual(serializeArgs, { secrets: 'omit' });
  const afterSave = await loadEncryptedDraft(key, { storage });
  assert.deepEqual(afterSave?.data, { name: 'Ada Lovelace' }, 'humanCheck and secrets must not be saved');

  // Trigger success -> auto-wipes draft
  for (const fn of listeners.get('success') ?? []) fn();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(storage.getItem(key), null);

  autosave.stop();
  await clearEncryptedDraft(key, { storage });
});

test('sealDraftSnapshot seals non-secret values using PFE1 for server storage', async () => {
  const pem = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  const key = loadKey(pem);
  const ek = { alg: 'PFE1' as const, kid: key.kid, spki: key.spki, challenge: 'draft-challenge-123456' };
  const handle = {
    form: { serialize: async () => ({ email: 'ada@example.com', company: 'Analytical Engines' }) },
  } as unknown as PixiFormHandle;

  const sealed = await sealDraftSnapshot(handle, ek, 'draft');
  const opened = JSON.parse(openEnvelope(sealed, new Map([[key.kid, key]]), `${ek.challenge}|draft`).toString('utf8'));
  assert.deepEqual(opened, { email: 'ada@example.com', company: 'Analytical Engines' });
});
