# PixiFormUI in Adobe Experience Manager

A **Secure Form** component for AEM Sites (AEM as a Cloud Service, or 6.5 with Java 17+). Authors place it on a
page and paste a form config. Visitors get a PixiFormUI form drawn on a canvas, so the values never enter the page
DOM, and password fields are encrypted in the browser (PFE1).

The files follow the AEM Maven archetype layout. Copy each one into the same place in your project.

```
core/        Sling Model (dialog → config JSON), session and submit servlets, stateless tokens, PFE1 decryptor
ui.apps/     the component: HTL, dialog
ui.frontend/ the clientlib code that mounts each form, or loads a PixiForm Cloud form by ID (bundled by webpack)
ui.config/   OSGi configuration (publish), with the key and secret taken from Cloud Manager secrets
```

## Install

1. **Library:** `cd ui.frontend && npm install pixiformui@^0.1.21` (presets need 0.1.18 or later). Then add
   `import '../components/pixiform/pixiform';` to `ui.frontend/src/main/webpack/site/main.ts`, so it is part of
   `clientlib-site`.
2. **Component and Java:** copy `ui.apps`, `core` and `ui.config`. If your project uses other names, rename
   `pixiformui` (the `/apps` folder, the component group, `/bin/pixiformui`) and the `com.pixiformui.aem` package.
   `core` needs Jackson (provided by AEM) and Java 17+.
3. **Keys:** create them once, and store them as Cloud Manager **secret** environment variables on the publish
   tier:

   ```bash
   openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 | openssl pkcs8 -topk8 -nocrypt   # PIXIFORMUI_PFE_PRIVATE_KEY
   openssl rand -base64 48                                                                          # PIXIFORMUI_TOKEN_SECRET
   ```

   Set `PIXIFORMUI_SITE_ORIGIN` (a normal variable) to the site's origin, such as `https://www.example.com`. On AEM
   6.5, enter the same values in the OSGi console under **PixiFormUI Secure Form**. Never commit them.
4. **Dispatcher:** allow the two endpoints and never cache them:

   ```
   # filters.any
   /0200 { /type "allow" /method "GET"  /url "/bin/pixiformui/session" }
   /0201 { /type "allow" /method "POST" /url "/bin/pixiformui/submit" }
   # cache rules
   /0200 { /glob "/bin/pixiformui/*" /type "deny" }
   ```

   Also let the `Origin`, `X-CSRF-Token` and `Cookie` headers through (`clientheaders`), and the `Set-Cookie` header
   back.
5. **Granite CSRF filter:** the submit servlet does its own checks (Origin, a signed CSRF token in `X-CSRF-Token`,
   and an HttpOnly, SameSite=Strict challenge cookie). If AEM's CSRF filter rejects the POST from anonymous
   visitors, add `/bin/pixiformui/submit` to its excluded paths. Keep the default excluded paths when you do: edit
   the existing configuration rather than replacing it.

## Authoring

Drag **Secure Form (PixiFormUI)** onto a page and open its dialog. The form comes from one of two places.

### A PixiForm Cloud form, loaded by ID (no Java needed)

