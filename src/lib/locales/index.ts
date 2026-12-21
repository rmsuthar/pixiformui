/**
 * pixiformui/locales: built-in UI chrome locale packs and config localization helper.
 *
 * Translates built-in buttons, step indicators, required templates, calendar locales,
 * human-check prompts, placeholders, and common validation messages without changing
 * field names or server contracts. Custom texts set directly in the config always win.
 */

export interface LocalePack {
  /** BCP 47 language tag (e.g. 'es', 'fr', 'hi', 'pt'). */
  locale: string;
  submitText: string;
  resetText: string;
  nextText: string;
  backText: string;
  stepLabel: string;
  /** Template containing `{label}` for default required validation errors. */
  required: string;
  humanCheckPrompt: string;
  selectPlaceholder: string;
  datePlaceholder: string;
  strengthLabels: readonly [string, string, string, string];
  /** Optional localized messages for common preset names (email, url, phone, name, username, card.*). */
  presets?: Partial<Record<string, string>>;
}

const PACKS = new Map<string, LocalePack>([
  [
    'en',
    {
      locale: 'en',
      submitText: 'Submit',
      resetText: 'Reset',
      nextText: 'Next',
      backText: 'Back',
      stepLabel: 'Step {n} of {total}',
      required: '{label} is required.',
      humanCheckPrompt: 'Slide to the mark',
      selectPlaceholder: 'Select…',
      datePlaceholder: 'Choose a date',
      strengthLabels: ['Weak', 'Fair', 'Good', 'Very strong'],
      presets: {
        email: 'Enter a valid email address, like name@example.com.',
        url: 'Enter a full web address starting with https://.',
        phone: 'Use international format with the country code, like +14155550123.',
        name: 'Use letters, spaces, apostrophes, dots or hyphens.',
        username: 'Use 3–24 lowercase letters, digits or _, starting with a letter.',
        'card.number': 'Enter a valid card number.',
        'card.expiry': 'Enter a valid expiry date as MM/YY.',
        'card.cvc': 'Enter the 3 or 4 digit security code.',
      },
    },
  ],
  [
    'es',
    {
      locale: 'es',
      submitText: 'Enviar',
      resetText: 'Restablecer',
      nextText: 'Siguiente',
      backText: 'Atrás',
      stepLabel: 'Paso {n} de {total}',
      required: '{label} es obligatorio.',
      humanCheckPrompt: 'Desliza hasta la marca',
      selectPlaceholder: 'Seleccionar…',
      datePlaceholder: 'Elige una fecha',
      strengthLabels: ['Débil', 'Aceptable', 'Buena', 'Muy segura'],
      presets: {
        email: 'Introduce un correo electrónico válido, como nombre@ejemplo.com.',
        url: 'Introduce una dirección web completa que empiece por https://.',
        phone: 'Usa el formato internacional con código de país, como +34612345678.',
        name: 'Usa letras, espacios, apóstrofes, puntos o guiones.',
        username: 'Usa entre 3 y 24 minúsculas, números o _, empezando por letra.',
        'card.number': 'Introduce un número de tarjeta válido.',
        'card.expiry': 'Introduce una fecha de caducidad válida (MM/AA).',
        'card.cvc': 'Introduce el código de seguridad de 3 o 4 dígitos.',
      },
    },
  ],
  [
    'fr',
    {
      locale: 'fr',
      submitText: 'Envoyer',
      resetText: 'Réinitialiser',
      nextText: 'Suivant',
      backText: 'Retour',
      stepLabel: 'Étape {n} sur {total}',
      required: '{label} est requis.',
      humanCheckPrompt: 'Glissez jusqu’au repère',
      selectPlaceholder: 'Sélectionner…',
      datePlaceholder: 'Choisir une date',
      strengthLabels: ['Faible', 'Moyen', 'Bon', 'Très fort'],
      presets: {
        email: 'Saisissez une adresse e-mail valide, comme nom@exemple.fr.',
        url: 'Saisissez une adresse web complète commençant par https://.',
        phone: 'Utilisez le format international avec indicatif, comme +33612345678.',
        name: 'Utilisez des lettres, espaces, apostrophes, points ou tirets.',
        username: 'Utilisez 3 à 24 minuscules, chiffres ou _, en commençant par une lettre.',
        'card.number': 'Saisissez un numéro de carte valide.',
        'card.expiry': 'Saisissez une date d’expiration valide (MM/AA).',
        'card.cvc': 'Saisissez le code de sécurité à 3 ou 4 chiffres.',
      },
    },
  ],
  [
    'de',
    {
      locale: 'de',
      submitText: 'Absenden',
      resetText: 'Zurücksetzen',
      nextText: 'Weiter',
      backText: 'Zurück',
      stepLabel: 'Schritt {n} von {total}',
      required: '{label} ist erforderlich.',
      humanCheckPrompt: 'Bis zur Markierung ziehen',
      selectPlaceholder: 'Auswählen…',
      datePlaceholder: 'Datum wählen',
      strengthLabels: ['Schwach', 'Ausreichend', 'Gut', 'Sehr stark'],
      presets: {
        email: 'Geben Sie eine gültige E-Mail-Adresse ein, z. B. name@beispiel.de.',
        url: 'Geben Sie eine vollständige Webadresse beginnend mit https:// ein.',
        phone: 'Verwenden Sie das internationale Format, z. B. +4915112345678.',
        name: 'Verwenden Sie Buchstaben, Leerzeichen, Apostrophe, Punkte oder Bindestriche.',
        username: 'Verwenden Sie 3–24 Kleinbuchstaben, Ziffern oder _, beginnend mit einem Buchstaben.',
        'card.number': 'Geben Sie eine gültige Kartennummer ein.',
        'card.expiry': 'Geben Sie ein gültiges Ablaufdatum als MM/JJ ein.',
        'card.cvc': 'Geben Sie den 3- oder 4-stelligen Sicherheitscode ein.',
      },
    },
  ],
  [
    'pt',
    {
      locale: 'pt',
      submitText: 'Enviar',
      resetText: 'Limpar',
      nextText: 'Próximo',
      backText: 'Voltar',
      stepLabel: 'Etapa {n} de {total}',
      required: '{label} é obrigatório.',
      humanCheckPrompt: 'Deslize até a marca',
      selectPlaceholder: 'Selecionar…',
      datePlaceholder: 'Escolha uma data',
      strengthLabels: ['Fraca', 'Razoável', 'Boa', 'Muito forte'],
      presets: {
        email: 'Informe um e-mail válido, como nome@exemplo.com.',
        url: 'Informe um endereço web completo começando com https://.',
        phone: 'Use o formato internacional com DDI, como +5511912345678.',
        name: 'Use letras, espaços, apóstrofos, pontos ou hifens.',
        username: 'Use 3–24 letras minúsculas, números ou _, começando por letra.',
        'card.number': 'Informe um número de cartão válido.',
        'card.expiry': 'Informe uma validade no formato MM/AA.',
        'card.cvc': 'Informe o código de segurança de 3 ou 4 dígitos.',
      },
    },
  ],
  [
    'hi',
    {
      locale: 'hi',
      submitText: 'सबमिट करें',
      resetText: 'रीसेट करें',
      nextText: 'अगला',
      backText: 'पिछला',
      stepLabel: 'चरण {n} / {total}',
      required: '{label} आवश्यक है।',
      humanCheckPrompt: 'निशान तक स्लाइड करें',
      selectPlaceholder: 'चुनें…',
      datePlaceholder: 'तारीख चुनें',
      strengthLabels: ['कमज़ोर', 'ठीक', 'अच्छा', 'बहुत मज़बूत'],
      presets: {
        email: 'मान्य ईमेल पता दर्ज करें, जैसे name@example.com।',
        url: 'https:// से शुरू होने वाला पूरा वेब पता दर्ज करें।',
        phone: 'देश कोड के साथ अंतर्राष्ट्रीय फ़ॉर्मैट का उपयोग करें, जैसे +919876543210।',
        name: 'अक्षर, स्पेस, डॉट या हाइफ़न का उपयोग करें।',
        username: 'अक्षर से शुरू होने वाले 3–24 छोटे अक्षर, अंक या _ का उपयोग करें।',
        'card.number': 'मान्य कार्ड नंबर दर्ज करें।',
        'card.expiry': 'MM/YY फ़ॉर्मैट में समाप्ति तिथि दर्ज करें।',
        'card.cvc': '3 या 4 अंकों का सुरक्षा कोड दर्ज करें।',
      },
    },
  ],
  [
    'ja',
    {
      locale: 'ja',
      submitText: '送信',
      resetText: 'リセット',
      nextText: '次へ',
      backText: '戻る',
      stepLabel: 'ステップ {n} / {total}',
      required: '{label}は必須です。',
      humanCheckPrompt: '印までスライドしてください',
      selectPlaceholder: '選択…',
      datePlaceholder: '日付を選択',
      strengthLabels: ['弱い', '普通', '強い', '非常に強い'],
      presets: {
        email: 'name@example.com のような有効なメールアドレスを入力してください。',
        url: 'https:// で始まる完全なURLを入力してください。',
        phone: '+819012345678 のような国番号付きの国際形式で入力してください。',
        name: '文字、スペース、ピリオド、ハイフンが使用できます。',
        username: '英字で始まる3〜24文字の小文字英数字または _ を使用してください。',
        'card.number': '有効なカード番号を入力してください。',
        'card.expiry': '有効期限を MM/YY 形式で入力してください。',
        'card.cvc': '3桁または4桁のセキュリティコードを入力してください。',
      },
    },
  ],
  [
    'zh',
    {
      locale: 'zh',
      submitText: '提交',
      resetText: '重置',
      nextText: '下一步',
      backText: '上一步',
      stepLabel: '第 {n} 步，共 {total} 步',
      required: '{label}为必填项。',
      humanCheckPrompt: '滑动到标记处',
      selectPlaceholder: '请选择…',
      datePlaceholder: '选择日期',
      strengthLabels: ['弱', '一般', '强', '很强'],
      presets: {
        email: '请输入有效的邮箱地址，例如 name@example.com。',
        url: '请输入以 https:// 开头的完整网址。',
        phone: '请使用带国家代码的国际格式，例如 +8613800138000。',
        name: '请使用字母、空格、撇号、点或连字符。',
        username: '请使用以字母开头的 3–24 位小写字母、数字或下划线。',
        'card.number': '请输入有效的银行卡号。',
        'card.expiry': '请按 MM/YY 格式输入有效期。',
        'card.cvc': '请输入 3 位或 4 位安全码。',
      },
    },
  ],
]);

