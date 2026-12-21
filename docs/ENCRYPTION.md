# PFE1: encrypted secret fields

PixiForm encrypts password fields **in the browser** with the server's public key before they are sent.
This is defence in depth **on top of HTTPS**. TLS protects the connection; PFE1 keeps passwords unreadable to
everything between the browser and the code that hashes them: TLS-terminating proxies, CDNs, load balancers,
API gateways, request/body logging, APM and crash reporters.

## Why this design

| Choice | Reason |
| --- | --- |
| ECDH P-256 + HKDF-SHA256 + AES-256-GCM | The ECIES / HPKE-base construction. Every major language ships all three in its standard crypto library: Web Crypto, Node, Python `cryptography`, Go, .NET, Java JCA, PHP OpenSSL, Ruby OpenSSL. |
| Fresh ephemeral key per secret | Forward secrecy per envelope. Identical passwords produce unrelated envelopes. |
| Challenge + field name in the AAD | A captured envelope can't be replayed (the challenge is single-use) or moved to another field. |
| Encrypt from `SecureBuffer` | The browser never creates a JS string of the password: code points → UTF-8 bytes → encrypt → zero the bytes. |

**Even stronger option:** a PAKE such as **OPAQUE** (RFC 9807) means the server never learns the password at all,
not even at registration. It needs a dedicated library on both ends and a different login protocol, so PFE1 is the
portable, dependency-free default here.

## Envelope format

```
envelope = "pfe1." kid "." B64U(epk) "." B64U(iv) "." B64U(ciphertext || tag)

kid      = first 16 chars of B64U(SHA-256(server public key, SPKI DER))
epk      = ephemeral P-256 public key, uncompressed point (65 bytes, starts with 0x04)
iv       = 12 random bytes
tag      = 16-byte GCM tag (appended to the ciphertext)
B64U     = base64url without padding
```

## Algorithm

```
shared = ECDH(serverPrivateKey, epk)                       32-byte X coordinate
key    = HKDF-SHA256(IKM = shared, salt = epk (65 bytes), info = "pixiform/pfe1/aes-256-gcm", L = 32)
header = "pfe1." kid "." B64U(epk) "." B64U(iv)
aad    = UTF-8( header "|" challenge "|" fieldName )
plain  = AES-256-GCM-Decrypt(key, iv, ciphertext, tag, aad)
```

Decryptors **must**:

1. Match `^pfe1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{87})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{22,})$`
   and cap the last group at 1400 chars.
2. Reject unknown `kid`s, check `len(epk) == 65`, `epk[0] == 0x04`, `len(iv) == 12`, `len(ct) >= 17`.
3. Validate that `epk` is on the curve. Every listed library does this when importing the point.
4. Use the challenge **they** issued, never one sent by the client. Consume it on every attempt.
5. Return one generic error for all failures, and zero the shared secret, AES key and plaintext after use.

## Protocol

```
GET  /api/session   -> { csrfToken, encryption: { alg: "PFE1", kid, spki, challenge } }
POST /api/register  <- { ..., password: "pfe1....", confirmPassword: "pfe1...." }   (X-CSRF-Token header)
                    -> { ok, message, fieldErrors?, challenge: <next single-use challenge> }
```

The server refuses non-envelope values for any field whose rule type is `secret`.

## Keys and rotation

- Private key: EC P-256, PKCS#8 PEM. Dev mode generates `.keys/pfe-current.pem` (mode 600, git-ignored).
- Production: create the key yourself and point `PFE_KEY_FILE` at it. Keep it in a secrets manager or KMS.
  ```bash
  openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out pfe-current.pem
  ```
- Rotation: deploy the new key as `PFE_KEY_FILE` and list old keys in `PFE_RETIRED_KEY_FILES` (comma-separated)
  until in-flight sessions expire (30 min). Envelopes name their `kid`, so both keys work during the overlap.
- `PFE_REQUIRE_KEY=1` makes the server refuse to start without a key file (no auto-generation).

## After decryption: hashing

The Node server mixes in a **pepper** (`HMAC-SHA256(PASSWORD_PEPPER, password)`) and then hashes with
**scrypt N=2^17, r=8, p=1** (OWASP minimum), a 16-byte random salt, stored as
`scrypt$v1$N$r$p$salt$hash`. `verifyPassword()` compares in constant time. Keep the pepper outside the database:
a stolen database alone then can't be brute-forced. Argon2id (where available) is an equally good choice.

## Decryptors in other languages

