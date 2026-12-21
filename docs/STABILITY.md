# API Stability, Versioning & Deprecation Policy

This document describes how PixiFormUI versions its public APIs, subpath entrypoints, cryptographic envelope formats, and upgrade guarantees.

---

## 1. Versioning & Current `0.x` Series

PixiFormUI follows **Semantic Versioning (`MAJOR.MINOR.PATCH`)**:

- **During `0.1.x` (pre-`1.0`):**
  - Patch releases (`0.1.x`) ship bug fixes, security patches, and backwards-compatible additive features (new opt-in controls, locale packs, wrapper entrypoints, or config options). Breaking changes to existing signatures are avoided; any unavoidable change is called out explicitly under **Breaking Changes** in `CHANGELOG.md`.
  - Minor bumps (`0.2.0`, etc.) are used if a pre-`1.0` change alters an existing public default or removes a deprecated pre-`1.0` option.
- **Starting at `1.0.0`:**
  - `PATCH`: bug and security fixes only.
  - `MINOR`: backwards-compatible new features and deprecation notices.
  - `MAJOR`: removal of deprecated APIs or intentional breaking behavior changes.

---

## 2. Subpath & API Stability Tiers

| Subpath / Surface | Tier | Stability Guarantee |
| --- | --- | --- |
| `pixiformui` (`mountPixiForm`, `Form`, `FormUI`, `Control`, built-in controls, `Secret`, `SecureBuffer`, `sealSecret`, `secureSubmit`, presets, rules, events, theme) | **Stable candidate** | Core form lifecycle, declarative `PixiFormConfig`, `PixiFormHandle`, and typed events follow additive evolution only. |
| `pixiformui/standalone` (`<pixi-form>`) | **Stable candidate** | Custom element tag `<pixi-form>`, `.config`, `.handle`, and `pixiform-*` DOM events. |
| `pixiformui/ssr` (`pixiformSkeleton`, `PIXIFORM_SKELETON_CSS`) | **Stable candidate** | SSR HTML string contract (specific CSS class internals `.pf-skel-*` are matched to `PIXIFORM_SKELETON_CSS`). |
| `pixiformui/file`, `pixiformui/file/standalone` | **Stable candidate** | `FileInput`, `fileField()`, `sealFile()`, and `{ type: 'file' }` field config. |
| `pixiformui/translate` | **Stable candidate** | `translateConfig()`. Missing keys in custom packs fall back cleanly. |
| `pixiformui/locales` | **Experimental** (until 1.0) | Chrome locale pack keys (`PixiFormLocalePack`), `applyLocale()`. Pack keys and wording may still change while the packs soak. |
| `pixiformui/drafts` | **Experimental** (until 1.0) | Encrypted `localStorage` autosave (`enableDraftAutosave`, `sealDraftSnapshot`, `loadEncryptedDraft`). The `PFDR1` storage format stays readable, but options may still change. |
| `pixiformui/react` | **Stable candidate** | `<PixiForm>` and `usePixiForm()` hook; supports React `>= 18`. |
| `pixiformui/signature` | **Experimental** (until 1.0) | `SignaturePad`, `signatureField()`, `strokesToSvg()`, and `{ type: 'signature' }`. Export shapes stay stable; control options may still change. |
| `pixiformui/exam` | **Additive** | Timed exam UI (`examConfig`, step navigation, timer display). |
| Scene-graph renderer primitives (`Application`, `Container`, `Graphics`, `Text`, etc.) | **Low-level public** | Publicly exported for building custom controls ([Renderer notes](/docs/renderer/)); minor internal canvas layout additions stay backwards-compatible. |
| Internal / unexported files (`src/lib/core/*` private helpers, internal scene nodes) | **Internal** | Only exports exposed via `package.json` `"exports"` and top-level index files are covered by SemVer guarantees. |

---

## 3. Wire & Envelope Format Compatibility

Cryptographic and serialized formats are versioned independently from npm package versions so deployed backends and stored payloads never break across client upgrades:

