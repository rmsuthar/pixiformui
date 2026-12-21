/**
 * pixiformui/drafts: encrypted save-and-resume drafts (AES-256-GCM + optional PFE1).
 *
 * Non-secret form values are encrypted in the browser (`PFDR1`: AES-256-GCM with AAD bound
 * to the storage key and origin) before touching `sessionStorage` / `localStorage`. Password
 * and OTP fields are never persisted. By default, a non-extractable AES-256-GCM CryptoKey
 * is stored in IndexedDB (`pixiform-draft-keys`) so stored ciphertext cannot be decrypted
 * just by reading Web Storage. On successful submission, the draft is wiped automatically.
 */
import type { PixiFormHandle } from './mount.ts';
import { b64uDecode, b64uEncode, sealBytes, type EncryptionKey } from './security/envelope.ts';

const PREFIX = 'pfdr1.';
const IDB_NAME = 'pixiform-draft-keys';
const IDB_STORE = 'keys';
const enc = new TextEncoder();
const dec = new TextDecoder();

export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoredDraft {
  savedAt: number;
  expiresAt: number;
  data: Record<string, unknown>;
}

export interface DraftOptions {
  /** Web Storage or custom adapter. Default: `sessionStorage` when available. */
  storage?: DraftStorage;
  /** Optional explicit AES-GCM key or passphrase/secret string (HKDF-SHA256 derived). */
  key?: CryptoKey | string;
  /** How long a draft stays valid, in ms. Default 24 hours. */
  ttlMs?: number;
}

export interface DraftAutosaveOptions extends DraftOptions {
  /** Local storage key identifying this draft. */
  storageKey: string;
  /** Debounce interval after edits before writing. Default 400 ms. */
  debounceMs?: number;
  /** Called right after an existing draft is decrypted and applied. */
  onRestore?: (draft: StoredDraft) => void;
  /** Called on save/restore errors (never fails silently if provided). */
  onError?: (err: Error) => void;
}

export interface DraftAutosaveHandle {
  /** Force an immediate encrypted save. */
  save(): Promise<void>;
  /** Wipe stored draft data and cancel pending saves. */
  clear(): Promise<void>;
  /** Stop autosave listeners without deleting the saved draft. */
  stop(): void;
}

function defaultStorage(): DraftStorage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

function aadFor(storageKey: string): Uint8Array<ArrayBuffer> {
  const origin = typeof location !== 'undefined' && location.origin ? location.origin : 'local';
  return enc.encode(`pfdr1|${origin}|${storageKey}`);
}

const memoryKeys = new Map<string, CryptoKey>();

function openKeyDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function resolveDraftKey(storageKey: string, explicit?: CryptoKey | string): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto unavailable');
  if (explicit && typeof explicit !== 'string') return explicit;
  if (typeof explicit === 'string') {
    const base = await subtle.importKey('raw', enc.encode(explicit), 'HKDF', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('pixiform/pfdr1'), info: enc.encode(storageKey) },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  }
  const cached = memoryKeys.get(storageKey);
  if (cached) return cached;

  const db = await openKeyDb();
  if (db) {
    const existing = await new Promise<CryptoKey | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const getReq = tx.objectStore(IDB_STORE).get(storageKey);
        getReq.onsuccess = () => resolve((getReq.result as CryptoKey) ?? null);
        getReq.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (existing) {
      db.close();
      memoryKeys.set(storageKey, existing);
      return existing;
    }
  }

  const generated = (await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])) as CryptoKey;
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(generated, storageKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    db.close();
  }
  memoryKeys.set(storageKey, generated);
  return generated;
}

/** Keeps only non-secret, JSON-serializable primitive field values for drafts. */
function sanitizeDraftValues(values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = Object.create(null);
  for (const [k, v] of Object.entries(values)) {
    if (v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) {
      out[k] = v;
    }
  }
  return out;
}

/** Encrypts and persists non-secret form values (`PFDR1`: AES-256-GCM + AAD). */
export async function saveEncryptedDraft(
  storageKey: string,
  values: Record<string, unknown>,
  opts: DraftOptions = {},
): Promise<void> {
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto unavailable');

  const now = Date.now();
  const ttlMs = Math.max(1000, opts.ttlMs ?? 24 * 60 * 60_000);
  const payloadBytes = enc.encode(JSON.stringify({ v: 1, savedAt: now, expiresAt: now + ttlMs, data: sanitizeDraftValues(values) }));
  const key = await resolveDraftKey(storageKey, opts.key);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aadFor(storageKey), tagLength: 128 }, key, payloadBytes));
  payloadBytes.fill(0);
  storage.setItem(storageKey, `${PREFIX}${b64uEncode(iv)}.${b64uEncode(ct)}`);
}

