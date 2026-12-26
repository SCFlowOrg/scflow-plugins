/**
 * Sources and demands of held items: each has a property panel of its own, listing the declarations of one
 * side of a held item. It opens from the marker of the graph of a product, or from the panel of a held item.
 */
import type { PluginContext, TableRow } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { refId } from "scflow-graph-core";

export const SOURCE_SELECTION = "scflow:source_side";
export const DEMAND_SELECTION = "scflow:demand_side";
const HELD_SELECTION = "core-plugin:held_item";

type Side = "source" | "demand";
const SIDES: Record<Side, string> = { source: SOURCE_SELECTION, demand: DEMAND_SELECTION };

type Row = Record<string, unknown>;
type Selection = { kind: string; ids: string[]; context?: Row };
type FormContext = Row & { selection?: Selection; context?: Row & { selection?: Selection } };
type Catalog = { held: Row[]; actors: Row[]; items: Row[]; source: Row[]; demand: Row[] };
type Payload = Row & { key?: string; value?: unknown; rowId?: string; rowIds?: string[] };

export interface DeclarationDeps {
  docOf(source: unknown): string | null;
  subscribe(listener: () => void): () => void;
  /** Tells the bindings to read again. */
  notify(): void;
}

const selectionOf = (context: unknown): Selection | undefined => {
  const c = (context ?? {}) as FormContext;
  return c.selection ?? c.context?.selection;
};

