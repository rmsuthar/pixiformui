## 33. Forms in the visitor's language

`translateConfig()` (from `pixiformui/translate`, about 1.6 KB, also included in the standalone scripts) returns a copy
of your config in the visitor's language. It collects every text people read: the title and subtitle, labels,
placeholders, help, tooltips, options, group titles, headings, paragraphs, buttons and "is required" messages. It
then asks a translation endpoint for the browser's preferred language, and swaps them in.

```ts
import { mountPixiForm } from 'pixiformui';
import { translateConfig } from 'pixiformui/translate';

const config = { title: 'Apply', fields: [/* … */], onSubmit };
mountPixiForm(host, await translateConfig(config, { url: 'https://cloud.pixiformui.lets.gen.in/f/<formId>/translate' }));
```

| Option | Default | Notes |
| --- | --- | --- |
| `url` | | An endpoint: `POST { source, target, strings }` → `{ translations }` (same order). PixiForm Cloud provides one per form. |
| `translate` | | Or your own function: `(strings, target, source) => Promise<string[]>`, for DeepL, Google, a fixed table… |
| `target` | the browser's language | A BCP 47 tag such as `'hi'`, `'fr-CA'` or `'pt-BR'`. Pass your site's language switcher value here. |
| `source` | `'en'` | The language your config is written in. |
| `timeoutMs` | 4000 | After this the form shows in the original language. |

- **Only your form's texts are sent**, never anything visitors type. Field names and values stay as they are, so
  your server code doesn't change.
- **It never blocks the form.** Same language, an unknown tag, a slow or failed endpoint, or a missing translation:
  the original text is used.
- **The default "Full name is required."** is translated as a template (`{label} is required.`) and filled with the
  translated label. A translation that drops `{label}` is ignored.
- **PixiForm Cloud** translates with Workers AI and caches each text per language, so a form is translated once and
  then served from the cache. A form can add a limited number of new texts per day.
- **Right-to-left layout:** RTL mirroring is not automatic yet. For RTL languages, configure `a11y.label` and custom labels explicitly.

### Built-in chrome locale packs (`pixiformui/locales`)

For the library's own built-in chrome (Submit / Next / Back buttons, step counter, required message template,
calendar `locale`, date/select placeholders, human-check prompt, and common preset error messages), use
`applyLocale()` from `pixiformui/locales` (built-in packs: `en`, `es`, `fr`, `de`, `pt`, `hi`, `ja`, `zh`):

```ts
import { mountPixiForm } from 'pixiformui';
import { applyLocale } from 'pixiformui/locales';

mountPixiForm(host, applyLocale(config, 'es'));
// Or extend/register your own community pack:
// registerLocalePack('it', { submitText: 'Invia', required: '{label} è obbligatorio.' });
```

Custom texts you already put in `config` (such as custom `requiredMessage`, `prompt`, or `submitText`) are preserved.
