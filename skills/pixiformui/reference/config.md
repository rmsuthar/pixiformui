# PixiFormUI config reference

`mountPixiForm(host: HTMLElement, config: PixiFormConfig): Promise<PixiFormHandle>`

## Options every field has

| Option | Meaning |
| --- | --- |
| `name` | Key in the submitted values. Unique in the form. |
| `label`, `helperText`, `info` | Label, text under the field, and an (i) tooltip. |
| `required`, `requiredMessage` | Must be filled; custom message (default "<label> is required."). |
| `validators` | `[(value, ctx) => string \| null \| Promise<…>]`, run in order, stop at the first message. |
| `validateOn` | `'blur'` (default), `'change'` or `'submit'`. |
| `disabled` | Shown but not editable. |
| `row` | Same key on neighbouring fields puts them side by side (stacked on narrow screens). |
| `showIf` | Condition; while false the field isn't shown, validated or submitted. |

## Field types

| `type` | Value | Extra options |
| --- | --- | --- |
| `text`, `email`, `tel`, `url`, `number` | string | `placeholder`, `maxLength`, `allow` (RegExp of allowed characters), `formatters`, `autocomplete`, `inputMode`, `showCounter`, `readOnly`, `preset`, `presetMessage` (see below) |
| `textarea` | string | the text options plus `rows` |
| `password` | `Secret` | `strengthMeter`, `showVisibilityToggle`, `allowPaste`, `capsLockWarning`, `autocomplete` (`'new-password'` / `'current-password'`) |
| `otp` | string | `length`, `groupSize`, `obscure`, `autoSubmit`, `webOtp` |
| `checkbox` | boolean | `checked` |
| `switch` | boolean | `value`, `description` |
| `radio` | string | `options: [{ value, label }]`, `value`, `direction: 'horizontal' \| 'vertical'` |
| `select` | string | `options: [{ value, label }]`, `value`, `placeholder` |
| `slider` | number | `min`, `max`, `step`, `value`, `showValue`, `format` |
| `date` | ISO string (`'2026-12-01'`, or with time) or `null` | `min`, `max` (a date or `'today'`), `isDateDisabled`, `time`, `locale`, `firstDayOfWeek`, `clearable`, `placeholder` |
| `phone` | E.164 string | `defaultCountry: 'IN'`, `preferredCountries`, `onlyCountries`, `showFlags`, `mobileOnly` |
| `humancheck` | (not submitted) | `prompt`, `maxAttempts` (slide-to-the-mark bot check) |
| `hidden` | any JSON | `value` |
| `heading`, `paragraph` | none | `text` |
| `file` | `[{ id, key }]` | needs `pixiformui/file`; use `fileField({ name, label, accept, maxSize, maxFiles })` |
| `custom` | yours | `create: (ui) => Control` |
| `group` | none | `title`, `description`, `collapsible`, `collapsed`, `name`, `fields` |

## Presets (ready-made format checks)

`preset` on a `text` (or `email`, `tel`, `url`) field sets allowed characters, length, keyboard and case, and checks
the value. `email` and `url` fields use their preset unless `preset: false`. Use these instead of writing regexes:

`email`, `url`, `phone` (E.164 text), `name`, `username`, `card.number`, `card.expiry`, `card.cvc`, `iban`, `bic`,
`ipv4`, `hexColor`, `in.aadhaar`, `in.pan`, `in.gstin`, `in.ifsc`, `in.pincode`, `in.upi`, `in.voterId`,
`in.passport`, `in.vehicle`, `us.ssn`, `us.ein`, `us.zip`, `us.routing`, `uk.postcode`, `uk.nino`, `ca.postal`,
`ca.sin`, `au.postcode`, `de.plz`, `br.cpf`.

Check digits are verified where the format has them (Aadhaar, GSTIN, cards, IBAN, SIN, CPF, routing). On the server:
`checkPreset(name, value)` returns null or the message; `normalizePreset(name, value)` removes spaces and dashes;
`validatePhone(e164, { countries, mobileOnly })` checks phone numbers. Presets are plain values, so they work in JSON
configs (PixiForm Cloud designs, AEM). Collect personal ID numbers (Aadhaar, PAN, SSN) only when needed, and keep them out of logs.

