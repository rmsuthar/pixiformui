# PixiFormUI in Adobe Experience Manager

A **Secure Form** component for AEM Sites (AEM as a Cloud Service, or 6.5 with Java 17+). Authors place it on a
page and paste a form config. Visitors get a PixiFormUI form drawn on a canvas, so the values never enter the page
DOM, and password fields are encrypted in the browser (PFE1).

The files follow the AEM Maven archetype layout. Copy each one into the same place in your project.

```
core/        Sling Model (dialog → config JSON), session and submit servlets, stateless tokens, PFE1 decryptor
ui.apps/     the component: HTL, dialog
ui.frontend/ the clientlib code that mounts each form (bundled by the archetype's webpack)
ui.config/   OSGi configuration (publish), with the key and secret taken from Cloud Manager secrets
```

## Install

1. **Library:** `cd ui.frontend && npm install pixiformui`. Then add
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

Drag **Secure Form (PixiFormUI)** onto a page and open its dialog:

- **Form tab:** title, subtitle, button text, and the **fields JSON**. Design the form in the
  [playground](https://pixiformui.lets.gen.in/playground/) (or describe it there in words) and copy the config.
  A bare `[...]` fields array works, and so does an object with `fields` or `steps`.
- **Submitting tab:** leave both URLs empty to use this site's servlet. Or point **Submit URL** at your own API, or
  at a PixiForm Cloud form (`https://cloud.pixiformui.lets.gen.in/f/<formId>`, with
  `https://cloud.pixiformui.lets.gen.in/f/<formId>/session` as the Session URL). The component lists a different
  HTTPS origin in `allowedOrigins` for you. With Cloud, you need no servlets, keys or Dispatcher rules: add the
  site's origin to the form's allowed origins in the Cloud dashboard, and submissions arrive end-to-end encrypted
  in its inbox.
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
