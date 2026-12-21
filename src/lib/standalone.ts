/**
 * All-in-one bundle for plain HTML pages (no dependencies).
 * Loading it registers <pixi-form> automatically.
 *
 *   <script type="module" src="/vendor/pixiformui.standalone.js"></script>
 *
 * This bundle exports only the embedding surface: the element, `mountPixiForm()`,
 * `registerFieldType()` for add-on field types, and the translate helpers for
 * <pixi-form> pages. The full API (controls, security helpers, passkeys, …) lives
 * in the main `pixiformui` entry; re-exporting it here kept every helper alive
 * in a bundle whose job is to be dropped into a page with a script tag, and cost
 * ~6.6 KB gzip. Bundler users should import from 'pixiformui' instead.
 */
import { definePixiFormElement } from './element';

export { PixiFormElement, definePixiFormElement, type PixiFormElementConfig, type PixiFormSubmitDetail } from './element';
export { mountPixiForm, registerFieldType, type PixiFormConfig, type PixiFormHandle, type FieldConfig, type ThemeInput } from './mount';
// translateConfig() for <pixi-form> pages (no extra script needed).
export * from './translate';

definePixiFormElement();