| Language | File | Dependency | Verified by `npm run test:pfe` |
| --- | --- | --- | --- |
| Node.js 22 | `server/pfe.ts` | built-in `node:crypto` | ✅ |
| Python 3.9+ | `server/decrypt/python/pfe.py` | `cryptography` | ✅ |
| Go 1.26.11+ | `server/decrypt/go/pfe.go` | standard library | ✅ |
| C# / .NET 8+ | `server/decrypt/csharp/Pfe.cs` | standard library | ✅ |
| Ruby 3+ | `server/decrypt/ruby/pfe.rb` | `openssl` gem | ✅ |
| PHP 8.1+ | `server/decrypt/php/pfe.php` | `ext-openssl` | Shared conformance vectors (see below) |
| Java 17+ | `server/decrypt/java/Pfe.java` | JCA (standard library only) | Shared conformance vectors (see below) |

`npm run test:pfe` generates a fresh key and envelopes **with the browser code** (3 valid, including multi-byte UTF-8,
and 5 that must be rejected: wrong field, replayed challenge, tampered ciphertext, unknown key, malformed). It then
runs every decryptor whose toolchain is installed and reports PASS/FAIL. The PHP and Java decryptors implement the
same specification and are checked against the same shared vectors wherever their toolchains are available;
the per-language notes below include the exact commands to run that check.

### PHP (`server/decrypt/php/pfe.php`)

Requires **PHP 8.1+** with **ext-openssl** (bundled with PHP). No Composer dependency. The file defines two
functions and a `PfeException`:

```php
require __DIR__ . '/pfe.php';

// At boot: one entry per key — the current key plus any retired keys still in
// rotation — each registered under its own kid, so both work during key overlap.
$keys = [];
foreach (array_filter([getenv('PFE_KEY_FILE'), ...explode(',', getenv('PFE_RETIRED_KEY_FILES') ?: '')]) as $path) {
    [$key, $kid] = pfe_load_key(file_get_contents($path));
    $keys[$kid] = $key;
}

// Per request. $challenge is the single-use challenge YOU issued for this session
// (never one sent by the client); consume it on every attempt, success or failure.
try {
    $password = pfe_open_envelope($_POST['password'] ?? '', $keys, "$challenge|password");
} catch (PfeException) {
    // One generic error for every failure — do not distinguish them.
}
try {
    $hash = password_hash($password, PASSWORD_ARGON2ID);
} finally {
    sodium_memzero($password); // ext-sodium; otherwise overwrite: $password = str_repeat("\0", strlen($password));
}
```

Good to know:

- `pfe_load_key()` rejects non-P-256 keys (`prime256v1` only) and derives the `kid` from the public key exactly
  as the browser does — an "unknown key id" error almost always means the PEM on disk isn't the key whose public
  half you hand out from `/api/session`.
