## 7. Validation

### 7.1 Validators

```ts
type Validator<V> = (value: V, ctx: ValidationContext) => string | null | undefined | Promise<...>;
interface ValidationContext { control: Control<unknown>; getField?: (name: string) => Control<unknown> | undefined }
```

Return an error message, or `null`/`undefined` when valid. Validators run in order and stop at the first error.
`required` is checked before any validator.

```ts
new TextInput(ui, {
  name: 'username', label: 'Username', required: true,
  validators: [
    (v) => (/^[a-z][a-z0-9_]{2,23}$/.test(v) ? null : 'Use 3–24 lowercase letters, digits or _.'),
    async (v) => ((await api.isTaken(v)) ? 'That username is taken.' : null),
  ],
});
```

- **Async:** if the value changes while a check is in flight, the stale result is discarded.
- **Exceptions:** a throwing validator shows "Could not validate this field." and never leaks error details.
- **Cross-field:** use `ctx.getField(name)` (available once the control belongs to a `Form`).

```ts
const matchesPassword: Validator<Secret> = (v, ctx) => {
  const other = ctx.getField?.('password')?.getValue();
  return other instanceof Secret && !v.equals(other) ? 'Passwords do not match.' : null;
};
```

### 7.2 When validation runs

| `autovalidateMode` (Form) | Behaviour |
| --- | --- |
| `'onUserInteraction'` (default) | Each control uses its `validateOn` (`'blur'` by default). Once a touched field shows an error, it re-validates on every change so the error clears as soon as it's fixed. |
| `'always'` | Validate on every change, from the start. |
| `'disabled'` | Only on submit. |

Call `control.validate()` yourself to re-check a dependent field, e.g. revalidate "confirm password" when
"password" changes (the demo does this).

### 7.3 Validators from shared rules

