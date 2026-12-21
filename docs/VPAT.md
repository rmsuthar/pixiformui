# PixiFormUI Accessibility Conformance Report (VPAT 2.5 · WCAG 2.2 AA)

**Product:** PixiFormUI (Canvas 2D form library, `<pixi-form>` web component, and subpath integrations)  
**Standard:** WCAG 2.2 Level A and Level AA (W3C), mapped to VPAT® 2.5 Rev WCAG structure  
**Repository:** https://github.com/rmsuthar/pixiformui · **Guide:** [§18 Accessibility](/docs/guide/accessibility/)  
**Evaluation basis:** Source inspection of `src/lib/core/A11yTree.ts`, `src/lib/core/KeyboardProxy.ts`, `src/lib/core/FocusManager.ts`, `src/lib/core/a11yPrefs.ts`, controls under `src/lib/controls/`, and Playwright end-to-end tests (`chromium`, `webkit`, `firefox`) inspecting `.pixiform-a11y` ARIA structure and keyboard navigation. Dedicated manual screen-reader sessions (NVDA, JAWS, VoiceOver, TalkBack) should be verified in your host application's deployment review.

---

## Architecture Summary

PixiFormUI renders controls on HTML5 Canvas 2D (`aria-hidden="true"`) while maintaining two synchronized assistive-technology layers that never expose plaintext field values to page DOM scripts:

1. **Accessibility Outline (`.pixiform-a11y`)**: A visually transparent DOM tree (`role="form"`) mirroring headings, paragraphs, labelled groups (`role="group"`), composite sub-parts (`PhoneInput`), and per-control interactive elements with ARIA roles, states, bounds matching touch-exploration coordinates, `aria-describedby` (help + `ⓘ` tooltip text), and `aria-errormessage`.
2. **Keyboard Proxy & Live Announcer**: A hidden focus target synchronized with the active control's role/label/states, paired with `aria-live` polite/assertive regions for validation errors, Caps Lock warnings, slider/date/step updates, and submission feedback.

---

## WCAG 2.2 Level A Conformance Table

| Criteria | Conformance Level | Remarks & Explanations |
| --- | --- | --- |
| **1.1.1 Non-text Content** | Supports | Canvas surface is marked `aria-hidden="true"`. Every interactive control, heading, and group exposes a programmatic name and role in `.pixiform-a11y`. |
| **1.3.1 Info and Relationships** | Supports | Headings, `FieldGroup` (`role="group"` + `aria-labelledby`), required flags (`aria-required`), validation errors (`aria-invalid` + `aria-errormessage`), and helper text (`aria-describedby`) are exposed programmatically. |
| **1.3.2 Meaningful Sequence** | Supports | `.pixiform-a11y` DOM order and Tab order follow the logical visual top-to-bottom / left-to-right column and row layout. |
| **1.3.3 Sensory Characteristics** | Supports | Required markers, validation errors, strength meters, and tooltips pair visual styling with text labels and live-region announcements rather than relying solely on shape, colour, or position. |
| **2.1.1 Keyboard** | Supports | Full keyboard navigation across all built-in controls (`Tab`/`Shift+Tab`, `Enter`/`Space`, arrows/`Home`/`End`/`PageUp`/`PageDown` on radios, selects, sliders, and calendar grids; `F1` tooltips; `Delete`/`Ctrl+Z` on `SignaturePad`). |
| **2.1.2 No Keyboard Trap** | Supports | `FocusManager` uses start/end focus sentinels so `Tab` and `Shift+Tab` exit cleanly into surrounding host page elements, and `Esc` closes open dropdowns, calendars, tooltips, and pop-out dialogs. |
| **2.1.4 Character Key Shortcuts** | Supports | Single-key navigation applies only while composite popups/widgets hold focus (type-ahead search in `Select`, `A`/`P`/`T` in `DatePicker` popup). Global form shortcuts use `Tab` or `F1`. |
| **2.2.1 Timing Adjustable** | Supports (with host config) | `idleTimeoutMs` is configurable (`0` disables idle secret wipe). Exam timers (`pixiformui/exam`) expose remaining time via live announcements and allow application-defined durations. |
| **2.4.1 Bypass Blocks** | Not Applicable | Library component embedded inside host documents; forms expose `role="form"` landmark and headings for screen-reader landmark/heading navigation. |
| **2.4.3 Focus Order** | Supports | Sequential focus order matches visual field layout (`tabIndex` overrides supported per control). Multi-step and pop-out dialogs move focus to the active step or dialog container. |
| **2.5.1 Pointer Gestures** | Supports | `Slider` supports single-point click/drag and keyboard arrows; `HumanCheck` drag slider also supports keyboard arrow activation (`Space`/arrows); swipe gestures in `DatePicker` month view have click button (`‹`/`›`) and keyboard alternatives. |
| **2.5.2 Pointer Cancellation** | Supports | `bindTap()` activates buttons, checkboxes, radios, switches, and file pickers on `pointertap` (up event) and cancels when a touch becomes a page scroll (`gestureMoved`). |
| **2.5.3 Label in Name** | Supports | Visible control labels map directly to the accessible `aria-label` in `.pixiform-a11y`. |
| **3.2.1 On Focus** | Supports | Receiving focus never triggers navigation, form submission, or unexpected context switches. |
| **3.2.2 On Input** | Supports | Typing or toggling controls updates values locally unless `autoSubmit` is explicitly enabled on `OtpInput`. Conditional `showIf` visibility updates are reflected cleanly in layout and `.pixiform-a11y`. |
| **3.3.1 Error Identification** | Supports | Validation failures render visually with error text below the field, focus the first invalid field on submit, set `aria-invalid="true"`, link errors via `aria-errormessage`, and announce counts via `aria-live`. |
| **3.3.2 Labels or Instructions** | Supports | Built-in `label`, `helperText`, `info` (`ⓘ` tooltip readable via focus + `F1`), `required` indicators, and date/OTP format hints. |
| **4.1.2 Name, Role, Value** | Partially Supports | Names, roles (`textbox`, `checkbox`, `switch`, `radiogroup`, `combobox`, `slider`, `button`, `group`, `application`), and non-secret states (`aria-checked`, `aria-expanded`, `aria-valuenow`, `aria-valuetext`, `aria-required`, `aria-invalid`) are exposed. **Known architectural limitation:** by security design, text, password, and OTP values never enter the DOM, so assistive technology cannot read back typed characters inside text/password fields. |