/** Bindings to merge into the plugin's `ctx.ui.define`. */
export function registerDeclarations(ctx: PluginContext, core: CorePluginApi, deps: DeclarationDeps) {
  // The model of each document, read in the background: form values are read synchronously.
  const catalog = new Map<string, Catalog>();
  const query = async (docId: string, schema: string) =>
    [...(await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: `scflow.${schema}` } as never)).after] as Row[];
  const read = async (docId: string): Promise<Catalog> => {
    const [held, actors, routes, items, source, demand] = await Promise.all(
      ["held_item", "actor", "route", "item", "source", "demand"].map((schema) => query(docId, schema)),
    );
    return { held: held!, actors: [...actors!, ...routes!], items: items!, source: source!, demand: demand! };
  };
  const load = async (docId: string, attempt = 0): Promise<void> => {
    if (!core.isOpen(docId)) { catalog.delete(docId); return; }
    try {
      catalog.set(docId, await read(docId));
      deps.notify();
    } catch {
      // Refused while a shell transaction is prepared: retry shortly, never cache the failure.
      if (attempt < 10) setTimeout(() => void load(docId, attempt + 1), 50 * (attempt + 1));
    }
  };
  const offCatalog = core.onChange(null, (docId) => void load(docId));
  const catalogOf = (docId: string) => {
    const entry = catalog.get(docId);
    if (!entry) void load(docId);
    return entry;
  };

  const pick = (map: unknown) => {
    if (typeof map === "string") return map;
    if (!map || typeof map !== "object") return "";
    const m = map as Record<string, string>;
    return m[ctx.i18n.locale] || m.en || Object.values(m).find((v) => typeof v === "string" && v) || "";
  };
  const heldLabel = (entry: Catalog, id: string) => {
    const held = entry.held.find((h) => String(h.id) === id);
    if (!held) return "";
    const named = (rows: Row[], ref: unknown) => pick(rows.find((r) => String(r.id) === refId(ref))?.name);
    const name = pick(held.name);
    return `${named(entry.items, held.item)}${name ? ` (${name})` : ""} @ ${named(entry.actors, held.holder)}`;
  };
  const declarationsOf = (entry: Catalog, side: Side, heldIds: string[]) =>
    entry[side].filter((row) => heldIds.includes(refId(row.held_item) ?? ""));

  // Same reference while unchanged, or the shell re-renders forever.
  const memo = new Map<string, { key: string; value: unknown }>();
  const stable = <T>(id: string, value: T): T => {
    const key = JSON.stringify(value);
    const previous = memo.get(id);
    if (previous && previous.key === key) return previous.value as T;
    memo.set(id, { key, value });
    return value;
  };

  const panelValues = (name: string) => ({
    subscribe: deps.subscribe,
    get: (context: unknown) => {
      const selection = selectionOf(context);
      const docId = selection?.context ? deps.docOf(selection.context) : null;
      const entry = docId ? catalogOf(docId) : undefined;
      if (!selection || !entry) return stable(name, null);
      return stable(name, selection.ids.map((id) => ({ id, held: heldLabel(entry, id), declare: "0" })));
    },
  });

  const table = (side: Side) => ({
    subscribe: deps.subscribe,
    async getRows(request: { offset: number; limit: number }, context: unknown) {
      const selection = selectionOf(context);
      const docId = selection?.context ? deps.docOf(selection.context) : null;
      if (!selection || !docId) return { rows: [], total: 0 };
      const rows = declarationsOf(await read(docId), side, selection.ids)
        .map((row) => ({ id: String(row.id), tags: row.tags, description: row.description }));
      return { rows: rows.slice(request.offset, request.offset + request.limit) as TableRow[], total: rows.length };
    },
  });

  /** The selection entry of a kind, and the document it came from. */
  const current = (kind: string) => {
    const entry = (ctx.selection.currentAll.get() as Selection[]).find((e) => e.kind === kind);
    const docId = entry?.context ? deps.docOf(entry.context) : null;
    return entry && docId ? { entry, docId } : null;
  };

  const add = async (docId: string, side: Side, heldId: string) => {
    const [held] = (await query(docId, "held_item")).filter((h) => String(h.id) === heldId);
    if (!held) return;
    await core.runModelAction(docId, `scflow/add_${side}`, { holder: refId(held.holder), item: refId(held.item), name: held.name ?? "" });
  };
  const report = (error: unknown) => {
    void ctx.getServices().notifications.notify(ctx.i18n.t("declaration.refused"), String((error as Error)?.message ?? error));
  };

  const registerSide = (side: Side) => {
    const kind = SIDES[side];
    // A declaration is added to one held item: nothing to do on several. The button of the panel declares
    // one with nothing filled in, which the creation row of the table does not allow.
    ctx.registerHandler<Payload>(`scflow/${side}.create`, async () => {
      const at = current(kind);
      if (!at || at.entry.ids.length !== 1 || core.isReadOnly(at.docId)) return;
      try { await add(at.docId, side, at.entry.ids[0]!); } catch (error) { report(error); }
      await load(at.docId);
    });
    ctx.registerHandler<Payload>(`scflow/${side}.commit`, ({ payload }) => {
      const at = current(kind);
      if (!at || !payload.rowId || !payload.key || core.isReadOnly(at.docId)) return;
      ctx.emit("core-plugin/row.update", { docId: at.docId, schema: side, rowId: payload.rowId, key: payload.key, value: payload.value });
    });
    ctx.registerHandler<Payload>(`scflow/${side}.delete`, async ({ payload }) => {
      const at = current(kind);
      if (!at || !payload.rowIds?.length || core.isReadOnly(at.docId)) return;
      try {
        for (const id of payload.rowIds) await core.runModelAction(at.docId, `scflow/remove_${side}`, { id });
      } catch (error) { report(error); }
      await load(at.docId);
    });
  };
  registerSide("source");
  registerSide("demand");

  // The button of a held item: open the panel of one side, declaring it first when it has nothing.
  ctx.registerHandler<Payload>("scflow/declaration.open", async ({ payload }) => {
    const at = current(HELD_SELECTION);
    const side = payload.key === "source" || payload.key === "demand" ? payload.key : null;
    if (!at || !side || at.entry.ids.length !== 1) return;
    const heldId = at.entry.ids[0]!;
    try {
      if (!declarationsOf(await read(at.docId), side, [heldId]).length) {
        if (core.isReadOnly(at.docId)) return;
        await add(at.docId, side, heldId);
      }
    } catch (error) { report(error); return; }
    await load(at.docId);
    // Without the nodes of the held item: the marker of the declaration is what gets highlighted.
    const { graphNodeIds: _, ...context } = at.entry.context ?? {};
    const tabId = context["tabId"];
    ctx.selection.set({ tabId, context: { tabId } } as never, { kind: SIDES[side], ids: [heldId], context: { ...context, docId: at.docId } });
  });

  return {
    values: {
      sourcePanelValues: panelValues("sourcePanelValues"),
      demandPanelValues: panelValues("demandPanelValues"),
      // One button per side, with the number of declarations; none on several held items.
      heldDeclarationValues: {
        subscribe: deps.subscribe,
        get: (context: unknown) => {
          const selection = selectionOf(context);
          const docId = selection?.context ? deps.docOf(selection.context) : null;
          const entry = docId ? catalogOf(docId) : undefined;
          if (!selection || !entry || selection.ids.length !== 1) return stable("heldDeclarationValues", null);
          const count = (side: Side) => String(declarationsOf(entry, side, selection.ids).length);
          return stable("heldDeclarationValues", [{ id: selection.ids[0]!, source: count("source"), demand: count("demand") }]);
        },
      },
    },
    tables: { sourceRows: table("source"), demandRows: table("demand") },
    dispose: () => { offCatalog?.(); },
  };
}