- `pfe_open_envelope()` imports the ephemeral point through OpenSSL (which validates it's on the curve), uses
  `openssl_pkey_derive()` for the ECDH X coordinate, `hash_hkdf()` for the key, and `openssl_decrypt()` with
  `aes-256-gcm` — the 16-byte GCM tag is the *last* 16 bytes of the decoded ciphertext and is passed separately.
- The context string must be exactly `"{challenge}|{fieldName}"` — the field name as it appears in your form
  config. A mismatch (or a challenge from a previous request) gives a generic decryption failure, by design.
- Files (PFF1): open the manifest envelope with context `"{challenge}|{field}[{index}]"` as above, then verify
  `hash_equals($manifestHash, hash('sha256', $blob, true))`, take `$ct = substr($blob, 16)`, and decrypt with
  `openssl_decrypt(substr($ct, 0, -16), 'aes-256-gcm', $fileKey, OPENSSL_RAW_DATA, substr($blob, 4, 12), substr($ct, -16), 'pff1')`.
- Verify your copy: `npm run test:pfe` (auto-detects `php` on PATH), or directly against a vectors file,
  `php server/decrypt/php/pfe.php vectors.json`, which prints `PASS` or the failing vector names.

### Java (`server/decrypt/java/Pfe.java`)

Requires a **JDK 17+**. Everything is JCA standard library — no Maven/Gradle dependency — and the decryptor is a
single file you can copy into your project (or run in place). Note that JCA has no HKDF, so `Pfe` implements
HKDF-SHA256 by hand on `HmacSHA256`; ECDH uses `KeyAgreement` (your provider validates the ephemeral point),
AES-GCM uses `Cipher` with `GCMParameterSpec(128, iv)` and `updateAAD(...)` before `doFinal(...)`.

```java
// At startup: one entry per key — current plus retired — each under its own kid.
Map<String, PrivateKey> keys = new HashMap<>();
for (Path p : keyFiles) {
    Pfe.LoadedKey k = Pfe.loadKey(Files.readString(p));
    keys.put(k.kid(), k.key());
}

// Per request. `challenge` is the single-use challenge YOU issued; consume it on every attempt.
byte[] pt;
try {
    pt = Pfe.open(envelope, keys, challenge + "|" + fieldName);
} catch (Pfe.PfeException e) {
    // One generic error for every failure — do not distinguish them.
}
try {
    hash(pt); // e.g. BCrypt/Argon2 from Spring Security, or PBKDF2WithHmacSHA256 from the JDK
} finally {
    Arrays.fill(pt, (byte) 0);
}
```

Good to know:

- `Pfe.loadKey()` takes a PKCS#8 P-256 PEM (the same file Node uses) and returns the key together with its
  `kid`, computed from the derived public point — keep the map keyed by that `kid`, not by file name.
- `Pfe.open(...)` returns `byte[]`, never a `String`, so you can zero it after hashing (it already zeroes the
  shared secret and AES key internally). Convert to `char[]` only if your password hasher requires it, and zero
  that copy too.
- Retired keys during rotation are just more entries in the map; drop each one once in-flight sessions
  (30 minutes) have expired.
- Files (PFF1): open the manifest envelope with context `challenge + "|" + field + "[" + index + "]"`, verify
  the blob's SHA-256 with `MessageDigest.isEqual(...)` (constant-time), then AES-256-GCM-decrypt with the file
  key, IV `blob[4..16]`, AAD `"pff1"`, and ciphertext `blob[16..]`.
- Verify your copy: `npm run test:pfe` (auto-detects `java` on PATH), or directly with the single-file source
  launcher, `java server/decrypt/java/Pfe.java vectors.json` — no build step needed. It prints `PASS` or the
  failing vector names.

## Files (PFF1)

File fields (`pixiformui/file`) encrypt each file in the browser before it is uploaded. Every file gets its own key,
and that key travels inside an ordinary PFE1 envelope, so any PFE1 decryptor can open it.

```
fileKey  = 32 random bytes          iv = 12 random bytes            (fresh for every file)
blob     = "PFF1" ‖ iv ‖ AES-256-GCM(fileKey, iv, file bytes, aad = "pff1")      ← uploaded (POST, octet-stream)
manifest = {"v":1,"k":b64u(fileKey),"name":…,"type":…,"size":…,"sha256":b64u(SHA-256(blob))}
key      = PFE1 envelope of the manifest, context = challenge "|" field "[" index "]"   ← submitted
```

**Upload, then submit.** The form POSTs each `blob` to its upload URL (`config.upload`, with the CSRF header and the
same origin rules as submits). The server stores the bytes and answers `{ "id": "…" }`, an opaque id of 8-128
characters `[A-Za-z0-9_-]`. The submitted JSON then carries, for the field, `[{ "id": "…", "key": "pfe1.…" }, …]`.

**Opening a file.** Open `key` like any envelope, with the context `"{challenge}|{field}[{index}]"`. Parse the
manifest, check that SHA-256 of the stored blob equals `sha256` (constant-time), then decrypt
`blob[16:]` with `fileKey`, IV `blob[4:16]` and AAD `"pff1"`. The manifest's `name`, `type` and `size` describe the
original file; treat them as untrusted input (sanitize the name before using it in a path or a header).

| What it protects | How |
| --- | --- |
| File content and name in transit, in storage and in logs | Encrypted in the browser; the upload is opaque bytes with a size |
| Swapping one upload for another | The manifest pins the blob's SHA-256 |
| Moving a file to another field or slot, or replaying it | The envelope is bound to the challenge, field and index |
| Tampering | AES-GCM authentication on both the envelope and the blob |

Decryptors with file support: Node (`openFile` in `server/pfe.ts`) and Python (`open_file` in
`server/decrypt/python/pfe.py`), both checked by `npm run test:pfe`. For other languages, combine their PFE1
decryptor with the four steps above (SHA-256, then AES-256-GCM).

**Size.** The whole file is encrypted in memory, so set a sensible `maxSize` (default 10 MB, and enforce the same
limit on the server's upload endpoint).

## Threat model: what PFE1 does and doesn't do

- ✅ Passwords stay unreadable in proxy/CDN/gateway logs, request-body logging, and TLS-inspection boxes.
- ✅ Captured requests can't be replayed, and envelopes can't be swapped between fields.
- ✅ No plaintext password string is ever created in the browser.
- ❌ It does **not** replace HTTPS. Without TLS an attacker could swap the public key in `/api/session`.
- ❌ It doesn't protect against malicious JavaScript running in your own page (XSS). That's why the CSP stays strict.
- ❌ The server still sees the plaintext briefly in order to hash it. Only a PAKE (OPAQUE) avoids that.
