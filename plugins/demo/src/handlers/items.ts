/**
 * Handlers: the only place the state changes.
 *
 * Every table gesture, form edit and command in ui.json emits an event; each
 * event lands here, updates the slice, and the shell re-renders.
 */
import { findItem, nextId, TAB_ID, VIEW_ID, type DemoEnv } from "../env";
import type { DemoItem, DemoState } from "../types";

export function registerItemHandlers(env: DemoEnv) {
  const { ctx, slice } = env;

  ctx.registerHandler("demo/board.open", () => {
    ctx.emit("shell/tab.open", {
      id: TAB_ID,
      title: ctx.i18n.t("tab.board"),
      viewId: VIEW_ID,
    });
  });

  ctx.registerHandler<{ label?: string }>("demo/item.add", ({ payload }) => {
    slice.set((prev: DemoState) => {
      const item: DemoItem = {
        id: nextId(prev),
        label: payload?.label ?? "",
        priority: "normal",
        done: false,
      };
      return { items: [...prev.items, item], selectedId: item.id };
    });
  });

  ctx.registerHandler<{ id?: string; ids?: string[] }>(
    "demo/item.remove",
    ({ payload }) => {
      const ids = new Set(payload?.ids ?? (payload?.id ? [payload.id] : []));
      if (ids.size === 0) return;
      slice.set((prev: DemoState) => ({
        ...prev,
        items: prev.items.filter((item) => !ids.has(item.id)),
        selectedId: prev.selectedId && ids.has(prev.selectedId) ? null : prev.selectedId,
      }));
    },
  );

  /** Table commit: one row, one or several changed cells. */
  ctx.registerHandler<{ id?: string; changes?: Partial<DemoItem> }>(
    "demo/item.update",
    ({ payload }) => {
      if (!payload?.id || !payload.changes) return;
      applyChanges(env, payload.id, payload.changes);
    },
  );

  /** Right-panel form: one field at a time. */
  ctx.registerHandler<{ key?: string; value?: unknown }>(
    "demo/item.property.set",
    ({ payload }) => {
      const id = slice.get().selectedId;
      if (!id || !payload?.key) return;
      applyChanges(env, id, { [payload.key]: payload.value } as Partial<DemoItem>);
    },
  );

  ctx.registerHandler<{ id?: string }>("demo/item.select", ({ payload }) => {
    slice.set({ selectedId: payload?.id ?? null });
  });

  function applyChanges(target: DemoEnv, id: string, changes: Partial<DemoItem>) {
    if (!findItem(target.slice.get(), id)) return;
    target.slice.set((prev: DemoState) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...changes } : item)),
    }));
  }
}