export const LOCALE_NAMES = [...PACKS.keys()];

/** Creates a locale pack by extending an existing pack (defaults to `'en'`). */
export function createLocalePack(locale: string, overrides: Partial<LocalePack>, base = 'en'): LocalePack {
  const parent = PACKS.get(base) ?? PACKS.get('en')!;
  return {
    ...parent,
    ...overrides,
    locale,
    presets: { ...(parent.presets ?? {}), ...(overrides.presets ?? {}) },
  };
}

/** Registers (or overrides) a locale pack for use with `getLocalePack()` and `applyLocale()`. */
export function registerLocalePack(locale: string, overrides: Partial<LocalePack>, base = 'en'): LocalePack {
  const normalized = locale.trim().toLowerCase();
  const pack = createLocalePack(locale.trim(), overrides, PACKS.has(normalized) ? normalized : base);
  PACKS.set(normalized, pack);
  return pack;
}

/** Resolves a built-in or registered locale pack (falls back from `'pt-BR'` to `'pt'`, then `'en'`). */
export function getLocalePack(locale?: string): LocalePack {
  const raw = (locale ?? (typeof navigator !== 'undefined' ? navigator.languages?.[0] ?? navigator.language : 'en') ?? 'en').trim().toLowerCase();
  if (PACKS.has(raw)) return PACKS.get(raw)!;
  const primary = raw.split('-')[0];
  if (PACKS.has(primary)) return PACKS.get(primary)!;
  return PACKS.get('en')!;
}

