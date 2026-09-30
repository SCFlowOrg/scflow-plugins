/**
 * Shared environment of the plugin: the toolkit handed over at setup, plus the
 * helpers both the bindings and the handlers need.
 *
 * Keeping this in its own module is the convention of the framework: session
 * state lives in exactly one place, and handlers stay small.
 */
import type { PluginContext, SliceHandle } from "@app/kernel/plugin-api";
import type { DemoItem, DemoState } from "./types";

export interface DemoEnv {
  ctx: PluginContext;
  slice: SliceHandle<DemoState>;
}

export const VIEW_ID = "demo:board";
export const TAB_ID = "demo:board";

export function findItem(state: DemoState, id: string | null): DemoItem | null {
  if (!id) return null;
  return state.items.find((item) => item.id === id) ?? null;
}

let counter = 0;

export function nextId(state: DemoState): string {
  counter += 1;
  return `item-${state.items.length + 1}-${counter}`;
}