/** Loads and decrypts a draft; returns `null` (and wipes storage) if missing, expired, or tampered. */
export async function loadEncryptedDraft(storageKey: string, opts: DraftOptions = {}): Promise<StoredDraft | null> {
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return null;
  const raw = storage.getItem(storageKey);
  if (!raw || !raw.startsWith(PREFIX)) return null;

  const rest = raw.slice(PREFIX.length).split('.');
  if (rest.length !== 2) {
    storage.removeItem(storageKey);
    return null;
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;

  try {
    const key = await resolveDraftKey(storageKey, opts.key);
    const iv = b64uDecode(rest[0]);
    const ct = b64uDecode(rest[1]);
    if (iv.length !== 12 || ct.length < 17) throw new Error('malformed');
    const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aadFor(storageKey), tagLength: 128 }, key, ct));
    let parsed: { v?: number; savedAt?: number; expiresAt?: number; data?: unknown };
    try {
      parsed = JSON.parse(dec.decode(plain));
    } finally {
      plain.fill(0);
    }
    if (parsed.v !== 1 || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now() || !parsed.data || typeof parsed.data !== 'object') {
      storage.removeItem(storageKey);
      return null;
    }
    return { savedAt: Number(parsed.savedAt) || Date.now(), expiresAt: parsed.expiresAt, data: parsed.data as Record<string, unknown> };
  } catch {
    storage.removeItem(storageKey);
    return null;
  }
}

/** Deletes a saved encrypted draft from storage and clears its cached key. */
export async function clearEncryptedDraft(storageKey: string, opts: Pick<DraftOptions, 'storage'> = {}): Promise<void> {
  const storage = opts.storage ?? defaultStorage();
  storage?.removeItem(storageKey);
  memoryKeys.delete(storageKey);
  const db = await openKeyDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(storageKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    db.close();
  }
}

/** Seals non-secret form draft values into a PFE1 envelope for server-side draft storage. */
export async function sealDraftSnapshot(handle: PixiFormHandle, encryptionKey: EncryptionKey, field = 'draft'): Promise<string> {
  const serialized = await handle.form.serialize({ secrets: 'omit' });
  const bytes = enc.encode(JSON.stringify(sanitizeDraftValues(serialized)));
  try {
    return await sealBytes(bytes, encryptionKey, field);
  } finally {
    bytes.fill(0);
  }
}

/**
 * Attaches encrypted draft autosave to a mounted `PixiFormHandle`:
 * restores any valid draft immediately, debounces saves on edits, and clears on `success`.
 */
export async function enableDraftAutosave(handle: PixiFormHandle, opts: DraftAutosaveOptions): Promise<DraftAutosaveHandle> {
  const debounceMs = Math.max(50, opts.debounceMs ?? 400);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const save = async () => {
    if (stopped) return;
    try {
      const data = await handle.form.serialize({ secrets: 'omit' });
      // Never persist HumanCheck booleans (a bot check must be solved live).
      for (const [name, c] of Object.entries(handle.controls)) {
        if (c.secure || c.sensitive || c.getValue() === true && (c as { accessibleHint?: unknown }).accessibleHint !== undefined) {
          delete data[name];
        }
      }
      await saveEncryptedDraft(opts.storageKey, data, opts);
    } catch (e) {
      opts.onError?.(e as Error);
    }
  };

  try {
    const restored = await loadEncryptedDraft(opts.storageKey, opts);
    if (restored && !stopped) {
      handle.form.setValues(restored.data);
      opts.onRestore?.(restored);
    }
  } catch (e) {
    opts.onError?.(e as Error);
  }

  const offChange = handle.on('change', () => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void save();
    }, debounceMs);
  });

  const clear = async () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    await clearEncryptedDraft(opts.storageKey, opts);
  };

  const offSuccess = handle.on('success', () => {
    void clear();
  });

  const stop = () => {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    offChange();
    offSuccess();
  };

  return { save, clear, stop };
}
