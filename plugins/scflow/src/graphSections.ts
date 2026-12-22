/**
 * The sections a click on a graph adds to the object it selects: the look of its node on this graph (for an
 * actor with content, whether its box shows it) and, for a product, the item it holds. One click publishes one object; the shell panel shows one section per form of its
 * kind, so these forms are registered only while the current selection comes from a graph.
 */
import type { AppSelection, FormField, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import type { GraphNodeView } from "scflow-graph-core";
import ui from "../ui.json";
import { createFold, type Fold } from "./panelFold";

interface Source {
  subscribe(listener: () => void): () => void;
  /** The projected nodes of the graph a selection context names. */
  nodesOf(context: unknown): readonly GraphNodeView[];
}

type Payload = { key?: string; value?: unknown; context?: Record<string, unknown> };

const idsOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
/** Selection kinds whose graph node has a look. */
const LOOK_KINDS = ["core-plugin:actor", "core-plugin:scope", "core-plugin:item_at_actor", "core-plugin:transformation"];
const HELD_KIND = "core-plugin:item_at_actor";
const ACTOR_KIND = "core-plugin:actor";

export function registerGraphSections(ctx: PluginContext, core: CorePluginApi, source: Source, fold: Fold = createFold()): () => void {
  const selectionContext = (context: unknown) => (context as { selection?: AppSelection } | undefined)?.selection?.context;
  const lookFields: FormField[] = [{ key: "font_size", type: "number", label: ctx.i18n.key("graph_node.font_size"), placeholder: "13", order: 10 }];
  const itemFields: FormField[] = (ui.propertyForms.find((form) => form.id === "item")!.fields as Array<Record<string, unknown>>)
    .map((field) => ({ ...field, label: ctx.i18n.key(String(field["label"])) }) as unknown as FormField);
  const contentField: FormField = { key: "content_shown", type: "boolean", label: ctx.i18n.key("graph.showContent"), order: 5 };
  const pickedNodes = (context: unknown, selected: Record<string, unknown> | undefined) => {
    const picked = new Set(idsOf(selected?.["graphNodeIds"]));
    const nodes = source.nodesOf(context);
    return nodes.filter((node) => picked.has(node.id)).map((node) => {
      const open = nodes.some((other) => other.parentId === node.id);
      return { node, content: node.kind === "actor" && (open || node.hasContent) ? { content_shown: open } : {} };
    });
  };
  const look = (kind: string, fields: FormField[]) => ctx.ui.registerPropertyForm({
    id: `graph_look:${kind}`,
    selection: kind,
    title: ctx.i18n.key("graphLook.title"),
    order: 26,
    fields,
    values: {
      subscribe: source.subscribe,
      get: (context: unknown) => pickedNodes(context, selectionContext(context)).map(({ node, content }) => ({ id: node.id, font_size: node.fontSize, ...content })),
    },
    event: "scflow/graph.look.set",
  });
  const item = () => ctx.ui.registerPropertyForm({
    id: "graph_item",
    selection: HELD_KIND,
    title: ctx.i18n.key("item.properties"),
    titleMany: ctx.i18n.key("item.propertiesMany"),
    order: 20,
    fields: itemFields,
    values: {
      subscribe: (listener: () => void) => core.selectedRows.subscribe(listener),
      get: (context: unknown) => {
        const selected = selectionContext(context);
        return core.selectedRows.get({ selection: { ids: idsOf(selected?.["itemIds"]), context: { docId: selected?.["docId"], schema: "scflow.item" } } });
      },
    },
    event: "scflow/graph.item.set",
  });

  const registered = new Map<string, () => void>();
  const sync = () => {
    const wanted = new Map<string, () => () => void>();
    for (const entry of ctx.selection.currentAll.get()) {
      if (!Array.isArray(entry.context?.["graphNodeIds"])) continue;
      const withContent = pickedNodes(entry.context, entry.context).some(({ content }) => "content_shown" in content);
      if (LOOK_KINDS.includes(entry.kind)) {
        // The text size of an actor is one of its details.
        const folded = entry.kind === ACTOR_KIND && !fold.isOpen("actor");
        const fields = [...(withContent ? [contentField] : []), ...(folded ? [] : lookFields)];
        if (fields.length) wanted.set(`look:${entry.kind}:${fields.map((field) => field.key).join()}`, () => look(entry.kind, fields));
      }
      if (entry.kind === HELD_KIND) wanted.set("item", item);
    }
    for (const [key, remove] of [...registered]) {
      if (wanted.has(key)) continue;
      registered.delete(key);
      remove();
    }
    for (const [key, add] of wanted) if (!registered.has(key)) registered.set(key, add());
  };
  // The content of an actor changes without the selection changing.
  const offSelection = ctx.selection.currentAll.subscribe(sync);
  const offNodes = source.subscribe(sync);
  const offFold = fold.subscribe(sync);
  sync();

  // The panel gives the ids of the object; the section writes the records behind it.
  const write = (payload: Payload | undefined, idsKey: string, schema: string) => {
    const ids = idsOf(payload?.context?.[idsKey]);
    if (!payload?.key || !ids.length) return;
    ctx.emit("core-plugin/property.set", { key: payload.key, value: payload.value, ids, context: { docId: payload.context?.["docId"], schema } });
  };
  ctx.registerHandler<Payload>("scflow/graph.look.set", ({ payload }) => {
    if (payload?.key === "content_shown") ctx.emit(`scflow/graph.content.${payload.value ? "show" : "hide"}`, { context: payload.context });
    else write(payload, "graphNodeIds", "graph.graph_node");
  });
  ctx.registerHandler<Payload>("scflow/graph.item.set", ({ payload }) => write(payload, "itemIds", "scflow.item"));

  return () => {
    offSelection();
    offNodes();
    offFold();
    for (const remove of registered.values()) remove();
    registered.clear();
  };
}
