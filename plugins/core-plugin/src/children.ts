/**
 * Owned sub-items in the shared properties panel.
 *
 * For every owner relation (`owner: true`) of a registered schema, core-plugin
 * defines a table source `core-plugin:children__<child>__<key>` and the events
 * `core-plugin/children.<child>.<key>.create|update|delete`. The parent is the
 * selected instance of the form (`context.selection.ids[0]`, document in
 * `context.selection.context.docId`). gen:tables embeds these as `type: "table"`
 * fields in the parent's propertyForm.
 */
import type { PluginContext, TableDataProvider, TableRow } from "@app/kernel/plugin-api";
import type { createCoreRuntime } from "@scfloworg/core-plugin-core";

type Runtime = ReturnType<typeof createCoreRuntime>;
type Row = Record<string, unknown>;

export const childTableId = (child: string, key: string) => `children__${child}__${key}`;
export const childEvent = (child: string, key: string, op: "create" | "update" | "delete") => `core-plugin/children.${child}.${key}.${op}`;

export function registerChildTables(
  ctx: PluginContext,
  runtime: Runtime,
  baseTables: Record<string, TableDataProvider>,
  helpers: {
    defaultsFor(schema: string): Row;
    createInput(schema: string, values: Row | undefined): Row;
    updateProperty(locator: string, schema: string, id: string, key: string, value: unknown): Promise<void>;
  },
) {
  const tables: Record<string, TableDataProvider> = { ...baseTables };
  const done = new Set<string>();
  ctx.ui.define({ tables: { ...tables } });

  /** The form's parent: `{ docId, parentId }` from the selection carried by the context. */
  const parentOf = (context: unknown): { docId: string; parentId: string } | null => {
    const c = (context ?? {}) as Row & { selection?: { ids?: string[]; context?: Row }; context?: Row };
    const sel = c.selection ?? (c.context as { selection?: { ids?: string[]; context?: Row } } | undefined)?.selection;
    const docId = sel?.context?.docId;
    const ids = sel?.ids ?? [];
    if (typeof docId !== "string" || !runtime.isOpen(docId) || ids.length !== 1) return null;
    return { docId, parentId: ids[0]! };
  };
  const run = (docId: string, command: unknown) => runtime.mcl.runCommand(runtime.locatorOf(docId), command as never);

  function add(child: string, key: string) {
    const id = childTableId(child, key);
    if (done.has(id)) return;
    done.add(id);
    tables[id] = {
      async getRows(request, context) {
        const p = parentOf(context);
        if (!p) return { rows: [], total: 0 };
        let rows: TableRow[] = [];
        for (let i = 0; i < 10; i++) {
          try {
            rows = [...(await run(p.docId, { kind: "query", schema: child, filters: { [key]: p.parentId } })).after] as TableRow[];
            break;
          } catch {
            // Refused while a shell transaction is prepared: retry shortly.
            await new Promise((r) => setTimeout(r, 50));
          }
        }
        return { rows: rows.slice(request.offset, request.offset + request.limit), total: rows.length };
      },
      subscribe: (listener) => runtime.onChange(null, () => listener()),
    };
    type P = { context?: Row; values?: Row; rowId?: string; rowIds?: string[]; key?: string; value?: unknown };
    ctx.registerHandler<P>(childEvent(child, key, "create"), async ({ payload }) => {
      const p = parentOf(payload?.context ?? payload);
      if (!p) return;
      await run(p.docId, { kind: "create", schema: child, input: { ...helpers.createInput(child, payload?.values as never), [key]: p.parentId } });
    });
    ctx.registerHandler<P>(childEvent(child, key, "update"), async ({ payload }) => {
      const p = parentOf(payload?.context ?? payload);
      if (!p || !payload?.rowId || !payload.key || payload.key === key) return;
      await helpers.updateProperty(runtime.locatorOf(p.docId), child, payload.rowId, payload.key, payload.value);
    });
    ctx.registerHandler<P>(childEvent(child, key, "delete"), async ({ payload }) => {
      const p = parentOf(payload?.context ?? payload);
      const ids = payload?.rowIds ?? [];
      if (!p || ids.length === 0) return;
      await run(p.docId, { kind: "delete", schema: child, filters: { or: ids.map((i) => ({ id: i })) } });
    });
  }

  /** Register the owner relations of freshly registered schemas. */
  function track(schemas: Row[]) {
    const before = done.size;
    for (const s of schemas) {
      const props = (s.properties ?? []) as Row[];
      if (props.some((p) => p.extension === true)) continue;
      for (const p of props) {
        if (p.owner === true && typeof p.inverse_name === "string" && p.inverse_is_array) add(String(s.name), String(p.name));
      }
    }
    if (done.size !== before) ctx.ui.define({ tables: { ...tables } });
  }

  return { track };
}
