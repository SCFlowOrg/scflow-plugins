/**
 * Text edited in place on the graph (double-click or F2). The graph writes
 * nothing: it reports the edited text of a node, a lane, an edge or a note,
 * and these handlers store it in the model.
 *
 * The name of an actor is one string, written in the source language of the project (the
 * first of its languages), so it is edited only while that language is
 * shown: in another language the edit is refused with a message, since writing
 * it would replace the name of the source language by a translation. The name of a type or of a scope is a
 * map by language: the text is merged for the language shown and the others are kept. The note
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

/** The rows whose name is a map by language: the other languages are kept when one is written. */
const MAP_NAMED = new Set(["actor_type", "item_type", "transformation_type", "flow_type", "route_type", "scope_type", "scope"]);

/** `name` of a localized map with `text` set for `language`; other languages stay. */
export function withText(current: unknown, language: string, text: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (current && typeof current === "object" && !Array.isArray(current)) {
    for (const [key, value] of Object.entries(current as Row)) if (typeof value === "string") map[key] = value;
  } else if (typeof current === "string" && current) map[language] = current;
  map[language] = text;
  return map;
}

/** The schema of the cards of a section of the entity palette, whose id is `<type schema>/<type id>`. */
export function entitySchemaOf(sectionId: string): "actor" | "item" | "route" | "scope" | undefined {
  const types = { actor_type: "actor", item_type: "item", route_type: "route", scope_type: "scope" } as const;
  return types[sectionId.split("/")[0] as keyof typeof types];
}

/** The sections of the type palette whose cards show the name of a row of the model, with the schema of that row. */
export const PALETTE_NAME_SCHEMA: Record<string, string> = {
  actor_types: "actor_type",
  item_types: "item_type",
  transformation_types: "transformation_type",
  flow_types: "flow_type",
  route_types: "route_type",
  scope_types: "scope_type",
};

export function registerGraphTextEdit(ctx: PluginContext, core: CorePluginApi, sources: GraphTextSources): void {
  /** Renames a row of the model: a plain name only in the source language of the project, the name of a type or a scope, a map by language, for the language shown. */
  const rename = async (docId: string, schema: string, id: string, text: string): Promise<void> => {
    const source = core.languagesOf(docId)[0];
    if (!MAP_NAMED.has(schema) && source && ctx.i18n.locale !== source) {
      const message = `A name is kept in the source language of the project (${source}). Switch to ${source} to rename it.`;
      const services = ctx.getServices();
      void services.notifications.notify("Change refused", message);
      void services.dialogs?.choose({ title: "Change refused", message, choices: [{ id: "ok", label: "OK" }] });
      return;
    }
    const [row] = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: `scflow.${schema}`, filters: { id } } as never)).after as Row[];
    if (!row) return;
    ctx.emit("core-plugin/row.update", { docId, schema, rowId: id, key: "name", value: MAP_NAMED.has(schema) ? withText(row["name"], ctx.i18n.locale, text) : text });
  };

  // A name can never be empty: an empty text is refused, the label comes back.
  ctx.registerHandler<TextPayload>("scflow/graph.node.text", async ({ payload }) => {
    const docId = sources.docOf(payload);
    const text = payload?.text?.trim();
    if (!docId || !payload?.nodeId || !text) return;
    const node = sources.nodes(payload).find((n) => n.id === payload.nodeId);
    if (node?.kind === "actor" && node.actorId) await rename(docId, "actor", node.actorId, text);
  });

  // The title of a lane is the name of its scope. Unless the lane has a label of
  // its own, which no action of the model writes: that lane is read-only.
  ctx.registerHandler<TextPayload>("scflow/graph.lane.text", async ({ payload }) => {
    const docId = sources.docOf(payload);
    const edited = payload?.text?.trim();
    if (!docId || !payload?.laneId || !edited) return;
    const lane = sources.lanes(payload).find((l) => l.id === payload.laneId);
    if (!lane?.scopeId) return;
    // The shell edits the title as drawn: the marker of the icon is not part of the name.
    const marker = laneMarker(lane.icon);
    const text = (marker && edited.startsWith(`${marker} `) ? edited.slice(marker.length + 1) : edited).trim();
    if (!text) return;
    const [row] = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: "graph.graph_lane", filters: { id: payload.laneId } } as never)).after as Row[];
    const label = row?.["label"];
    const ownLabel = label && typeof label === "object" && Object.values(label as Row).some((value) => typeof value === "string" && value);
    if (!ownLabel) await rename(docId, "scope", lane.scopeId, text);
  });

  // A type or an entity renamed in a palette: the section names the schema of the row. The tag styles keep a
  // localized name of the graph module: they are not editable.
  ctx.registerHandler<TextPayload & { id?: string; sectionId?: string }>("scflow/palette.text", async ({ payload }) => {
    const docId = sources.docOf(payload);
    // The card of an entity the graph draws carries a mark, which is not part of its name.
    const text = payload?.text?.replace(/ ✓$/, "").trim();
    const schema = payload?.sectionId ? PALETTE_NAME_SCHEMA[payload.sectionId.split(":")[0]!] ?? entitySchemaOf(payload.sectionId) : undefined;
    if (!docId || !payload?.id || !text || !schema) return;
    await rename(docId, schema, payload.id, text);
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
