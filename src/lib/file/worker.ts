/**
 * Inline Web Worker for PFF1 file encryption.
 *
 * Offloads reading the File into memory, AES-256-GCM encryption, and SHA-256 hashing
 * off the main UI thread so large attachments don't stall canvas typing or animations.
 * Uses a Blob URL so it works from any origin (including CDN standalone `<script>` tags)
 * with no extra network request, and returns `null` when Workers are unavailable or
 * blocked by CSP so `sealFile` falls back to the main thread transparently.
 */

export interface WorkerSealedBlob {
  blob: Uint8Array<ArrayBuffer>;
  manifest: Uint8Array<ArrayBuffer>;
}

interface PendingJob {
  resolve: (value: WorkerSealedBlob | null) => void;
  reject: (reason: unknown) => void;
}

const IDLE_TIMEOUT_MS = 5000;

// Self-contained worker script: reads the File/Blob, encrypts with fresh AES-256-GCM
// key + 12-byte IV, computes SHA-256(blob), wipes plaintext buffers, and transfers
// `blob` and `manifest` back with zero copy.
const WORKER_SOURCE = `'use strict';
self.onmessage = async function (e) {
  var id = e.data.id, file = e.data.file;
  try {
    var subtle = self.crypto && self.crypto.subtle;
    if (!subtle) throw new Error('Web Crypto unavailable: serve the page over HTTPS or localhost.');
    var bytes = new Uint8Array(await file.arrayBuffer());
    var fileKey = self.crypto.getRandomValues(new Uint8Array(32));
    var iv = self.crypto.getRandomValues(new Uint8Array(12));
    try {
      var aad = new TextEncoder().encode('pff1');
      var aes = await subtle.importKey('raw', fileKey, 'AES-GCM', false, ['encrypt']);
      var ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: aad, tagLength: 128 }, aes, bytes));
      var blob = new Uint8Array(16 + ct.length);
      blob.set([0x50, 0x46, 0x46, 0x31]);
      blob.set(iv, 4);
      blob.set(ct, 16);
      var hash = new Uint8Array(await subtle.digest('SHA-256', blob));
      var b64u = function (u) {
        var bin = '';
        for (var i = 0; i < u.length; i++) bin += String.fromCharCode(u[i]);
        return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
      };
      var manifest = new TextEncoder().encode(JSON.stringify({
        v: 1,
        k: b64u(fileKey),
        name: typeof file.name === 'string' ? file.name : 'file',
        type: file.type || 'application/octet-stream',
        size: file.size,
        sha256: b64u(hash),
      }));
      self.postMessage({ id: id, blob: blob, manifest: manifest }, [blob.buffer, manifest.buffer]);
    } finally {
      bytes.fill(0);
      fileKey.fill(0);
    }
  } catch (err) {
    self.postMessage({ id: id, error: err instanceof Error ? err.message : String(err) });
  }
};`;

let activeWorker: Worker | null = null;
let activeUrl: string | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let nextId = 1;
const pending = new Map<number, PendingJob>();

function clearIdleTimer(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleCleanup(): void {
  clearIdleTimer();
  if (pending.size === 0 && activeWorker) {
    idleTimer = setTimeout(terminateFileWorker, IDLE_TIMEOUT_MS);
  }
}

/** Terminates any idle file-encryption worker and revokes its Blob URL. */
export function terminateFileWorker(): void {
  clearIdleTimer();
  if (activeWorker) {
    activeWorker.terminate();
    activeWorker = null;
  }
  if (activeUrl) {
    URL.revokeObjectURL(activeUrl);
    activeUrl = null;
  }
}

function ensureWorker(): Worker | null {
  if (activeWorker) return activeWorker;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') {
    return null;
  }
  try {
    activeUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    const worker = new Worker(activeUrl);
    worker.onmessage = (event: MessageEvent<{ id: number; blob?: Uint8Array<ArrayBuffer>; manifest?: Uint8Array<ArrayBuffer>; error?: string }>) => {
      const { id, blob, manifest, error } = event.data ?? {};
      const job = pending.get(id);
      if (!job) return;
      pending.delete(id);
      scheduleIdleCleanup();
      if (error !== undefined) {
        job.reject(new Error(error));
      } else if (blob && manifest) {
        job.resolve({ blob, manifest });
      } else {
        job.resolve(null);
      }
    };
    worker.onerror = () => {
      // Worker failed to load or execute (e.g., strict CSP): fall back to main thread for all pending jobs.
      const jobs = [...pending.values()];
      pending.clear();
      terminateFileWorker();
      for (const job of jobs) job.resolve(null);
    };
    activeWorker = worker;
    return worker;
  } catch {
    terminateFileWorker();
    return null;
  }
}

/**
 * Encrypts `file` into a PFF1 blob + manifest inside a Web Worker.
 * Returns `null` if Workers are unsupported/blocked so the caller can fall back to the main thread.
 */
export function sealBlobInWorker(file: Blob & { name?: string }): Promise<WorkerSealedBlob | null> {
  const worker = ensureWorker();
  if (!worker) return Promise.resolve(null);

  clearIdleTimer();
  const id = nextId++;
  return new Promise<WorkerSealedBlob | null>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    try {
      worker.postMessage({ id, file });
    } catch {
      // e.g., non-cloneable mock Blob in a test harness: fall back to main thread.
      pending.delete(id);
      scheduleIdleCleanup();
      resolve(null);
    }
  });
}
