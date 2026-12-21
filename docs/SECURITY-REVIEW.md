# Security review packet — PFE1/PFF1

Everything an external reviewer needs to scope and start an independent review of
PixiFormUI's encryption. Questions: ravindra.suthar@me.com.

## What is being reviewed

PFE1 encrypts password/secret fields in the browser with the server's P-256 public
key before submission (on top of HTTPS). PFF1 encrypts uploaded files the same way.
The specification is [ENCRYPTION.md](ENCRYPTION.md) (`/docs/encryption/`), including
the threat model: PFE1 protects secrets from TLS-terminating intermediaries and log
pipelines; it does not replace TLS and does not defend against same-origin script.

## Code in scope

| Area | Files |
| --- | --- |
| Browser sealing | `src/lib/security/envelope.ts`, `src/lib/security/SecureBuffer.ts`, `src/lib/security/Secret.ts` |
| Reference decryptor (Node) | `server/pfe.ts` (147 lines) |
| Ports | `server/decrypt/python/pfe.py`, `server/decrypt/go/pfe.go`, `server/decrypt/csharp/Pfe.cs`, `server/decrypt/ruby/pfe.rb`, `server/decrypt/php/pfe.php`, `server/decrypt/java/Pfe.java` |
| File encryption | `src/lib/file/crypto.ts`, `openFile` in `server/pfe.ts` |
| Adjacent (context) | `server/webauthn.ts` (passkey verifier, CBOR), `src/lib/security/proof.ts` (proof-of-work), `shared/pow.ts` |

Total crypto core is roughly 1,200 lines plus one file per language port.

## Design decisions to scrutinize

- Envelope: `pfe1.<kid>.<epk>.<iv>.<ct||tag>`, base64url, no padding.
- `kid` = first 16 chars of base64url(SHA-256(SPKI DER of server public key)).
- Key derivation: HKDF-SHA256, IKM = ECDH X coordinate, **salt = the 65-byte ephemeral
  public key**, info = `pixiform/pfe1/aes-256-gcm`, 32-byte key.
- AAD = `header | challenge | fieldName` — an envelope is bound to one single-use,
  server-issued challenge and one field. File manifests use `challenge|field[index]`.
- Decryptors must return one generic error, validate lengths/point-on-curve, and zero
  key material and plaintext after use (see ENCRYPTION.md, "Decryptors must").
- After decryption the reference server hashes with a pepper (HMAC) + scrypt
  (N=2^17, r=8, p=1); other languages are expected to use Argon2id/bcrypt equivalents.

## How to verify a build

```bash
npm test                  # unit + property/fuzz tests (PFE1, PFF1, CBOR) — no setup
npm run test:pfe          # cross-language conformance: generates envelopes with the BROWSER
                          # code (3 valid incl. multi-byte UTF-8, 5 must-reject) and runs every
                          # decryptor whose toolchain is on PATH (node, python, go, dotnet,
                          # ruby, php, java); prints PASS/FAIL per language
node --experimental-strip-types --no-warnings=ExperimentalWarning --test tests/fuzz-crypto.test.ts
```

`npm run test:pfe` is the conformance oracle: a port passes only if it opens the valid
vectors byte-for-byte and rejects wrong-field, replayed-challenge, tampered, unknown-key,
and malformed envelopes.

## Known limitations (declared, not findings)

- The PHP and Java ports run wherever their toolchains are available (shared vectors,
  per ENCRYPTION.md); broader CI coverage is welcomed but not a substitute for review.
- The browser cannot create a truly zeroed string type in JavaScript; `SecureBuffer`
  keeps secrets as bytes and zeroes them, but a determined same-origin attacker with
  script execution is out of scope (strict CSP is the mitigation).
- The server sees plaintext briefly to hash it. Only a PAKE (e.g. OPAQUE) avoids this;
  PFE1 is deliberately the portable, dependency-free design.

## Deliverable requested

A written report covering: cryptographic soundness of the envelope construction,
implementation review of the Node decryptor and at least the browser sealing path,
equivalence spot-checks of the language ports against the conformance vectors, and any
findings rated by severity. Publication of a summary alongside the VPAT is preferred.
