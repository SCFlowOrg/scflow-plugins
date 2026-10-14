/**
 * Generic property panels for business schemas.
 *
 * - `core-plugin/row.select` records the selected instance `{ docId, schema, id }`
 *   (emitted by generated tables).
 * - Bindings `core-plugin:selectedId`, `core-plugin:selected:<schema>` and
 *   `core-plugin:singleton:<schema>` feed right-panel forms.
 * - `core-plugin/property.set` commits one field through MCL `update` inside the
 *   document session (validation, dirty flag and undo / redo for free).
 * - Singleton schemas (`singleton: true`) are seeded when a document is created.
 *
 * MCL is async while bindings are sync: values are cached and refreshed on
 * every dataset change, selection change and active-document change.
 */
import type { PluginContext, ValueSource } from "@app/kernel/plugin-api";
import type { createCoreRuntime } from "@scfloworg/core-plugin-core";

type Runtime = ReturnType<typeof createCoreRuntime>;
type Row = Record<string, unknown>;

interface Selection {
  docId: string;
  schema: string;
  id: string;
}

interface Readable<T> {
  get(): T;
  subscribe(listener: () => void): () => void;
}

export function registerProperties(
  ctx: PluginContext,
  runtime: Runtime,
  docsModel: Readable<{ activeDocId: string | null }>,
) {
  /** pluginId -> singleton schema names (from registerSchemas). */
  const singletonsByPlugin = new Map<string, string[]>();
  const allSchemas = new Set<string>();
  let selection: Selection | null = null;
  const cache = new Map<string, Row | null>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  const activeDocId = () => {
    const id = docsModel.get().activeDocId;
    return id && runtime.isOpen(id) ? id : null;
  };
  const query = async (docId: string, schema: string, filters?: Row): Promise<Row[]> => {
    const result = await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema, ...(filters ? { filters } : {}) } as never);
    return [...(result.after as Row[])];
  };

  let generation = 0;
  const refresh = async () => {
    const gen = ++generation;
    const docId = activeDocId();
    const next = new Map<string, Row | null>();
    if (docId) {
      const singletons = [...singletonsByPlugin.values()].flat();
      for (const schema of singletons) {
        try {
          next.set(`singleton:${schema}`, (await query(docId, schema))[0] ?? null);
        } catch {
          next.set(`singleton:${schema}`, null);
        }
      }
      if (selection && selection.docId === docId) {
        try {
          const row = (await query(docId, selection.schema, { id: selection.id }))[0] ?? null;
          next.set(`selected:${selection.schema}`, row);
          if (!row) selection = null;
        } catch {
          selection = null;
        }
      }
    }
    if (gen !== generation) return;
    cache.clear();
    next.forEach((v, k) => cache.set(k, v));
    notify();
  };
  runtime.onChange(null, () => void refresh());
  docsModel.subscribe(() => void refresh());

  const source = <V>(get: () => V): ValueSource<V> => ({
    get,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });

  const values: Record<string, ValueSource<unknown>> = {
    selectedId: source(() => (selection && selection.docId === activeDocId() ? selection.id : null)),
  };
  const defineFor = (schema: string, singleton: boolean) => {
    const key = singleton ? `singleton:${schema}` : `selected:${schema}`;
    if (values[key]) return;
    values[key] = source(() => cache.get(key) ?? null);
    ctx.ui.define({ values: { [key]: values[key] } });
  };
  ctx.ui.define({ values: { selectedId: values.selectedId } });

  /** Track schemas so their bindings exist before the declaring plugin loads its ui.json. */
  function trackSchemas(pluginId: string, schemas: Row[]) {
    const singles: string[] = [];
    for (const s of schemas) {
      const name = String(s.name ?? "");
      if (!name) continue;
      allSchemas.add(name);
      if (s.singleton === true) singles.push(name);
      defineFor(name, s.singleton === true);
    }
    singletonsByPlugin.set(pluginId, singles);
    void refresh();
  }

  /** Seed the singletons of `pluginId` in a fresh document. */
  async function seedSingletons(pluginId: string | undefined, locator: string) {
    const names = pluginId ? singletonsByPlugin.get(pluginId) ?? [] : [];
    for (const schema of names) {
      const existing = await runtime.mcl.runCommand(locator, { kind: "query", schema } as never);
      if ((existing.after as Row[]).length > 0) continue;
      await runtime.mcl.runCommand(locator, { kind: "create", schema, input: { name: "main" } } as never);
    }
  }

  type SelectPayload = { rowId?: string; id?: string; schema?: string; context?: Row & { params?: Row } };
  ctx.registerHandler<SelectPayload>("core-plugin/row.select", ({ payload }) => {
    const c = payload?.context ?? {};
    const docId = [c.params?.docId, c.docId, activeDocId()].find((d) => typeof d === "string" && runtime.isOpen(d)) as string | undefined;
    const schema = payload?.schema ?? (typeof c.viewId === "string" ? c.viewId : undefined);
    const id = payload?.rowId ?? payload?.id;
    selection = docId && schema && id ? { docId, schema, id } : null;
    notify();
    void refresh();
  });

  type PropertyPayload = { key?: string; value?: unknown; schema?: string; context?: Row };
  ctx.registerHandler<PropertyPayload>("core-plugin/property.set", async ({ payload }) => {
    const docId = activeDocId();
    if (!docId || !payload?.key) return;
    // The form's values binding tells us the target: the panel context carries no schema,
    // so the schema is given in the payload or resolved from the panel id convention.
    const panelId = String((payload.context as Row | undefined)?.panelId ?? "");
    const schema = payload.schema ?? schemaFromPanel(panelId) ?? selection?.schema;
    if (!schema) return;
    const locator = runtime.locatorOf(docId);
    const isSingleton = [...singletonsByPlugin.values()].some((l) => l.includes(schema));
    let id: unknown;
    if (isSingleton) {
      id = (await query(docId, schema))[0]?.id;
    } else if (selection && selection.docId === docId && selection.schema === schema) {
      id = selection.id;
    }
    if (!id) return;
    await runtime.mcl.runCommand(locator, { kind: "update", schema, filters: { id }, input: { [payload.key]: payload.value } } as never);
  });

  /** Generated panels are named `<schema>_properties` (namespaced `<plugin>.<schema>_properties`). */
  function schemaFromPanel(panelId: string): string | undefined {
    const m = /(?:^|\.)([^.]+)_properties$/.exec(panelId);
    return m && allSchemas.has(m[1]) ? m[1] : undefined;
  }

  return { trackSchemas, seedSingletons };
}