1. In the [Cloud dashboard](https://cloud.pixiformui.lets.gen.in), open the form. In **Settings → Sites allowed
   to post**, add the portal's origin, such as `https://www.example.com`.
2. In the **Design** tab, paste the config (from the playground, or write it there), preview it and save it.
3. In the AEM dialog, enter the **PixiForm Cloud form ID**.

The clientlib loads `https://cloud.pixiformui.lets.gen.in/f/<formId>/config` and mounts the form. Submissions go
end-to-end encrypted to the form's Cloud inbox. Edit the design in Cloud and every page that uses the form updates
within a minute, with no AEM publish. Title, subtitle, button text and accent set in the dialog override the saved
design's.

**Only the form's allowed sites can use it.** Cloud checks the `Origin` of every request: the config, the session,
the submission and uploads. A page on any other site gets a 403 and no CORS header, so it can't load the design or
post to the form. The form posts only to Cloud, because the config lists Cloud in `submitOptions.allowedOrigins`.
Allow `https://cloud.pixiformui.lets.gen.in` in the portal's CSP `connect-src`. You don't need the servlets, the keys,
the OSGi config or the Dispatcher rules above for Cloud forms. A design is JSON: field validators stay in
`pixiform.ts` if you need them. (The `Origin` header proves which site a *browser* page is on. Scripts outside a
browser can send any `Origin`, so a design holds labels and options, never secrets.)

### Fields pasted in the dialog

- **Form tab:** title, subtitle, button text, and the **fields JSON**. Design the form in the
  [playground](https://pixiformui.lets.gen.in/playground/) (or describe it there in words) and copy the config.
  A bare `[...]` fields array works, and so does an object with `fields` or `steps`. For a known format, add a
  preset instead of writing a check, e.g. `{ "type": "text", "name": "pan", "label": "PAN", "preset": "in.pan" }`
  (also `in.aadhaar`, `in.pincode`, `in.ifsc`, `us.ssn`, `uk.postcode`, `iban` and more; see the developer guide
  §7.5). Email fields check the address format on their own. Browser checks can be skipped, so check the same
  values again in your servlet's `handle` method.
- **Submitting tab:** leave both URLs empty to use this site's servlet, or point **Submit URL** at your own API. If
  it's on another HTTPS origin, the component adds that origin to `allowedOrigins` for you.
- **Accent:** one of the library's preset colours.

Use **Preview** mode to fill in the form: in Edit mode the editor overlay takes the clicks.

## Handling submissions

Edit `SecureFormService.handle(values, secrets)`. `values` holds every field except encrypted ones, and `secrets`
holds the decrypted bytes of each password field by name. The bytes are wiped when `handle` returns, so hash or use
them before that. Repeat every check the browser made, because anyone can skip browser checks. Return
`Result.fail(message, Map.of("field", "message"))` to show messages under fields.

Never log values or secrets. The example logs only field names.

## How the endpoints work

AEM publish instances share no session store, so nothing is kept on the server:

- `GET /bin/pixiformui/session` returns `{ csrfToken, encryption: { alg, kid, spki, challenge } }`. Both tokens
  are signed with HMAC-SHA256 and expire after `tokenMinutes`, so any publish instance can check them. The
  challenge also goes in an HttpOnly cookie, because the browser doesn't send it back with the form. The cookie
  keeps the last five, so several forms on one page each keep theirs.
- `POST /bin/pixiformui/submit` checks the Origin against `allowedOrigins` and the CSRF token. It then decrypts each
  `pfe1.` value, bound to its field name and the challenge it was sealed with, and calls your handler. It replies
  `{ ok, message?, fieldErrors?, challenge }` and removes the used challenge from the cookie.

A signed challenge can't be forged or moved to another field. But unlike a stored one, a request captured in transit
could be replayed before the token expires, if the attacker also has the visitor's cookie. Keep `tokenMinutes`
reasonable, and make handling idempotent (or record used challenges in a shared store) where that matters.

## Not included

- **Encrypted file uploads.** Those need an upload endpoint and storage. Use PixiForm Cloud, or port
  `server/server.ts`'s `/api/upload` and `openFile` from the repository.
- **Validators in code.** Dialog configs are JSON. Add validator functions by field name in `pixiform.ts` when you
  need them.

## Testing

`PixiFormEndpoint`, `Tokens` and `Pfe` have no AEM dependencies.
[`PixiFormEndpointTest`](core/src/test/java/com/pixiformui/aem/submit/PixiFormEndpointTest.java) (JUnit 5, which
the archetype's `core` already has) checks:

- a password sealed by the library's browser code decrypts;
- sessions work across instances;
- challenges rotate;
- a replay is refused;
- two forms on one page each work;
- a wrong origin or CSRF token, a value moved to another field, a forged cookie and expired tokens are refused;
- secrets are wiped after the handler runs.

It runs with `mvn test` in `core`. In the browser, drive the form through its accessibility outline (see the
library's testing guide).
