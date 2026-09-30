/**
 * Automatic JSX runtime backed by the host's React (see ./react.ts).
 * The shell's plugin builder rewrites "react/jsx-runtime" to this file.
 */
import { Fragment, getReact } from "./react";

type Props = Record<string, unknown> & { children?: unknown };

function create(type: unknown, props: Props | null, key?: unknown): unknown {
  const react = getReact();
  const { children, ...rest } = props ?? {};
  if (key !== undefined) (rest as Record<string, unknown>)["key"] = key;
  const resolved = type === Fragment ? react.Fragment : type;
  const create = react.createElement as unknown as (...args: unknown[]) => unknown;
  if (children === undefined) return create(resolved, rest);
  return Array.isArray(children)
    ? create(resolved, rest, ...children)
    : create(resolved, rest, children);
}

export const jsx = create;
export const jsxs = create;
export const jsxDEV = create;
export { Fragment };