type Obj = Record<string, unknown>;

/**
 * Applies a locale pack's built-in UI chrome defaults (submit/reset/step buttons, required
 * messages, calendar `locale`, human-check prompt, select/date placeholders, and preset error
 * messages) to a declarative config without mutating the original object or overwriting custom strings.
 */
export function applyLocale<T extends Obj>(config: T, localeOrPack?: string | LocalePack): T {
  const pack = typeof localeOrPack === 'object' && localeOrPack ? localeOrPack : getLocalePack(localeOrPack);
  const out: Obj = { ...config };

  if (out.submitText === undefined) out.submitText = pack.submitText;
  if (Array.isArray(out.steps)) {
    if (out.nextText === undefined) out.nextText = pack.nextText;
    if (out.backText === undefined) out.backText = pack.backText;
    if (out.stepLabel === undefined) out.stepLabel = pack.stepLabel;
  }

  const localizeField = (f: Obj): Obj => {
    if (!f || typeof f !== 'object') return f;
    const c: Obj = { ...f };
    if (c.required && c.requiredMessage === undefined && typeof c.label === 'string' && c.label.trim()) {
      c.requiredMessage = pack.required.replace('{label}', () => c.label as string);
    }
    if (c.type === 'date') {
      if (c.locale === undefined) c.locale = pack.locale;
      if (c.placeholder === undefined) c.placeholder = pack.datePlaceholder;
    } else if (c.type === 'select' && c.placeholder === undefined) {
      c.placeholder = pack.selectPlaceholder;
    } else if (c.type === 'humanCheck' && c.prompt === undefined) {
      c.prompt = pack.humanCheckPrompt;
    }
    const presetKey = typeof c.preset === 'string' ? c.preset : c.type === 'email' || c.type === 'url' ? (c.type as string) : undefined;
    if (presetKey && c.preset !== false && c.presetMessage === undefined && pack.presets?.[presetKey]) {
      c.presetMessage = pack.presets[presetKey];
    }
    if (Array.isArray(c.fields)) c.fields = (c.fields as Obj[]).map(localizeField);
    return c;
  };

  if (Array.isArray(out.fields)) out.fields = (out.fields as Obj[]).map(localizeField);
  if (Array.isArray(out.steps)) {
    out.steps = (out.steps as Obj[]).map((s) =>
      s && typeof s === 'object'
        ? { ...s, fields: Array.isArray(s.fields) ? (s.fields as Obj[]).map(localizeField) : s.fields }
        : s,
    );
  }
  return out as T;
}
