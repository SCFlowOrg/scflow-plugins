/**
 * Generic property panels for business schemas.
 *
 * - `core-plugin/row.select` records the selected instance `{ docId, schema, id }`
 *   (emitted by generated tables).
 * - Bindings `core-plugin:selectedId`, `core-plugin:selected_<schema>` and
 *   `core-plugin:singleton_<schema>` feed right-panel forms.
 * - `core-plugin/<schema>.property.set` commits one field through a model action
 *   (crud.ts): the domain action when it covers the field, else the generic record update.
 * - Singleton schemas (`singleton: true`) are seeded when a document is created.
 *
 * MCL is async while bindings are sync: values are cached and refreshed on
 * every dataset change, selection change and active-document change.
 */
import type { PluginContext, ValueSource } from "@app/kernel/plugin-api";
import type { createCoreRuntime } from "@scfloworg/core-plugin-core";
import { effectiveSchemas } from "../../../scripts/schema-properties";
import type { CrudWriter } from "./crud";

type Runtime = ReturnType<typeof createCoreRuntime>;
type Row = Record<string, unknown>;

interface Selection {
  docId: string;
  schema: string;
  id: string;
}

interface SchemaDef {
  name: string;
  singleton?: boolean;
  extends?: string;
  properties?: Row[];
}

const LOCALIZED_TYPES = new Set(["localized_string", "localized_markdown"]);
const BASE_SCALARS = new Set(["string", "number", "integer", "boolean"]);
/** Seed language for required localized properties (`min_length` on the map = at least one entry). */
const SEED_LANGUAGE = "en";

export type SchemaInput = Row[] | { schemas?: Row[]; scalar_types?: Row[] };

interface Readable<T> {
  get(): T;
  subscribe(listener: () => void): () => void;
}

