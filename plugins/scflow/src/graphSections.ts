/**
 * The sections a click on a graph adds to the object it selects: the look of its node on this graph (for an
 * actor with content, whether its box shows it), on the tab of what belongs to this graph, and, for a
 * product, the item it holds. One click publishes one object; the shell panel shows one section per form of
 * its kind, so these forms are registered only while the current selection comes from a graph.
 */
import type { AppSelection, FormField, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import type { GraphNodeView } from "scflow-graph-core";
import ui from "../ui.json";

interface Source {
  subscribe(listener: () => void): () => void;
  /** The projected nodes of the graph a selection context names. */
  nodesOf(context: unknown): readonly GraphNodeView[];
  /** Those of `ids` that edges can draw, with whether the graph of `context` shows them as nodes. */
  transformationsOf(context: unknown, ids: readonly string[]): Array<{ id: string; as_node: boolean }>;
  setTransformationNodes(payload: Payload, ids: string[], asNode: boolean): Promise<void>;
}

type Payload = { key?: string; value?: unknown; context?: Record<string, unknown> };

const idsOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
/** Selection kinds whose graph node has a look. */
const LOOK_KINDS = ["core-plugin:actor", "core-plugin:scope", "core-plugin:held_item", "core-plugin:transformation"];
const HELD_KIND = "core-plugin:held_item";

export function registerGraphSections(ctx: PluginContext, core: CorePluginApi, source: Source): () => void {
  const selectionContext = (context: unknown) => (context as { selection?: AppSelection } | undefined)?.selection?.context;
  const lookFields: FormField[] = [{ key: "font_size", type: "number", label: ctx.i18n.key("graph_node.font_size"), placeholder: "13", order: 10 }];
  const itemFields: FormField[] = (ui.propertyForms.find((form) => form.id === "item")!.fields as Array<Record<string, unknown>>)
    .map((field) => ({ ...field, label: ctx.i18n.key(String(field["label"])) }) as unknown as FormField);
  const contentField: FormField = { key: "content_shown", type: "boolean", label: ctx.i18n.key("graph.showContent"), order: 5 };
  // "" keeps the position of the type: the node has no choice of its own.
  const positionField: FormField = {
    key: "label_position", type: "enum", label: ctx.i18n.key("graph_node.label_position"), order: 20,
    config: { options: ["", "above", "inside", "below"].map((value) => ({ value, label: ctx.i18n.key(`graph_node.label_position.${value || "type"}`) })) },
  };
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
    tab: ctx.i18n.key("panel.thisGraph"),
    fields,
    values: {
      subscribe: source.subscribe,
      get: (context: unknown) => pickedNodes(context, selectionContext(context)).map(({ node, content }) => ({ id: node.id, font_size: node.fontSize, label_position: node.labelPosition ?? "", ...content })),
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

  // Selected on a graph by its edges or its node: whether this graph shows it as a node.
  const step = () => ctx.ui.registerPropertyForm({
    id: "graph_transformation",
    selection: "core-plugin:transformation",
    title: ctx.i18n.key("graphStep.title"),
    order: 27,
    tab: ctx.i18n.key("panel.thisGraph"),
    fields: [{ key: "as_node", type: "boolean", label: ctx.i18n.key("graph.showAsNode"), order: 10 }],
    values: {
      subscribe: source.subscribe,
      get: (context: unknown) => {
        const selected = ctx.selection.currentAll.get().find((entry) => entry.kind === "core-plugin:transformation");
        return selected ? source.transformationsOf(selected.context, selected.ids) : [];
      },
    },
    event: "scflow/graph.transformation.set",
  });

  const registered = new Map<string, () => void>();
  const sync = () => {
    const wanted = new Map<string, () => () => void>();
    for (const entry of ctx.selection.currentAll.get()) {
      const onGraph = Array.isArray(entry.context?.["graphNodeIds"]) || Array.isArray(entry.context?.["graphEdgeIds"]);
      if (entry.kind === "core-plugin:transformation" && onGraph && source.transformationsOf(entry.context, entry.ids).length) wanted.set("step", step);
      if (!Array.isArray(entry.context?.["graphNodeIds"])) continue;
      const picked = pickedNodes(entry.context, entry.context);
      const withContent = picked.some(({ content }) => "content_shown" in content);
      if (LOOK_KINDS.includes(entry.kind)) {
        const fields = [...(withContent ? [contentField] : []), ...lookFields, positionField];
        wanted.set(`look:${entry.kind}:${fields.map((field) => field.key).join()}`, () => look(entry.kind, fields));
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
  ctx.registerHandler<Payload>("scflow/graph.transformation.set", ({ payload }) => {
    const selected = ctx.selection.currentAll.get().find((entry) => entry.kind === "core-plugin:transformation");
    if (selected) return source.setTransformationNodes({ context: selected.context as Record<string, unknown> }, selected.ids, payload?.value === true);
  });
  ctx.registerHandler<Payload>("scflow/graph.item.set", ({ payload }) => write(payload, "itemIds", "scflow.item"));

  return () => {
    offSelection();
    offNodes();
    for (const remove of registered.values()) remove();
    registered.clear();
  };
}