## showIf conditions

```ts
{ field: 'contact', equals: 'phone' }
{ field: 'age', gte: 18 }                       // gt, gte, lt, lte
{ field: 'plan', in: ['pro', 'team'] }          // notIn, notEquals
{ field: 'company', filled: true }              // empty: true
{ all: [cond, cond] }  { any: [cond, cond] }  { not: cond }
(values) => values.newsletter === true           // a function (not JSON)
```

A hidden field counts as empty, so conditions chain. `handle.setVisible(name, true | false | null)` overrides a rule
from code.

## Form-level config

| Key | Meaning |
| --- | --- |
| `fields` / `steps` | One screen, or one screen per step (`[{ title, description?, showIf?, fields }]`). |
| `title`, `subtitle`, `submitText`, `resetText` | Texts. Steps: `nextText`, `backText`, `stepLabel` ('Step {n} of {total}'), `allowBack`. |
| `onSubmit` | `(values, form) => Promise<{ ok, message?, fieldErrors? }>`. |
| `action`, `session`, `upload` | Submit as JSON with CSRF and PFE1 encryption; files upload first. |
| `csrfToken`, `encryptionKey` | Static alternatives to `session`. |
| `submitOptions` | `headers`, `allowedOrigins`, `timeoutMs` for `action`. |
| `captcha` | `() => Promise<string>`, sent as `X-Captcha-Token`. |
| `theme`, `mode` | Preset accent (`'indigo'`, `'teal'`, `'rose'`, `'amber'`, `'violet'`, `'slate'`), palette or full theme; `'auto' \| 'light' \| 'dark'`. |
| `layout` | `'auto'` (page scrolls, default) or `'fill'` (fills a sized host). |
| `maxWidth`, `card`, `transparent` | Width (default 640), card behind the form, transparent canvas. |
| `maxPixelRatio` | Highest canvas pixel density, 1–3 (default: 2 on load, 3 when zoomed). `1.5` saves about 44% canvas memory on Retina screens; text is slightly softer. |
| `privacyScreen` | Cover the form when the window loses focus (default true). |
| `toasts` | Show success and failure toasts (default true). |
| `popout` | Corner button that opens the form in a dialog and back, keeping everything. |
| `load`, `loadMargin` | `'eager'` (default), `'visible'` or `'idle'`. |
| `on` | Listeners registered before mounting: `{ load, change, success, invalid, … }`. |
| `analytics` | `{ onEvent: analyticsAdapters.ga4() \| .dataLayer() \| .posthog(), consent?, excludeFields? }`. Never values. |
| `a11y` | Accessible name, text scale, system-setting overrides. |
| `form` | Advanced Form options: rate limit, bot guard, `autovalidateMode`, idle timeout, wipe policy. |
| `header` | Something drawn above the fields (used by add-ons such as exams). |

## The handle

```ts
handle.values()                       // { name: value }; passwords are Secret handles
handle.get('email')?.setValue('a@b.c')
handle.submit()                       // validates, then onSubmit / action
handle.reset()
handle.isDirty()
handle.on('change', ({ name }) => …)  // returns an unsubscribe function; also once()
handle.setVisible('company', true)    // null hands control back to showIf
handle.goToStep(1); handle.currentStep
handle.setTheme('teal', 'dark')      // presets: indigo, teal, rose, amber, violet, slate
handle.toast('Saved', 'success')
handle.popOut(); handle.popIn()
await handle.loaded                   // first frame painted
handle.form.serialize({ encryptionKey }) // JSON-ready values with secrets sealed (PFE1)
handle.destroy()                      // wipes secrets, removes the canvas
```

Events include `load`, `focus`, `blur`, `change`, `dirty`, `validate`, `beforesubmit`, `submitting`, `success`,
`invalid`, `blocked`, `reset`, `error`, `step`, `popout`, `popin`. Payloads never contain secret values.

## Server reply

```json
{ "ok": false, "message": "Please fix the highlighted fields.", "fieldErrors": { "email": "That email is taken." }, "challenge": "…" }
```
