import {
  createElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type RefObject,
} from 'react';
import { mountPixiForm, type PixiFormConfig, type PixiFormHandle, type ThemeInput } from './index';
import type { LoadState, PixiFormEventMap, PixiFormEventType, PixiFormListeners } from './events';
import { pixiformSkeleton } from './ssr';

/** Reactive event callbacks accepted by `<PixiForm>` and `usePixiForm()`. */
export interface PixiFormEventProps {
  /** Called once the form has mounted (StrictMode-safe). */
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

/** Props for the `<PixiForm>` React component. */
export interface PixiFormProps extends PixiFormEventProps {
  /** Form definition. Memoize with `useMemo` so unrelated re-renders do not rebuild the form. */
  config: PixiFormConfig;
  /** Theme preset, palette, or full Theme object. Updates live without rebuilding. */
  theme?: ThemeInput;
  /** Color mode override. Updates live without rebuilding. */
  mode?: 'light' | 'dark' | 'auto';
  /** Render a lightweight HTML skeleton placeholder during SSR (include `PIXIFORM_SKELETON_CSS`). */
  skeleton?: boolean;
  id?: string;
  className?: string;
  style?: CSSProperties;
}

/** Options for `usePixiForm()`. */
export interface UsePixiFormOptions extends PixiFormEventProps {
  theme?: ThemeInput;
  mode?: 'light' | 'dark' | 'auto';
}

/** Return value of `usePixiForm()`. */
export interface UsePixiFormResult {
  readonly ref: RefObject<HTMLDivElement | null>;
  readonly handle: PixiFormHandle | null;
  readonly ready: boolean;
  readonly state: LoadState;
}

const EVENT_PROP_MAP: ReadonlyArray<readonly [PixiFormEventType, keyof PixiFormEventProps]> = [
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
 * Mounts and manages a PixiFormUI instance on a React host `<div>`.
 *
 * - Safe under `<React.StrictMode>` double-mounting and async races.
 * - Destroys the form and wipes secrets automatically on unmount or `config` change.
 * - Applies `theme` / `mode` updates live without rebuilding the canvas.
 * - Keeps event callback props reactive without rebuilding the form.
 */
export function usePixiForm(config: PixiFormConfig, options: UsePixiFormOptions = {}): UsePixiFormResult {
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<PixiFormHandle | null>(null);
  const [handle, setHandle] = useState<PixiFormHandle | null>(null);
  const [state, setState] = useState<LoadState>(config.load && config.load !== 'eager' ? 'waiting' : 'loading');

  const latestRef = useRef(options);
  latestRef.current = options;
  const appliedThemeRef = useRef<{ theme: ThemeInput | undefined; mode: 'light' | 'dark' | 'auto' | undefined }>({
    theme: options.theme ?? config.theme,
    mode: options.mode ?? config.mode,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let mounted: PixiFormHandle | null = null;
    setState(config.load && config.load !== 'eager' ? 'waiting' : 'loading');

    const userOn = config.on;
    const mergedOn: PixiFormListeners = { ...userOn };

    for (const [event, prop] of EVENT_PROP_MAP) {
      const orig = userOn?.[event] as ((detail: unknown) => void) | undefined;
      mergedOn[event] = ((detail: unknown) => {
        if (event === 'load' && !cancelled) setState('ready');
        if (event === 'error' && !cancelled && (detail as PixiFormEventMap['error']).phase === 'load') setState('error');
        orig?.(detail);
        const cb = latestRef.current[prop] as ((detail: unknown) => void) | undefined;
        cb?.(detail);
      }) as never;
    }

    const origLoadStart = userOn?.loadstart;
    mergedOn.loadstart = (detail) => {
      if (!cancelled) setState('loading');
      origLoadStart?.(detail);
    };

    const origDestroy = userOn?.destroy;
    mergedOn.destroy = (detail) => {
      if (!cancelled) setState('destroyed');
      origDestroy?.(detail);
    };

    const initialTheme = latestRef.current.theme ?? config.theme;
    const initialMode = latestRef.current.mode ?? config.mode;
    appliedThemeRef.current = { theme: initialTheme, mode: initialMode };

    mountPixiForm(host, {
      ...config,
      theme: initialTheme,
      mode: initialMode,
      on: mergedOn,
    }).then(
      (h) => {
        if (cancelled) {
          h.destroy();
          return;
        }
        mounted = handleRef.current = h;
        setHandle(h);
        setState(h.state);
        latestRef.current.onReady?.(h);
      },
      () => {
        if (!cancelled) setState('error');
      },
    );

    return () => {
      cancelled = true;
      mounted?.destroy();
      mounted = null;
      handleRef.current = null;
      setHandle(null);
    };
  }, [config]);

  const { theme, mode } = options;
  useEffect(() => {
    if (!handle) return;
    const nextTheme = theme ?? config.theme;
    const nextMode = mode ?? config.mode;
    if (nextTheme === appliedThemeRef.current.theme && nextMode === appliedThemeRef.current.mode) return;
    appliedThemeRef.current = { theme: nextTheme, mode: nextMode };
    handle.setTheme(nextTheme ?? 'indigo', nextMode);
  }, [handle, theme, mode, config.theme, config.mode]);

  return {
    ref: hostRef,
    handle,
    ready: state === 'ready',
    state,
  };
}

/**
 * React wrapper for PixiFormUI.
 *
 * ```tsx
 * <PixiForm config={config} theme={accent} onReady={(h) => (handleRef.current = h)} />
 * ```
 */
export function PixiForm({ config, skeleton, id, className, style, ...options }: PixiFormProps): ReactElement {
  const { ref } = usePixiForm(config, options);
  const placeholder = useMemo(
    () => (skeleton ? { __html: pixiformSkeleton(config) } : undefined),
    [skeleton, config],
  );
  return createElement('div', {
    ref,
    id,
    className,
    style,
    dangerouslySetInnerHTML: placeholder,
    suppressHydrationWarning: true,
  });
}
