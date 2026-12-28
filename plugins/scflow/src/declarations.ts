/**
 * Sources and demands of held items. Each one is selected on its mark and edited in the generic panel of its
 * record; a new one is added from the panel of the held item.
 */
import type { PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { refId } from "scflow-graph-core";

export const SOURCE_SELECTION = "core-plugin:source";
export const DEMAND_SELECTION = "core-plugin:demand";
const HELD_SELECTION = "core-plugin:held_item";

type Side = "source" | "demand";
const KINDS: Record<Side, string> = { source: SOURCE_SELECTION, demand: DEMAND_SELECTION };

type Row = Record<string, unknown>;
type Selection = { kind: string; ids: string[]; context?: Row };
type FormContext = Row & { selection?: Selection; context?: Row & { selection?: Selection } };
type Catalog = { source: Row[]; demand: Row[] };
type Payload = Row & { key?: string };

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
    const [source, demand] = await Promise.all([query(docId, "source"), query(docId, "demand")]);
    return { source, demand };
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

  /** The selection entry of a kind, and the document it came from. */
  const current = (kind: string) => {
    const entry = (ctx.selection.currentAll.get() as Selection[]).find((e) => e.kind === kind);
    const docId = entry?.context ? deps.docOf(entry.context) : null;
    return entry && docId ? { entry, docId } : null;
  };

  /** Declares one more on a held item and returns its id. */
  const add = async (docId: string, side: Side, heldId: string): Promise<string | undefined> => {
    const [held] = (await query(docId, "held_item")).filter((h) => String(h.id) === heldId);
    if (!held) return undefined;
    const before = new Set((await query(docId, side)).map((row) => String(row.id)));
    await core.runModelAction(docId, `scflow/add_${side}`, { holder: refId(held.holder), item: refId(held.item), name: held.name ?? "" });
    return (await query(docId, side)).map((row) => String(row.id)).find((id) => !before.has(id));
  };
  const report = (error: unknown) => {
    void ctx.getServices().notifications.notify(ctx.i18n.t("declaration.refused"), String((error as Error)?.message ?? error));
  };

  // The button of a held item: declare one side, and select what it declared so that its panel shows.
  ctx.registerHandler<Payload>("scflow/declaration.add", async ({ payload }) => {
    const at = current(HELD_SELECTION);
    const side = payload.key === "source" || payload.key === "demand" ? payload.key : null;
    if (!at || !side || at.entry.ids.length !== 1 || core.isReadOnly(at.docId)) return;
    let added: string | undefined;
    try { added = await add(at.docId, side, at.entry.ids[0]!); } catch (error) { report(error); return; }
    await load(at.docId);
    if (!added) return;
    // Without the nodes of the held item: the mark of the declaration is what gets highlighted.
    const { graphNodeIds: _, ...context } = at.entry.context ?? {};
    const tabId = context["tabId"];
    ctx.selection.set({ tabId, context: { tabId } } as never, { kind: KINDS[side], ids: [added], context: { ...context, docId: at.docId, schema: `scflow.${side}` } });
  });

  return {
    values: {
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
    dispose: () => { offCatalog?.(); },
  };
}