export function registerProperties(
  ctx: PluginContext,
  runtime: Runtime,
  docsModel: Readable<{ activeDocId: string | null }>,
  writer: { current: CrudWriter | null },
) {
  /** pluginId -> singleton schema names (from registerSchemas). */
  const singletonsByPlugin = new Map<string, string[]>();
  const schemaDefs = new Map<string, SchemaDef>();
  const authoredDefs = new Map<string, SchemaDef>();
  const scalarExtends = new Map<string, string>();
  const scalarEnums = new Map<string, string[]>();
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
          next.set(`singleton_${schema}`, (await query(docId, schema))[0] ?? null);
        } catch {
          next.set(`singleton_${schema}`, null);
        }
      }
      if (selection && selection.docId === docId) {
        try {
          const row = (await query(docId, selection.schema, { id: selection.id }))[0] ?? null;
          next.set(`selected_${selection.schema}`, row);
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

  const source = <V>(get: (context?: unknown) => V): ValueSource<V> => ({
    get: get as never,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });

  const selectedId = source(() => (selection && selection.docId === activeDocId() ? selection.id : null));
  const values: Record<string, ValueSource<unknown>> = { selectedId };
  const defineFor = (schema: string, singleton: boolean) => {
    const key = singleton ? `singleton_${schema}` : `selected_${schema}`;
    if (values[key]) return;
    const binding = source(() => cache.get(key) ?? null);
    values[key] = binding;
    // Re-define the whole set: a define call may replace earlier values bindings.
    ctx.ui.define({ values: { ...values } });
  };
  ctx.ui.define({ values: { selectedId } });

  /** Track schemas so their bindings exist before the declaring plugin loads its ui.json. */
  function trackSchemas(pluginId: string, input: SchemaInput) {
    const pkg = Array.isArray(input) ? { schemas: input } : input;
    for (const s of pkg.scalar_types ?? []) {
      const name = String(s.name ?? "");
      if (name && typeof s.extends === "string") scalarExtends.set(name, s.extends);
      if (name && Array.isArray(s.enum)) scalarEnums.set(name, (s.enum as unknown[]).map(String));
    }
    const schemas = (pkg.schemas ?? []) as unknown as SchemaDef[];
    const singles: string[] = [];
    for (const s of schemas) {
      const name = String(s.name ?? "");
      if (!name) continue;
      authoredDefs.set(name, s);
      if (s.properties?.some((p) => p.extension === true)) continue;
      if (s.singleton === true) singles.push(name);
      defineFor(name, s.singleton === true);
      registerPropertyHandler(name, s.singleton === true);
    }
    singletonsByPlugin.set(pluginId, singles);
    schemaDefs.clear();
    for (const s of effectiveSchemas([...authoredDefs.values()])) {
      if (!s.properties?.some((p) => p.extension === true)) schemaDefs.set(s.name, s);
    }
    void refresh();
  }

  const enumOf = (type: string): string[] | undefined => {
    let current = type;
    for (let i = 0; i < 16 && current; i++) {
      const e = scalarEnums.get(current);
      if (e) return e;
      current = scalarExtends.get(current) ?? "";
    }
    return undefined;
  };

  const isLocalizedType = (type: string): boolean => {
    let current = type;
    for (let i = 0; i < 16 && current; i++) {
      if (LOCALIZED_TYPES.has(current)) return true;
      current = scalarExtends.get(current) ?? "";
    }
    return false;
  };

  /** Creation defaults for a schema: a seed entry for every required localized property. */
  function defaultsFor(schema: string): Row {
    const def = schemaDefs.get(schema);
    const out: Row = {};
    for (const p of def?.properties ?? []) {
      const type = String(p.type ?? "");
      if (isLocalizedType(type) && typeof p.min_length === "number") out[String(p.name)] = { [SEED_LANGUAGE]: "" };
      // Required enum list/set: seed the first value so the new instance is valid.
      if ((p.is_array || p.is_set) && typeof p.min_length === "number" && p.min_length > 0) {
        const values = enumOf(type);
        if (values?.length) out[String(p.name)] = values.slice(0, p.min_length);
      } else if (!p.is_array && !p.is_set) {
        // Single enum: the editor shows the first option, so store it.
        const values = enumOf(type);
        if (values?.length) out[String(p.name)] = values[0];
      }
    }
    return out;
  }

  /** Creation input: defaults, then provided values minus blank enum entries (an empty select sends ""). */
  function createInput(schema: string, values: Row | undefined): Row {
    const def = schemaDefs.get(schema);
    const out: Row = { ...defaultsFor(schema) };
    for (const [k, v] of Object.entries(values ?? {})) {
      const p = def?.properties?.find((q) => q.name === k);
      if ((v === "" || v === null) && p && enumOf(String(p.type ?? ""))) continue;
      out[k] = v;
    }
    return out;
  }

  /** One property edit, routed through a model action by the CRUD writer (bound by core-plugin). */
  async function updateProperty(docId: string, schema: string, id: string, key: string, value: unknown) {
    if (!writer.current) throw new Error("core-plugin: CRUD writer not ready");
    await writer.current.setProperty(docId, schema, id, key, value);
  }

  /** Base scalar (`string`, `number`, `integer`, `boolean`) of a scalar type, following `extends`. */
  const baseOf = (type: string): string | undefined => {
    let current = type;
    for (let i = 0; i < 16 && current; i++) {
      if (BASE_SCALARS.has(current)) return current;
      current = scalarExtends.get(current) ?? "";
    }
    return undefined;
  };

  /** Seed the singletons of `pluginId` in a fresh document. */
  async function seedSingletons(pluginId: string | undefined, locator: string) {
    const names = pluginId ? singletonsByPlugin.get(pluginId) ?? [] : [];
    for (const schema of names) {
      const existing = await runtime.mcl.runCommand(locator, { kind: "query", schema } as never);
      if ((existing.after as Row[]).length > 0) continue;
      await runtime.mcl.runCommand(locator, { kind: "create", schema, input: { name: "main", ...defaultsFor(schema) } } as never);
    }
  }

  type SelectPayload = { docId?: string; viewKey?: string; rowId?: string; rowIds?: string[]; id?: string; schema?: string; context?: Row & { params?: Row } };
  ctx.registerHandler<SelectPayload>("core-plugin/row.select", ({ payload }) => {
    const c = payload?.context ?? {};
    const docId = [payload?.docId, c.params?.docId, c.docId, activeDocId()].find((d) => typeof d === "string" && runtime.isOpen(d)) as string | undefined;
    const viewSchema = typeof c.viewId === "string" ? c.viewId.split(":").pop() : undefined;
    const schema = payload?.schema ?? payload?.viewKey?.split(":")[0] ?? (viewSchema && schemaDefs.has(viewSchema) ? viewSchema : undefined);
    const id = payload?.rowId ?? payload?.id;
    selection = docId && schema && id ? { docId, schema, id } : null;
    // Shared properties panel: one selection per tab, kind `core-plugin:<schema>`.
    const ids = payload?.rowIds?.length ? payload.rowIds : id ? [id] : [];
    ctx.selection.set(payload as never, docId && schema && ids.length ? { kind: `core-plugin:${schema}`, ids, context: { docId, schema } } : null);
    notify();
    void refresh();
  });

  // ---- shared properties panel (propertyForms) ------------------------------
  /** `${docId}|${schema}|${id}` -> row (null = deleted); cleared on every dataset change. */
  const rowCache = new Map<string, Row | null>();
  const pending = new Set<string>();
  /** Dataset change counter per document: a read started before a change is stale. */
  const changeGen = new Map<string, number>();
  /** Consecutive "not found" reads per key: a just-created row can be missed while its transaction commits. */
  const misses = new Map<string, number>();
  runtime.onChange(null, (docId: string) => {
    changeGen.set(docId, (changeGen.get(docId) ?? 0) + 1);
    for (const k of [...rowCache.keys()]) if (k.startsWith(`${docId}|`)) rowCache.delete(k);
    for (const k of [...pending]) if (k.startsWith(`${docId}|`)) pending.delete(k);
    notify();
  });
  const selectedRows = source((context?: unknown) => {
    const sel = (context as { selection?: { ids?: string[]; context?: Row } } | undefined)?.selection;
    const docId = sel?.context?.docId;
    const schema = sel?.context?.schema;
    if (typeof docId !== "string" || typeof schema !== "string" || !runtime.isOpen(docId)) return [];
    const out: Row[] = [];
    for (const id of sel?.ids ?? []) {
      const k = `${docId}|${schema}|${id}`;
      if (rowCache.has(k)) {
        const row = rowCache.get(k);
        if (row) out.push(row);
      } else if (!pending.has(k)) {
        pending.add(k);
        const gen = changeGen.get(docId) ?? 0;
        const retry = () => {
          if ((changeGen.get(docId) ?? 0) !== gen) return;
          pending.delete(k);
          setTimeout(notify, 50);
        };
        // A read can race the shell transaction of the selecting event or of
        // the edit that created the row (refused, or answered before commit):
        // never cache a stale or transient answer, read again shortly instead.
        void query(docId, schema, { id }).then(
          (rows) => {
            // A dataset change since the read started already re-notified: drop the answer.
            if ((changeGen.get(docId) ?? 0) !== gen) return;
            const row = rows[0] ?? null;
            const missed = row ? 0 : (misses.get(k) ?? 0) + 1;
            if (!row && missed < 10) {
              misses.set(k, missed);
              return retry();
            }
            misses.delete(k);
            rowCache.set(k, row);
            pending.delete(k);
            notify();
          },
          retry,
        );
      }
    }
    return out;
  });
  values.selectedRows = selectedRows as ValueSource<unknown>;
  ctx.ui.define({ values: { ...values } });

  type SharedPropertyPayload = { key?: string; value?: unknown; ids?: string[]; context?: Row; docId?: string; schema?: string };
  ctx.registerHandler<SharedPropertyPayload>("core-plugin/property.set", async ({ payload }) => {
    const docId = payload?.context?.docId ?? payload?.docId;
    const schema = payload?.context?.schema ?? payload?.schema;
    if (typeof docId !== "string" || typeof schema !== "string" || !runtime.isOpen(docId) || !payload?.key) return;
    for (const id of payload.ids ?? []) await updateProperty(docId, schema, id, payload.key, payload.value);
  });

  type PropertyPayload = { key?: string; value?: unknown };
  /** One commit event per schema (`core-plugin/<schema>.property.set`): the target is unambiguous. */
  const registered = new Set<string>();
  function registerPropertyHandler(schema: string, singleton: boolean) {
    if (registered.has(schema)) return;
    registered.add(schema);
    ctx.registerHandler<PropertyPayload>(`core-plugin/${schema}.property.set`, async ({ payload }) => {
      const docId = activeDocId();
      if (!docId || !payload?.key) return;
      let id: unknown;
      if (singleton) id = (await query(docId, schema))[0]?.id;
      else if (selection && selection.docId === docId && selection.schema === schema) id = selection.id;
      if (typeof id !== "string") return;
      await updateProperty(docId, schema, id, payload.key, payload.value);
    });
  }

  return {
    trackSchemas,
    seedSingletons,
    defaultsFor,
    createInput,
    updateProperty,
    enumOf,
    isLocalizedType,
    baseOf,
    schemaDef: (name: string) => schemaDefs.get(name),
    schemaNames: () => [...schemaDefs.keys()],
  };
}
