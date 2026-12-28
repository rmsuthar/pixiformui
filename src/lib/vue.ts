import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from 'vue';
import { mountPixiForm, type PixiFormConfig, type PixiFormHandle, type ThemeInput } from './index';
import type { LoadState, PixiFormEventMap, PixiFormEventType, PixiFormListeners } from './events';
import { pixiformSkeleton } from './ssr';

/** Reactive event callbacks accepted by `usePixiForm()` and `<PixiForm>`. */
export interface PixiFormVueEventProps {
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

/** Props for the `<PixiForm>` Vue component. */
export interface PixiFormVueProps extends PixiFormVueEventProps {
  /** Form definition. Changing this reference rebuilds the form. */
  config: PixiFormConfig;
  /** Theme preset, palette, or full Theme object. Updates live without rebuilding. */
  theme?: ThemeInput;
  /** Color mode override. Updates live without rebuilding. */
  mode?: 'light' | 'dark' | 'auto';
  /** Render a lightweight HTML skeleton placeholder during SSR (include `PIXIFORM_SKELETON_CSS`). */
  skeleton?: boolean;
  id?: string;
}

/** Options for `usePixiForm()`. */
export interface UsePixiFormVueOptions extends PixiFormVueEventProps {
  theme?: MaybeRefOrGetter<ThemeInput | undefined>;
  mode?: MaybeRefOrGetter<'light' | 'dark' | 'auto' | undefined>;
}

/** Return value of `usePixiForm()`. */
export interface UsePixiFormVueResult {
  readonly hostRef: Ref<HTMLDivElement | null>;
  readonly handle: ShallowRef<PixiFormHandle | null>;
  readonly ready: ComputedRef<boolean>;
  readonly state: Ref<LoadState>;
}

const EVENT_PROP_MAP: ReadonlyArray<readonly [PixiFormEventType, keyof PixiFormVueEventProps]> = [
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

function unwrap<T>(source: MaybeRefOrGetter<T>): T {
  if (typeof source === 'function') return (source as () => T)();
  if (source !== null && typeof source === 'object' && 'value' in source) return (source as Ref<T>).value;
  return source;
}

/**
 * Vue 3 composable that mounts and manages a PixiFormUI instance on a template `ref`.
 *
 * - Destroys the form and wipes secrets automatically on unmount or `config` change.
 * - Applies `theme` / `mode` updates live without rebuilding the canvas.
 * - Keeps event callbacks reactive without rebuilding the form.
 */
export function usePixiForm(
  config: MaybeRefOrGetter<PixiFormConfig>,
  options: UsePixiFormVueOptions = {},
): UsePixiFormVueResult {
  const hostRef = ref<HTMLDivElement | null>(null);
  const handle = shallowRef<PixiFormHandle | null>(null);
  const initialCfg = unwrap(config);
  const state = ref<LoadState>(initialCfg.load && initialCfg.load !== 'eager' ? 'waiting' : 'loading');
  const ready = computed(() => state.value === 'ready');

  let mounted: PixiFormHandle | null = null;
  let mountToken = 0;
  let isMounted = false;
  let appliedTheme: ThemeInput | undefined = unwrap(options.theme) ?? initialCfg.theme;
  let appliedMode: 'light' | 'dark' | 'auto' | undefined = unwrap(options.mode) ?? initialCfg.mode;

  const teardown = () => {
    mountToken++;
    if (mounted) {
      mounted.destroy();
      mounted = null;
      handle.value = null;
    }
  };

  const mountCurrent = () => {
    const host = hostRef.value;
    if (!host) return;
    teardown();
    const token = mountToken;
    const cfg = unwrap(config);
    state.value = cfg.load && cfg.load !== 'eager' ? 'waiting' : 'loading';

    const userOn = cfg.on;
    const mergedOn: PixiFormListeners = { ...userOn };

    for (const [event, prop] of EVENT_PROP_MAP) {
      const orig = userOn?.[event] as ((detail: unknown) => void) | undefined;
      mergedOn[event] = ((detail: unknown) => {
        if (token === mountToken) {
          if (event === 'load') state.value = 'ready';
          if (event === 'error' && (detail as PixiFormEventMap['error']).phase === 'load') state.value = 'error';
        }
        orig?.(detail);
        const cb = options[prop] as ((detail: unknown) => void) | undefined;
        cb?.(detail);
      }) as never;
    }

    const origLoadStart = userOn?.loadstart;
    mergedOn.loadstart = (detail) => {
      if (token === mountToken) state.value = 'loading';
      origLoadStart?.(detail);
    };

    const origDestroy = userOn?.destroy;
    mergedOn.destroy = (detail) => {
      if (token === mountToken) state.value = 'destroyed';
      origDestroy?.(detail);
    };

    const initialTheme = unwrap(options.theme) ?? cfg.theme;
    const initialMode = unwrap(options.mode) ?? cfg.mode;
    appliedTheme = initialTheme;
    appliedMode = initialMode;

    mountPixiForm(host, {
      ...cfg,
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
        handle.value = h;
        state.value = h.state;
        options.onReady?.(h);
      },
      (err) => {
        if (token !== mountToken) return;
        state.value = 'error';
        const errorDetail = { phase: 'load' as const, error: err };
        (userOn?.error as ((detail: unknown) => void) | undefined)?.(errorDetail);
        options.onError?.(errorDetail);
      },
    );
  };

  onMounted(() => {
    isMounted = true;
    mountCurrent();
  });

  watch(
    () => unwrap(config),
    () => {
      if (isMounted) mountCurrent();
    },
  );

  watch(
    () => [unwrap(options.theme) ?? unwrap(config).theme, unwrap(options.mode) ?? unwrap(config).mode] as const,
    ([nextTheme, nextMode]) => {
      if (!mounted) return;
      if (nextTheme === appliedTheme && nextMode === appliedMode) return;
      appliedTheme = nextTheme;
      appliedMode = nextMode;
      mounted.setTheme(nextTheme ?? 'indigo', nextMode);
    },
  );

  onBeforeUnmount(() => {
    isMounted = false;
    teardown();
  });

  return { hostRef, handle, ready, state };
}

/**
 * Vue 3 component wrapping `mountPixiForm`.
 * Supports `@ready`, `@load`, `@change`, `@dirty`, `@focus`, `@blur`, `@validate`,
 * `@success`, `@failure`, `@invalid`, `@blocked`, `@error`, `@reset`, and `@step` events.
 */
export const PixiForm = defineComponent<PixiFormVueProps>({
  name: 'PixiForm',
  props: {
    config: { type: Object, required: true },
    theme: { type: [String, Object], required: false },
    mode: { type: String, required: false },
    skeleton: { type: Boolean, required: false },
    id: { type: String, required: false },
  },
  emits: ['ready', 'load', 'change', 'dirty', 'focus', 'blur', 'validate', 'success', 'failure', 'invalid', 'blocked', 'error', 'reset', 'step'],
  setup(props, { emit }) {
    const forward = (event: string) => (detail: unknown) => emit(event, detail);
    const { hostRef } = usePixiForm(() => props.config, {
      theme: () => props.theme,
      mode: () => props.mode,
      onReady: forward('ready'),
      onLoad: forward('load'),
      onChange: forward('change'),
      onDirty: forward('dirty'),
      onFocus: forward('focus'),
      onBlur: forward('blur'),
      onValidate: forward('validate'),
      onSuccess: forward('success'),
      onFailure: forward('failure'),
      onInvalid: forward('invalid'),
      onBlocked: forward('blocked'),
      onError: forward('error'),
      onReset: forward('reset'),
      onStep: forward('step'),
    });

    return () => {
      if (props.skeleton && typeof document === 'undefined') {
        return h('div', {
          id: props.id,
          class: 'pixiform-ssr',
          innerHTML: pixiformSkeleton(props.config),
        });
      }
      return h('div', { ref: hostRef, id: props.id });
    };
  },
});