`fromRule(rules, name)` returns options including a validator built from the rule, so the browser runs the same
checks as the server. See [§13](#13-shared-rules).

### 7.4 Business rules and custom error messages

There are three places for a check. Pick by what the check needs to know:

| The check needs… | Put it in | Message appears |
| --- | --- | --- |
| Only this field's value (format, length, "no spaces") | `validators` on the field | Under the field, when it's left and on submit |
| Another field too (end date after start date, matching passwords) | a validator using `ctx.getField(name)` | Under the field |
| The whole form, your server or a database (reserved or taken names, stock, limits) | `onSubmit`, returning `fieldErrors` | Under each named field; the first gets focus |

On submit, every field's validators run first. `onSubmit` is only called once they all pass, so it never sees a
value that breaks a field rule.

**Several checks on one field.** List them in order. They stop at the first failure, so put the most helpful
message first:

```ts
{
  type: 'text', name: 'username', label: 'Username', required: true, maxLength: 24,
  validators: [
    (v) => (/\s/.test(v) ? 'Usernames can’t contain spaces. Try ada_l instead of ada l.' : null),
    (v) => (v.length >= 3 ? null : 'Use at least 3 characters.'),
    (v) => (/^[a-z]/.test(v) ? null : 'Start with a lowercase letter.'),
    (v) => (/^[a-z0-9_]+$/.test(v) ? null : 'Use only lowercase letters, digits and _.'),
    async (v) => ((await api.isTaken(v)) ? 'That username is taken.' : null), // async works too
  ],
}
```

**Business rules on submit.** Return `ok: false` with `fieldErrors` keyed by field name. Nothing is sent, and each
message appears on its field:

```ts
const RESERVED = new Set(['admin', 'root', 'support']);

mountPixiForm(host, {
  fields,
  onSubmit: async (values) => {
    const errors: Record<string, string> = {};
    if (RESERVED.has(String(values.username))) errors.username = 'That username is reserved. Please choose another.';
    if (values.plan === 'team' && Number(values.seats) < 2) errors.seats = 'Team plans need at least 2 seats.';
    if (Object.keys(errors).length) return { ok: false, message: 'Please fix the highlighted fields.', fieldErrors: errors };

    // Your server has the final say: pass its field errors straight through.
    const res = await fetch('/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
    const data = await res.json();
    return res.ok ? { ok: true, message: 'Account created.' } : { ok: false, message: data.message, fieldErrors: data.fieldErrors };
  },
});
```

The live demo on the home page does both: type `ada l` in Username for a field check, or `admin` for the submit
rule.

**Always repeat the rules on the server.** Browser checks give fast feedback, but anyone can skip them. Keep the
rules in one shared file ([§13](#13-shared-rules)) so the browser and the server can't drift apart.

### 7.5 Preset validations (email, Aadhaar, PAN, SSN, postcodes, cards…)

Set `preset` on a `text` field (also `email`, `tel`, `url`) and the field gets the allowed characters, maximum
length, keyboard and upper-casing for that format, plus a check of the whole value, including check digits where
the format has them. `email` and `url` fields use their preset automatically; set `preset: false` to turn it off.

```ts
fields: [
  { type: 'email', name: 'email', label: 'Email', required: true },          // checked as an email address
  { type: 'text', name: 'pan', label: 'PAN', required: true, preset: 'in.pan' },
  { type: 'text', name: 'aadhaar', label: 'Aadhaar', preset: 'in.aadhaar', presetMessage: 'Check your Aadhaar number.' },
  { type: 'phone', name: 'mobile', label: 'Mobile', defaultCountry: 'IN', mobileOnly: true },
]
```

| Preset | Checks |
| --- | --- |
| `email` | Address shape, no `..`, a real top-level domain (`a@x` is refused) |
| `url` | Full `http(s)://` address with a domain (or `localhost` for development), no user name or password in it |
| `phone` | E.164 text, `+` and 8–15 digits (for a country picker, use the `phone` field type) |
| `name`, `username` | Letters, spaces, `'` `.` `-` / lowercase letters, digits and `_`, 3–24 |
| `card.number`, `card.expiry`, `card.cvc` | 12–19 digits with the Luhn check / `MM/YY`, not expired / 3–4 digits |
| `iban`, `bic` | IBAN mod-97 check and country length / 8 or 11 character SWIFT code |
| `ipv4`, `hexColor` | `192.168.0.1` / `#1a73e8` |
| `in.aadhaar` | 12 digits, not starting 0 or 1, Verhoeff check digit |
| `in.pan` | `ABCPE1234F`, 4th letter a valid holder type |
| `in.gstin` | State code, PAN, check character |
| `in.ifsc`, `in.pincode`, `in.upi` | `SBIN0001234` / 6 digits not starting 0 / `name@bank` |
| `in.voterId`, `in.passport`, `in.vehicle` | `ABC1234567` / `A1234567` / `MH12AB1234` or Bharat series `22BH1234AA` |
| `us.ssn` | No 000, 666 or 9xx area, 00 group or 0000 serial; advertised numbers refused |
| `us.ein`, `us.zip`, `us.routing` | Valid prefix / 5 digits or ZIP+4 / ABA check digit |
| `uk.postcode`, `uk.nino` | `SW1A 1AA` / National Insurance letters and suffix |
| `ca.postal`, `ca.sin` | `K1A 0B1` / 9 digits with the Luhn check |
| `au.postcode`, `de.plz`, `br.cpf` | 4 digits / 5 digits / both CPF check digits |

Spaces and dashes people commonly type (`2345 6789 0124`, `123-45-6789`) are accepted, and the value is
submitted as typed. On the server, run the same check and store the canonical form:

```ts
import { checkPreset, normalizePreset, validatePhone } from 'pixiformui';
const error = checkPreset('in.aadhaar', body.aadhaar);      // null or the message
const aadhaar = normalizePreset('in.aadhaar', body.aadhaar); // '234567890124'
const phone = validatePhone(body.mobile, { countries: ['IN'], mobileOnly: true }); // { ok, country, national }
```

With shared rules, add `preset: 'in.pan'` to a `FieldRule`; `validateValue` and `fromRule` apply it. For your
own controls: `presetOptions('in.pan', { name, label })` or `presetValidator('us.ssn')`. Failed checks report
the analytics code `preset`.

A preset checks the format only: it can't tell whether the number was issued to this person, so verify that with
the issuing service where it matters. Aadhaar, PAN and SSN numbers are personal data. Collect them only when you
need them, keep them out of logs, and follow the rules for storing them (in India, the Aadhaar Act limits who
may store full Aadhaar numbers).
