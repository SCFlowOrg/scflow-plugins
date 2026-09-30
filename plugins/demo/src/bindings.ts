/**
 * What ui.json cannot express: the reactive bindings it references by name —
 * table rows, list items, form values and plain values.
 */
import { findItem, type DemoEnv } from "./env";
import type { DemoState } from "./types";

export function defineBindings(env: DemoEnv) {
  const { ctx, slice } = env;
  const { valueFrom } = ctx.states;

  ctx.ui.define({
    slice: slice as never,
    values: {
      openCount: valueFrom(slice, (state: DemoState) =>
        state.items.filter((item) => !item.done).length,
      ),
      selectedItem: valueFrom(slice, (state: DemoState) =>
        findItem(state, state.selectedId),
      ),
      selectedItemId: valueFrom(slice, (state: DemoState) => state.selectedId),
    },
    tables: {
      itemRows: valueFrom(slice, (state: DemoState) =>
        state.items.map((item) => ({ ...item })),
      ),
    },
    items: {
      itemList: valueFrom(slice, (state: DemoState) =>
        state.items.map((item) => ({ id: item.id, label: item.label })),
      ),
    },
  });
}
