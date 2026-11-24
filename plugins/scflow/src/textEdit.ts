/**
 * Text edited in place on the graph (double-click or F2). The graph writes
 * nothing: it reports the edited text of a node, a lane, an edge or a note,
 * and these handlers store it in the model for the current language.
 *
 * Names are localized maps, so a text is merged into the current name for the
 * language shown and the other languages are kept. Writes go through
 * `core-plugin/row.update`, which routes them to the action of the model,
 * checks that a name stays unique among its siblings and reports a refusal;
 * the graph keeps showing the old text until the model changes, so a refused
 * text simply comes back. Only texts that are data are editable: the label of
 * an actor, the title of a lane (the name of its scope), the label of a
 * transformation edge and the content of a note. The labels the plugin
 * derives (groups, route legs, items, transformations drawn as nodes) are not.
 */
import type { PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import type { GraphAnnotationView, GraphEdgeView, GraphLaneView, GraphNodeView } from "scflow-graph-core";

type Row = Record<string, unknown>;

/** What the graph reports, with the context of the tab it comes from. */
type TextPayload = Row & { text?: string; nodeId?: string; edgeId?: string; laneId?: string; annotationId?: string };

/** The graph state the handlers read, owned by `registerGraph`. */
export interface GraphTextSources {
  docOf(source: unknown): string | null;
  nodes(source: unknown): readonly GraphNodeView[];
  edges(source: unknown): readonly GraphEdgeView[];
  lanes(source: unknown): readonly GraphLaneView[];
  annotations(source: unknown): readonly GraphAnnotationView[];
}

/** `name` of a localized map with `text` set for `language`; other languages stay. */
export function withText(current: unknown, language: string, text: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (current && typeof current === "object" && !Array.isArray(current)) {
    for (const [key, value] of Object.entries(current as Row)) if (typeof value === "string") map[key] = value;
  } else if (typeof current === "string" && current) map[language] = current;
  map[language] = text;
  return map;
}

export function registerGraphTextEdit(ctx: PluginContext, core: CorePluginApi, sources: GraphTextSources): void {
  /** Renames a row of the model for the language shown. */
  const rename = async (docId: string, schema: string, id: string, text: string): Promise<void> => {
    const [row] = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: `scflow.${schema}`, filters: { id } } as never)).after as Row[];
    if (!row) return;
    ctx.emit("core-plugin/row.update", { docId, schema, rowId: id, key: "name", value: withText(row["name"], ctx.i18n.locale, text) });
  };

  // A name can never be empty: an empty text is refused, the label comes back.
  ctx.registerHandler<TextPayload>("scflow/graph.node.text", async ({ payload }) => {
    const docId = sources.docOf(payload);
    const text = payload?.text?.trim();
    if (!docId || !payload?.nodeId || !text) return;
    const node = sources.nodes(payload).find((n) => n.id === payload.nodeId);
    if (node?.kind === "actor" && node.actorId) await rename(docId, "actor", node.actorId, text);
  });

  // Only a transformation edge carries a name of its own; a flow, a flow group
  // and a route leg are labelled from the model and stay as they are.
  ctx.registerHandler<TextPayload>("scflow/graph.edge.text", async ({ payload }) => {
    const docId = sources.docOf(payload);
    const text = payload?.text?.trim();
    if (!docId || !payload?.edgeId || !text) return;
    const edge = sources.edges(payload).find((e) => e.id === payload.edgeId);
    if (edge?.kind === "transformation" && edge.transformationId) await rename(docId, "transformation", edge.transformationId, text);
  });

  // The title of a lane is the name of its scope, unless the lane has a label of
  // its own, which no action of the model writes: that lane is read-only.
  ctx.registerHandler<TextPayload>("scflow/graph.lane.text", async ({ payload }) => {
    const docId = sources.docOf(payload);
    const text = payload?.text?.trim();
    if (!docId || !payload?.laneId || !text) return;
    const lane = sources.lanes(payload).find((l) => l.id === payload.laneId);
    if (!lane?.scopeId) return;
    const [row] = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: "graph.graph_lane", filters: { id: payload.laneId } } as never)).after as Row[];
    const label = row?.["label"];
    const ownLabel = label && typeof label === "object" && Object.values(label as Row).some((value) => typeof value === "string" && value);
    if (!ownLabel) await rename(docId, "scope", lane.scopeId, text);
  });

  // The content of a note cannot be empty (the action refuses it): remove the note to delete it.
  ctx.registerHandler<TextPayload>("scflow/graph.annotation.text", ({ payload }) => {
    const docId = sources.docOf(payload);
    const text = payload?.text?.trim();
    if (!docId || !payload?.annotationId || !text) return;
    const note = sources.annotations(payload).find((a) => a.id === payload.annotationId);
    if (note?.noteId) ctx.emit("scflow/notes.update", { docId, note: note.noteId, content: { [ctx.i18n.locale]: text } });
  });
}
