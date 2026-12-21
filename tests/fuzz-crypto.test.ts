/**
 * Deterministic property & fuzz tests for PixiFormUI's hand-rolled parsers and
 * binary/envelope boundaries: PFE1 (envelope.ts / pfe.ts), PFF1 (file/crypto.ts),
 * and WebAuthn CBOR / COSE / authData (server/webauthn.ts).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { sealBytes, type EncryptionKey } from '../src/lib/security/envelope.ts';
import { sealFile } from '../src/lib/file/crypto.ts';
import { loadKey, openEnvelope, openFile, PfeError } from '../server/pfe.ts';
import { coseToKey, decodeCbor, parseAuthData } from '../server/webauthn.ts';

/** Seeded PRNG (mulberry32) so fuzz tests are repeatable in CI. */
function makeRng(seed = 0x51a7c0de) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max: number) => Math.floor(next() * max);
  const bytes = (len: number) => {
    const out = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) out[i] = int(256);
    return out;
  };
  return { next, int, bytes };
}

const pem = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
const key = loadKey(pem);
const keys = new Map([[key.kid, key]]);
const ek: EncryptionKey = { alg: 'PFE1', kid: key.kid, spki: key.spki, challenge: 'fuzz-challenge-0123456789' };

test('PFE1 property/fuzz: arbitrary non-empty payloads round-trip; empty, bit-flipped, truncated, or context-swapped fail with PfeError', async () => {
  const rng = makeRng(0x11111111);

  // Per docs/ENCRYPTION.md, decryptors require len(ct) >= 17 (at least 1 plaintext byte + 16B GCM tag).
  const emptyEnv = await sealBytes(new Uint8Array(0), ek, 'empty_field');
  assert.throws(() => openEnvelope(emptyEnv, keys, `${ek.challenge}|empty_field`), PfeError);

  const samples = [
    Buffer.from('a'),
    Buffer.from([0]),
    Buffer.from('pass\x00word\n\t🔒🚀é'),
    ...Array.from({ length: 24 }, () => rng.bytes(rng.int(512) + 1)),
  ];

  for (let i = 0; i < samples.length; i++) {
    const pt = samples[i];
    const field = `field_${i}`;
    const ctx = `${ek.challenge}|${field}`;
    const env = await sealBytes(new Uint8Array(pt), ek, field);
    const opened = openEnvelope(env, keys, ctx);
    assert.ok(opened.equals(pt), `round-trip mismatch at sample ${i}`);

    // Wrong field or challenge must reject
    assert.throws(() => openEnvelope(env, keys, `${ek.challenge}|other_${i}`), PfeError);
    assert.throws(() => openEnvelope(env, keys, `other-challenge|${field}`), PfeError);

    // Mutate one character inside the ciphertext/epk/iv/kid segments (avoid trailing unaligned base64url bits)
    const parts = env.split('.');
    assert.equal(parts.length, 5);
    for (const segIdx of [1, 2, 3, 4]) {
      const seg = [...parts[segIdx]];
      const pos = Math.min(seg.length - 2, Math.max(0, rng.int(Math.max(1, seg.length - 1))));
      seg[pos] = seg[pos] === 'A' ? 'B' : 'A';
      const mutated = [...parts];
      mutated[segIdx] = seg.join('');
      assert.throws(() => openEnvelope(mutated.join('.'), keys, ctx), PfeError);
    }
  }

  // Adversarial malformed inputs (invalid curve point, bad prefix, oversized segment, non-strings)
  const badEpk = Buffer.alloc(65, 0);
  badEpk[0] = 0x04;
  const zeroIv = Buffer.alloc(12, 0).toString('base64url');
  const zeroCt = Buffer.alloc(20, 0).toString('base64url');
  const malformed: unknown[] = [
    null,
    undefined,
    42,
    {},
    [],
    '',
    'pfe1',
    `pfe2.${key.kid}.${badEpk.toString('base64url')}.${zeroIv}.${zeroCt}`,
    `pfe1.${key.kid}.${badEpk.toString('base64url')}.${zeroIv}.${zeroCt}`, // point (0,0) not on P-256
    `pfe1.${key.kid}.${Buffer.alloc(65, 2).toString('base64url')}.${zeroIv}.${zeroCt}`, // not 0x04 uncompressed
    `pfe1.${key.kid}.${badEpk.toString('base64url')}.${zeroIv}.${'A'.repeat(2000)}`, // past max length
  ];
  for (const m of malformed) assert.throws(() => openEnvelope(m, keys, `${ek.challenge}|f`), PfeError);
});