- **`PFE1` (encrypted passwords & secrets):** ECDH P-256 + HKDF-SHA-256 + AES-256-GCM envelope specified in [Encryption Spec (PFE1)](/docs/encryption/). Existing decryptors across all 7 server languages remain compatible across `0.x` and `1.x`; any future format revision will use a new prefix (e.g. `PFE2`) alongside server support.
- **`PFF1` (encrypted file blobs):** Independent versioned binary header (`PFF1` magic bytes + PFE1-wrapped key).
- **`PFDR1` (encrypted draft autosave):** Versioned envelope prefix stored in `Storage` (`v: 1`); non-breaking metadata additions tolerate older saved drafts.

---

## 4. Deprecation Policy

Once an API is marked deprecated:

1. **TypeScript JSDoc:** Annotated with `@deprecated Use <replacement> instead.` in emitted `.d.ts` files.
2. **Runtime warning (dev):** Logs a single-per-session warning via `console.warn('[pixiformui] <symbol> is deprecated; use <replacement>.')` where practical, without noisy console spam or breaking production behavior.
3. **Changelog:** Documented in a dedicated **Deprecated** section in `CHANGELOG.md` and release notes.
4. **Retention window:** Kept functional for **at least one minor release** before removal in the next major release (post-`1.0`).

---

## 5. Supported Runtimes & Supply-Chain Policy

- **Browsers:** Evergreen Chromium (Chrome/Edge), Firefox, and Safari supporting HTML5 Canvas 2D, ES2022 modules, and Web Crypto (`SubtleCrypto`) in secure contexts (HTTPS / `localhost`).
- **Node.js:** Consumers using SSR/type definitions require Node `>= 18`; the reference server and workspace build scripts use native Node TypeScript stripping (`>= 22.6`).
- **React wrapper (`pixiformui/react`):** Supports React `>= 18` as an optional `peerDependency`.
- **TypeScript:** Verified under `strict: true` and `moduleResolution: "bundler"` / `"node16"` / `"nodenext"` (`@arethetypeswrong/cli` + `publint` run on every CI build).
- **Dependencies & Provenance:** Zero runtime npm dependencies (`"dependencies"` is omitted). Every npm release is published from GitHub Actions with **npm provenance (OIDC)** and ships a signed SHA-384 [`integrity.json`](/docs/install/#cdn) manifest.

---

## 6. Roadmap to `1.0.0`

PixiFormUI will move from `0.x` to `1.0.0` once all of the following milestones are satisfied:

1. Real-world soak and feedback across `pixiformui/locales`, `pixiformui/drafts`, `pixiformui/react`, and `pixiformui/signature`.
2. Automated Playwright regression coverage on core forms plus verified accessibility outline conformance ([Accessibility VPAT](/docs/accessibility/)).
3. Published stability commitment (this policy), documented [VPAT](/docs/accessibility/), and clean migration paths from `0.1.x` in `CHANGELOG.md`.

**Status, audited at 0.2.0:**

| Milestone | Status | Evidence |
| --- | --- | --- |
| Entry-point freeze (10 subpaths) | Audited | Every public function/class/const of every subpath is named in the docs — enforced by `tests/docs.test.ts`; the 0.2.0 standalone export trim was the last planned surface reduction |
| Soak: `locales`, `drafts`, `signature`, `react` | In progress | Shipped 0.1.23–0.2.0 and marked Experimental above until real-world feedback accumulates; each has dedicated unit tests; `signature` and `react` also have Playwright browser coverage |
| Playwright regression coverage | Done | Full e2e suite (Chromium, WebKit, Firefox) runs per release; 166 passing at 0.2.0 |
| Accessibility conformance | Published; external verification pending | [VPAT](/docs/accessibility/) is published from in-house evaluation; independent verification remains an explicit pre-1.0 item |
| Stability policy & migration paths | Done | This policy; every breaking change (e.g. 0.2.0 standalone exports) carries a migration note in `CHANGELOG.md` |
| Independent PFE1 security review | Pending | Fuzz/property-tested in-repo (PFE1/PFF1/CBOR); reviewer packet ready: [SECURITY-REVIEW.md](https://github.com/rmsuthar/pixiformui/blob/main/docs/SECURITY-REVIEW.md) (scope, design decisions, conformance commands) |

Security reports: ravindra.suthar@me.com.
