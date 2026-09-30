/**
 * React, borrowed from the host.
 *
 * A runtime plugin must never bundle its own copy of React: two React
 * instances in the same page break hooks. The shell's plugin builder
 * (`bun run plugin:build <name>`) rewrites every `import … from "react"` —
 * including the ones inside dependencies like lucide-react — to this module,
 * which forwards to the React the shell hands over in `ctx.react`.
 *
 * Careful: some libraries call React at *module load* time (lucide-react calls
 * `forwardRef` while it is being imported), which happens before `setup()`.
 * Those few APIs are therefore resolved lazily, on first render.
 */
import type * as ReactNS from "react";

let impl: typeof ReactNS | undefined;

export function setReact(react: typeof ReactNS): void {
  impl = react;
}

export function getReact(): typeof ReactNS {
  if (!impl) {
    throw new Error("plugin: React is not available yet (setup() not run)");
  }
  return impl;
}

/** Our own Fragment token; `createElement` swaps it for the host's. */
export const Fragment = Symbol.for("host-plugin.Fragment") as unknown as ReactNS.ExoticComponent;

type AnyFn = (...args: never[]) => unknown;
type Props = Record<string, unknown>;

/** Hooks and other call-time APIs: safe to forward on each call. */
function forward<K extends keyof typeof ReactNS>(key: K): (typeof ReactNS)[K] {
  return ((...args: never[]) =>
    (getReact()[key] as unknown as AnyFn)(...args)) as unknown as (typeof ReactNS)[K];
}

export const createElement = ((type: unknown, ...rest: never[]) =>
  (getReact().createElement as unknown as AnyFn)(
    (type === Fragment ? getReact().Fragment : type) as never,
    ...rest,
  )) as unknown as typeof ReactNS.createElement;

/**
 * Load-time API: returns a plain function component. In React 19 `ref` is a
 * normal prop, so the render function still receives it.
 */
export const forwardRef = ((render: (props: Props, ref: unknown) => unknown) => {
  const Component = (props: Props) => render(props, props["ref"] ?? null);
  Component.displayName = "ForwardRef";
  return Component;
}) as unknown as typeof ReactNS.forwardRef;

/** Load-time API: the real context is created on first use. */
export const createContext = ((defaultValue: unknown) => {
  let real: unknown;
  const resolve = () => (real ??= getReact().createContext(defaultValue));
  const holder = { __lazyContext: resolve } as Record<string, unknown>;
  for (const key of ["Provider", "Consumer", "displayName"]) {
    Object.defineProperty(holder, key, {
      get: () => (resolve() as Record<string, unknown>)[key],
      configurable: true,
    });
  }
  return holder;
}) as unknown as typeof ReactNS.createContext;

export const useContext = ((context: unknown) => {
  const lazy = (context as { __lazyContext?: () => unknown } | null)?.__lazyContext;
  return (getReact().useContext as unknown as AnyFn)((lazy ? lazy() : context) as never);
}) as unknown as typeof ReactNS.useContext;

/** Memoisation is a pure optimisation; skipping it keeps this bridge simple. */
export const memo = ((component: unknown) => component) as unknown as typeof ReactNS.memo;

export const cloneElement = forward("cloneElement");
export const isValidElement = forward("isValidElement");
export const useState = forward("useState");
export const useReducer = forward("useReducer");
export const useEffect = forward("useEffect");
export const useLayoutEffect = forward("useLayoutEffect");
export const useMemo = forward("useMemo");
export const useCallback = forward("useCallback");
export const useRef = forward("useRef");
export const useId = forward("useId");
export const useSyncExternalStore = forward("useSyncExternalStore");

/** For dependencies written as `import React from "react"`. */
const proxy = new Proxy(
  {},
  {
    get(_target, property) {
      if (property === "Fragment") return getReact().Fragment;
      if (property === "createElement") return createElement;
      if (property === "forwardRef") return forwardRef;
      if (property === "createContext") return createContext;
      if (property === "useContext") return useContext;
      return (getReact() as unknown as Record<string, unknown>)[property as string];
    },
  },
);

export default proxy as unknown as typeof ReactNS;