test('PFF1 property/fuzz: random blobs round-trip; any blob mutation, truncation, or slot swap fails with PfeError', async () => {
  const rng = makeRng(0x22222222);
  for (let i = 0; i < 20; i++) {
    const raw = rng.bytes(i === 0 ? 0 : rng.int(4096) + 1);
    const name = i % 2 === 0 ? `file-${i}.bin` : `résumé 📄 #${i}.pdf`;
    const sealed = await sealFile(new File([raw], name, { type: 'application/octet-stream' }), ek, 'docs', i);
    const { manifest, data } = openFile(sealed.key, Buffer.from(sealed.blob), keys, `${ek.challenge}|docs[${i}]`);
    assert.equal(manifest.name, name);
    assert.equal(manifest.size, raw.length);
    assert.ok(data.equals(raw));

    // Wrong slot index must fail
    assert.throws(() => openFile(sealed.key, Buffer.from(sealed.blob), keys, `${ek.challenge}|docs[${i + 1}]`), PfeError);

    // Flipping random bytes inside blob must fail
    const flipped = Buffer.from(sealed.blob);
    flipped[rng.int(flipped.length)] ^= 1 << rng.int(8);
    assert.throws(() => openFile(sealed.key, flipped, keys, `${ek.challenge}|docs[${i}]`), PfeError);

    // Truncating blob must fail
    const trunc = Buffer.from(sealed.blob.subarray(0, rng.int(sealed.blob.length)));
    assert.throws(() => openFile(sealed.key, trunc, keys, `${ek.challenge}|docs[${i}]`), PfeError);
  }
});

test('WebAuthn CBOR / authData / COSE fuzz: adversarial and truncated inputs reject cleanly without crashes', () => {
  const rng = makeRng(0x33333333);

  // Explicit pathological CBOR vectors: deep nesting, huge declared lengths, unsupported tags/floats
  const pathological = [
    Buffer.alloc(0),
    Buffer.from([0x1a, 0xff, 0xff, 0xff, 0xff]), // 4B length past EOF
    Buffer.from([0x1b, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]), // 8B uint64 overflow
    Buffer.from([0x5a, 0x00, 0x10, 0x00, 0x00, 0x01]), // bytes len > 1MB
    Buffer.from([0x9b, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0f, 0x42, 0x40]), // array claiming 1M items
    Buffer.from(Array(20).fill(0x81)), // depth > 16 nested arrays
    Buffer.from([0xc0, 0x00]), // major type 6 (tag) unsupported
    Buffer.from([0xf9, 0x00, 0x00]), // float16 unsupported
  ];
  for (const buf of pathological) {
    assert.throws(() => decodeCbor(buf), Error);
  }

  // Fuzz 1,000 random & mutated buffers: must only decode cleanly or throw standard Error (never RangeError/hang)
  for (let i = 0; i < 1000; i++) {
    const buf = rng.bytes(rng.int(128));
    try {
      const res = decodeCbor(buf);
      assert.ok(res.end >= 1 && res.end <= buf.length);
    } catch (err) {
      assert.ok(err instanceof Error);
      assert.ok(!(err instanceof RangeError), `unexpected RangeError in decodeCbor: ${err.message}`);
    }
  }

  // Fuzz parseAuthData with attested-credential flag set (0x40) on short/truncated buffers
  for (let len = 0; len <= 70; len++) {
    const buf = rng.bytes(len);
    buf[32] = 0x41; // UP + AT
    if (len >= 55) buf.writeUInt16BE(500, 53); // credential length exceeding buffer
    try {
      parseAuthData(buf);
    } catch (err) {
      assert.ok(err instanceof Error);
      assert.ok(!(err instanceof RangeError), `unexpected RangeError in parseAuthData at len ${len}: ${err.message}`);
    }
  }

  // Invalid COSE key shapes must reject cleanly
  const badCose = [
    new Map(),
    new Map<number, unknown>([[1, 2], [3, -7], [-1, 2]]), // wrong curve
    new Map<number, unknown>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.alloc(31)], [-3, Buffer.alloc(32)]]), // bad EC x length
    new Map<number, unknown>([[1, 3], [3, -257], [-1, Buffer.alloc(64)], [-2, Buffer.alloc(3)]]), // RSA modulus too small
  ];
  for (const m of badCose) assert.throws(() => coseToKey(m), Error);
});
