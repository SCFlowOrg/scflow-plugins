/**
 * Text edited in place on the graph (double-click or F2). The graph writes
 * nothing: it reports the edited text of a node, a lane, an edge or a note,
 * and these handlers store it in the model.
 *
 * A name is one string, written in the source language of the project (the
 * first of its languages), so a name is edited only while that language is
 * shown: in another language the edit is refused with a message, since writing
 * it would replace the name of the source language by a translation. The note
 * content is a map by language, so it is written for the language shown.
 * Writes go through `core-plugin/row.update`, which routes them to the action
 * of the model, checks that a name stays unique among its siblings and reports
 * a refusal; the graph keeps showing the old text until the model changes, so a
 * refused text simply comes back. Only texts that are data are editable: the
 * label of an actor, the title of a lane (the name of its scope, which the
 * model offers no action to change: that edit is refused by the model) and the
 * content of a note. The labels the plugin derives (edges, items,
 * transformations) are not.
 */
import type { PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { laneMarker, type GraphAnnotationView, type GraphLaneView, type GraphNodeView } from "scflow-graph-core";

type Row = Record<string, unknown>;

/** What the graph reports, with the context of the tab it comes from. */
type TextPayload = Row & { text?: string; nodeId?: string; edgeId?: string; laneId?: string; annotationId?: string };

/** The graph state the handlers read, owned by `registerGraph`. */
export interface GraphTextSources {
  docOf(source: unknown): string | null;
  nodes(source: unknown): readonly GraphNodeView[];
  lanes(source: unknown): readonly GraphLaneView[];
  annotations(source: unknown): readonly GraphAnnotationView[];
}

export function registerGraphTextEdit(ctx: PluginContext, core: CorePluginApi, sources: GraphTextSources): void {
  /** Renames a row of the model, when the language shown is the source language of the project. */
  const rename = async (docId: string, schema: string, id: string, text: string): Promise<void> => {
    const source = core.languagesOf(docId)[0];
    if (source && ctx.i18n.locale !== source) {
      const message = `A name is kept in the source language of the project (${source}). Switch to ${source} to rename it.`;
      const services = ctx.getServices();
      void services.notifications.notify("Change refused", message);
      void services.dialogs?.choose({ title: "Change refused", message, choices: [{ id: "ok", label: "OK" }] });
      return;
    }
    const [row] = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: `scflow.${schema}`, filters: { id } } as never)).after as Row[];
    if (!row) return;
    ctx.emit("core-plugin/row.update", { docId, schema, rowId: id, key: "name", value: text });
  };

  // A name can never be empty: an empty text is refused, the label comes back.
  ctx.registerHandler<TextPayload>("scflow/graph.node.text", async ({ payload }) => {
    const docId = sources.docOf(payload);
    const text = payload?.text?.trim();
    if (!docId || !payload?.nodeId || !text) return;
    const node = sources.nodes(payload).find((n) => n.id === payload.nodeId);
    if (node?.kind === "actor" && node.actorId) await rename(docId, "actor", node.actorId, text);
    else if (node?.kind === "scope" && node.scopeId) await rename(docId, "scope", node.scopeId, text);
  });

  // The title of a lane of a scope is the name of its scope; the lane of an actor
  // shows its interior, whose name is the name of the actor: it renames the actor.
  // Unless the lane has a label of
  // its own, which no action of the model writes: that lane is read-only.
  ctx.registerHandler<TextPayload>("scflow/graph.lane.text", async ({ payload }) => {
    const docId = sources.docOf(payload);
    const edited = payload?.text?.trim();
    if (!docId || !payload?.laneId || !edited) return;
    const lane = sources.lanes(payload).find((l) => l.id === payload.laneId);
    const target = lane?.kind === "actor" ? (lane.actorId ? { schema: "actor", id: lane.actorId } : undefined) : lane?.scopeId ? { schema: "scope", id: lane.scopeId } : undefined;
    if (!lane || !target) return;
    // The shell edits the title as drawn: the marker of the icon is not part of the name.
    const marker = laneMarker(lane.icon);
    const text = (marker && edited.startsWith(`${marker} `) ? edited.slice(marker.length + 1) : edited).trim();
    if (!text) return;
    const [row] = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: "graph.graph_lane", filters: { id: payload.laneId } } as never)).after as Row[];
    const label = row?.["label"];
    const ownLabel = label && typeof label === "object" && Object.values(label as Row).some((value) => typeof value === "string" && value);
    if (!ownLabel) await rename(docId, target.schema, target.id, text);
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
