/**
 * Minimal ambient type surface for the optional `react` peer dependency, used only
 * when `react` is not installed in the root workspace (e.g. root typecheck / CI).
 * Not emitted into `dist-lib/types/`.
 */
export type CSSProperties = Record<string, string | number | undefined>;
export type ReactElement = unknown;
export interface RefObject<T> {
  readonly current: T;
}
export interface MutableRefObject<T> {
  current: T;
}

export function createElement(
  type: string,
  props?: Record<string, unknown> | null,
  ...children: unknown[]
): ReactElement;

export function useRef<T>(initialValue: T): MutableRefObject<T>;
export function useRef<T>(initialValue: T | null): RefObject<T | null>;

export function useState<S>(
  initialState: S | (() => S),
): [S, (value: S | ((prev: S) => S)) => void];

export function useEffect(
  effect: () => void | (() => void),
  deps?: readonly unknown[],
): void;

export function useMemo<T>(
  factory: () => T,
  deps: readonly unknown[],
): T;