---

## WCAG 2.2 Level AA Conformance Table

| Criteria | Conformance Level | Remarks & Explanations |
| --- | --- | --- |
| **1.3.4 Orientation** | Supports | Responsive `Row` breakpoints stack multi-column fields automatically on narrow viewports in both portrait and landscape orientations. |
| **1.3.5 Identify Input Purpose** | Supports (Opt-in) | Opt-in `autocomplete` tokens (`AutocompleteToken`, passed to `KeyboardProxy` when enabled per field in `mountPixiForm` / controls) allow browsers and password managers to identify username, email, and address purposes when configured. |
| **1.4.3 Contrast (Minimum)** | Supports | Built-in `lightTheme`, `darkTheme`, and `accentPalettes` are checked with `contrastRatio()` / `checkContrast()`; `prefers-contrast: more` applies darker borders and text via `increaseContrast()`. |
| **1.4.4 Resize Text** | Supports | Responds to browser zoom cleanly (up to 3× device pixel ratio) and supports runtime `a11y.textScale` (`0.75`–`2.0`) via `scaleTheme()`. |
| **1.4.10 Reflow** | Supports | Canvas automatically resizes to host width (`ResizeObserver`) and stacks `Row` columns below breakpoint widths with zero horizontal scrolling inside standard containers. |
| **1.4.11 Non-text Contrast** | Supports | Borders, checkbox/switch indicators, slider tracks/thumbs, and focus rings meet contrast requirements, and expand further under `prefers-contrast: more` and Windows High Contrast (`forced-colors: active`). |
| **1.4.12 Text Spacing** | Supports | Theme tokens expose configurable `lineHeight`, `labelGap`, `helperGap`, `paddingX`, and `paddingY`; text controls wrap helper and error text dynamically. |
| **1.4.13 Content on Hover or Focus** | Supports | `Tooltip` (`ⓘ` help icons) stays dismissible via `Esc`, toggleable via keyboard (`F1`), and does not obscure adjacent interactive targets unnecessarily. |
| **2.4.7 Focus Visible** | Supports | High-visibility focus ring (`focusRingWidth`, `focusRingOffset`, `colors.focusRing`) renders around focused controls on keyboard navigation and text fields. |
| **2.4.11 Focus Not Obscured (Minimum)** | Supports | Scrollable containers scroll focused fields into view cleanly, and `KeyboardProxy` tracks scroll position. |
| **2.5.7 Dragging Movements** | Supports | `Slider`, `DatePicker` swipe, `HumanCheck` slider, and `SignaturePad` each provide non-drag button/keyboard controls where applicable (`SignaturePad` draws freehand by nature and includes `Clear`/`Undo` buttons + keyboard shortcuts). |
| **2.5.8 Target Size (Minimum)** | Supports | Interactive controls default to ≥ 36–44 px heights (`controlHeight`, `buttonHeight`, hit-area padding on icons and action buttons). |
| **3.3.3 Error Suggestion** | Supports | Built-in rules and `PRESETS` provide specific corrective messages (e.g. minimum length, digit counts, country-specific phone digits, passkey errors). |
| **3.3.4 Error Prevention (Legal, Financial, Data)** | Supports | Cancelable `beforesubmit` event allows host applications to insert confirmation steps before submission; `Form` validates before dispatching requests and provides `idempotencyKey` support for safe retries. |
| **4.1.3 Status Messages** | Supports | Polite and assertive `aria-live` announcer communicates validation failures, Caps Lock warnings, step transitions, loading/reset states, and submission outcomes without moving focus. |

---

## Known Limitations & Guidance for Buyers

1. **No text-value read-back in screen readers**: Text fields (`TextInput`, `TextArea`, `PasswordInput`, `OtpInput`, `PhoneInput` number input) keep entered text in canvas/wipeable memory (`SecureBuffer` / `Secret`) rather than readable DOM values. Screen readers announce field labels, required states, instructions, and validation errors, but cannot read back entered characters. For non-sensitive forms where character echo or grammar extensions are mandatory, standard HTML inputs are recommended.
2. **`SignaturePad` freehand input**: Handwritten signing requires pointer, mouse, touch, or stylus input; `Clear` and `Undo` actions remain fully keyboard-accessible (`Delete`/`Backspace`, `Ctrl/⌘+Z`).
3. **Custom themes**: Applications supplying custom `Theme` colours or overrides should validate contrast using the exported `checkContrast(theme)` utility before shipping.

Questions or compliance inquiries: ravindra.suthar@me.com.
