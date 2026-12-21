# Migration Guides

Side-by-side patterns for migrating existing forms to PixiFormUI from native HTML `<form>` elements, Formik, or React Hook Form.

---

## Concept Mapping

| Traditional HTML / React Form | PixiFormUI Equivalent | Why |
| --- | --- | --- |
| `<input name="email">` in DOM | `{ type: 'email', name: 'email', ... }` inside `fields[]` | Controls render on `<canvas>`, so DOM scraping and third-party scripts never see typed text. |
| `document.querySelector('input').value` | `handle.get('email')?.getValue()` or `handle.values()` | Fields aren't DOM `<input>` elements; read and update them via `PixiFormHandle`. |
| `<fieldset><legend>...</legend>` | `{ type: 'group', title: '...', fields: [...] }` | Mirrors into `.pixiform-a11y` as `role="group"` for screen readers while keeping values flat. |
| `value={state}` / `onChange={setState}` | Config defaults (`value`) or `handle.form.setValues(data)` | Keeps sensitive values in wipeable memory and eliminates per-keystroke framework re-renders. |
| Conditional JSX `{kind === 'biz' && <Input />}` | `showIf: { field: 'kind', equals: 'biz' }` | Automatically hides, skips validation, excludes from submit payload, and preserves values if re-shown. |
| Yup / Zod only in browser | `shared/rules.ts` (`fromRule()`, `validatePayload()`) or `PRESETS` | One rule set enforces constraints in the browser, on the server, and in JSON Schema. |

---

## 1. Migrating from Native HTML `<form>`

**Before (HTML):**

```html
<form action="/api/register" method="post">
  <label>Email <input type="email" name="email" required /></label>
  <label>Password <input type="password" name="password" minlength="12" required /></label>
  <button type="submit">Create account</button>
</form>
```

**After (PixiFormUI standalone or bundled):**

```html
<script type="module" src="/vendor/pixiformui.standalone.js"></script>
<pixi-form id="register"></pixi-form>
<script type="module">
  document.getElementById('register').config = {
    action: '/api/register',
    session: '/api/session', // returns { csrfToken, encryption }
    fields: [
      { type: 'email', name: 'email', label: 'Email', required: true },
      { type: 'password', name: 'password', label: 'Password', required: true, minLength: 12, strengthMeter: true },
    ],
    submitText: 'Create account',
  };
</script>
```

**Key differences when migrating HTML scripts:**
- Replace `document.querySelector('[name=email]').value` with `el.handle.get('email')?.getValue()` and `.setValue('...')`.
- Replace `<form>` submit listeners with `config.onSubmit` or `el.addEventListener('pixiform-submit', (e) => ...)` (`action` handles `PFE1` password encryption and `csrfToken` automatically).
- If you previously used server-rendered inputs for zero layout shift, render [`pixiformSkeleton(config)`](/docs/guide/server-side-rendering-nextjs-remix-astro/) from `pixiformui/ssr` inside the mount host.

---

## 2. Migrating from Formik

**Before (Formik):**

```tsx
<Formik
  initialValues={{ email: '', company: '' }}
  validate={(v) => {
    const errors: Record<string, string> = {};
    if (!v.email) errors.email = 'Required';
    return errors;
  }}
  onSubmit={async (values, { setErrors }) => {
    const res = await save(values);
    if (!res.ok) setErrors(res.fieldErrors);
  }}
>
  {({ values }) => (
    <Form>
      <Field name="email" type="email" />
      <ErrorMessage name="email" />
      {values.isBusiness && <Field name="company" />}
      <button type="submit">Save</button>
    </Form>
  )}
</Formik>
```

**After (PixiFormUI + `pixiformui/react`):**

```tsx
import { useMemo } from 'react';
import type { PixiFormConfig } from 'pixiformui';
import { PixiForm } from 'pixiformui/react';

export function SignupForm() {
  const config = useMemo<PixiFormConfig>(
    () => ({
      fields: [
        { type: 'email', name: 'email', label: 'Email', required: true },
        { type: 'switch', name: 'isBusiness', label: 'Business account' },
        { type: 'text', name: 'company', label: 'Company', showIf: { field: 'isBusiness', equals: true } },
      ],
      onSubmit: async (values, form) => {
        const body = await form.serialize(); // or pass { encryptionKey } for passwords
        const res = await save(body);
        return res.ok ? { ok: true, message: 'Saved.' } : { ok: false, fieldErrors: res.fieldErrors };
      },
    }),
    [],
  );

  return <PixiForm config={config} />;
}
```

**Notes for Formik users:**
- Return `{ ok: false, fieldErrors }` directly from `onSubmit` instead of calling `setErrors()` manually—PixiFormUI draws each message under its control and focuses the first invalid field.
- Memoize `config` with `useMemo`; passing a fresh `config` object rebuilds the canvas form. Event callbacks (`onSuccess`, `onChange`, etc.) and `theme` / `mode` props on `<PixiForm>` update without rebuilding.

---

## 3. Migrating from React Hook Form

**Before (React Hook Form):**

```tsx
const { register, handleSubmit, watch, reset, setError, formState: { errors } } = useForm({
  defaultValues: { plan: 'free', teamName: '' },
});
const plan = watch('plan');
```

**After (`usePixiForm` or `<PixiForm>` from `pixiformui/react`):**

```tsx
import { useMemo } from 'react';
import type { PixiFormConfig } from 'pixiformui';
import { usePixiForm } from 'pixiformui/react';

export function TeamForm() {
  const config = useMemo<PixiFormConfig>(
    () => ({
      fields: [
        {
          type: 'radio', name: 'plan', label: 'Plan', value: 'free',
          options: [{ value: 'free', label: 'Free' }, { value: 'team', label: 'Team' }],
        },
        { type: 'text', name: 'teamName', label: 'Team name', required: true, showIf: { field: 'plan', equals: 'team' } },
      ],
      onSubmit: async (values) => {
        const res = await createTeam(values);
        return res.ok ? { ok: true } : { ok: false, fieldErrors: { teamName: 'Name already exists.' } };
      },
    }),
    [],
  );

  const { ref, handle, ready } = usePixiForm(config, {
    onChange: (e) => console.log('changed', e.name),
  });

  return (
    <div>
      <div ref={ref} />
      <button type="button" disabled={!ready} onClick={() => handle?.reset()}>
        Reset
      </button>
    </div>
  );
}
```

**Notes for React Hook Form users:**
- **Watchers (`watch`):** Prefer `showIf` rules inside `fields` for conditional visibility, and `onChange` / `handle.on('change', ...)` for side effects.
- **Imperative calls:** `handle.form.setValues(partial)` restores non-secret defaults; `handle.get('name')?.setError('...', 'server')` sets field errors outside `onSubmit`.
- **Passwords (`Secret`):** Password fields yield `Secret` handles rather than strings; encrypt them with `sealSecret(values.password as Secret, key, 'password')` or use `form.serialize({ encryptionKey })` instead of reading `getValues().password`.
