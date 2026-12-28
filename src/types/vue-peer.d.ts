/**
 * Minimal ambient type surface for the optional `vue` peer dependency, used only
 * when `vue` is not installed in the root workspace (e.g. root typecheck / CI).
 * Not emitted into `dist-lib/types/`.
 */
export interface Ref<T = unknown> {
  value: T;
}
export interface ShallowRef<T = unknown> {
  value: T;
}
export interface ComputedRef<T = unknown> {
  readonly value: T;
}
export type MaybeRefOrGetter<T = unknown> = T | Ref<T> | (() => T);
export type WatchStopHandle = () => void;

export function ref<T>(value: T): Ref<T>;
export function ref<T = undefined>(): Ref<T | undefined>;
export function shallowRef<T>(value: T): ShallowRef<T>;
export function shallowRef<T = undefined>(): ShallowRef<T | undefined>;
export function computed<T>(getter: () => T): ComputedRef<T>;
export function watch<T>(
  source: (() => T) | readonly unknown[],
  cb: (value: T, oldValue: T) => void,
  options?: { immediate?: boolean; flush?: 'pre' | 'post' | 'sync' },
): WatchStopHandle;
export function onMounted(hook: () => void): void;
export function onBeforeUnmount(hook: () => void): void;
export function h(
  type: string,
  props?: Record<string, unknown> | null,
  children?: unknown,
): unknown;
export function defineComponent<Props = Record<string, unknown>>(options: {
  name?: string;
  props?: Record<string, unknown>;
  emits?: readonly string[];
  setup: (
    props: Props,
    ctx: { emit: (event: string, ...args: unknown[]) => void },
  ) => () => unknown;
}): unknown;
