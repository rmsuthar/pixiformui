import { mountPixiForm, type PixiFormConfig, type PixiFormHandle, type ThemeInput } from './index';
import type { PixiFormEventMap, PixiFormEventType, PixiFormListeners } from './events';

/** Event callbacks accepted by the Svelte `use:pixiform` action. */
export interface PixiFormSvelteEventProps {
  /** Called once the form has mounted. */
  onReady?: (handle: PixiFormHandle) => void;
  onLoad?: (detail: PixiFormEventMap['load']) => void;
  onChange?: (detail: PixiFormEventMap['change']) => void;
  onDirty?: (detail: PixiFormEventMap['dirty']) => void;
  onFocus?: (detail: PixiFormEventMap['focus']) => void;
  onBlur?: (detail: PixiFormEventMap['blur']) => void;
  onValidate?: (detail: PixiFormEventMap['validate']) => void;
  onSuccess?: (detail: PixiFormEventMap['success']) => void;
  onFailure?: (detail: PixiFormEventMap['failure']) => void;
  onInvalid?: (detail: PixiFormEventMap['invalid']) => void;
  onBlocked?: (detail: PixiFormEventMap['blocked']) => void;
  onError?: (detail: PixiFormEventMap['error']) => void;
  onReset?: (detail: PixiFormEventMap['reset']) => void;
  onStep?: (detail: PixiFormEventMap['step']) => void;
}

/** Options passed to `use:pixiform={{ config, ... }}` in Svelte 4 or Svelte 5. */
export interface PixiFormActionOptions extends PixiFormSvelteEventProps {
  /** Form definition. Changing this reference rebuilds the form. */
  config: PixiFormConfig;
  /** Theme preset, palette, or full Theme object. Updates live without rebuilding. */
  theme?: ThemeInput;
  /** Color mode override. Updates live without rebuilding. */
  mode?: 'light' | 'dark' | 'auto';
}

/** Return value of the `pixiform` Svelte action (compatible with Svelte's `ActionReturn`). */
export interface PixiFormActionReturn {
  update: (options: PixiFormActionOptions) => void;
  destroy: () => void;
}

const EVENT_PROP_MAP: ReadonlyArray<readonly [PixiFormEventType, keyof PixiFormSvelteEventProps]> = [
  ['load', 'onLoad'],
  ['change', 'onChange'],
  ['dirty', 'onDirty'],
  ['focus', 'onFocus'],
  ['blur', 'onBlur'],
  ['validate', 'onValidate'],
  ['success', 'onSuccess'],
  ['failure', 'onFailure'],
  ['invalid', 'onInvalid'],
  ['blocked', 'onBlocked'],
  ['error', 'onError'],
  ['reset', 'onReset'],
  ['step', 'onStep'],
];

/**
 * Svelte action (`use:pixiform`) that mounts and manages a PixiFormUI instance on a host element.
 *
 * - Compatible with both Svelte 4 and Svelte 5 (zero runtime dependency on `svelte`).
 * - Destroys the form and wipes secrets automatically on unmount or `config` change.
 * - Applies `theme` / `mode` updates live without rebuilding the canvas.
 * - Keeps event callbacks reactive without rebuilding the form.
 */
export function pixiform(node: HTMLElement, options: PixiFormActionOptions): PixiFormActionReturn {
  let current = options;
  let mounted: PixiFormHandle | null = null;
  let mountToken = 0;
  let currentConfig = options.config;
  let appliedTheme: ThemeInput | undefined = options.theme ?? options.config.theme;
  let appliedMode: 'light' | 'dark' | 'auto' | undefined = options.mode ?? options.config.mode;

  const teardown = () => {
    mountToken++;
    if (mounted) {
      mounted.destroy();
      mounted = null;
    }
  };

  const mountCurrent = (opts: PixiFormActionOptions) => {
    teardown();
    const token = mountToken;
    currentConfig = opts.config;
    const userOn = opts.config.on;
    const mergedOn: PixiFormListeners = { ...userOn };

    for (const [event, prop] of EVENT_PROP_MAP) {
      const orig = userOn?.[event] as ((detail: unknown) => void) | undefined;
      mergedOn[event] = ((detail: unknown) => {
        orig?.(detail);
        const cb = current[prop] as ((detail: unknown) => void) | undefined;
        cb?.(detail);
      }) as never;
    }

    const initialTheme = opts.theme ?? opts.config.theme;
    const initialMode = opts.mode ?? opts.config.mode;
    appliedTheme = initialTheme;
    appliedMode = initialMode;

    mountPixiForm(node, {
      ...opts.config,
      theme: initialTheme,
      mode: initialMode,
      on: mergedOn,
    }).then(
      (h) => {
        if (token !== mountToken) {
          h.destroy();
          return;
        }
        mounted = h;
        current.onReady?.(h);
      },
      (err) => {
        if (token !== mountToken) return;
        const errorDetail = { phase: 'load' as const, error: err };
        (userOn?.error as ((detail: unknown) => void) | undefined)?.(errorDetail);
        current.onError?.(errorDetail);
      },
    );
  };

  mountCurrent(options);

  return {
    update(next: PixiFormActionOptions) {
      current = next;
      if (next.config !== currentConfig) {
        mountCurrent(next);
        return;
      }
      const nextTheme = next.theme ?? next.config.theme;
      const nextMode = next.mode ?? next.config.mode;
      if (mounted && (nextTheme !== appliedTheme || nextMode !== appliedMode)) {
        appliedTheme = nextTheme;
        appliedMode = nextMode;
        mounted.setTheme(nextTheme ?? 'indigo', nextMode);
      }
    },
    destroy() {
      teardown();
    },
  };
}
