import { expect, test } from "bun:test";
import { createScflowTestRuntime, withDefaultItem } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, createActorsFromTypes, createTypeFromPalette, ensureGraph, hideNote, moveAnnotation, shownNoteAligns, projectAnnotations, projectNodes, showNote } from "scflow-graph-core";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { writeRecords } from "./helpers/records";

async function setup(area: string) {
  const core = createScflowTestRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", {
    scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
    schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
  });
  const locator = await core.createDocument("doc");
  const query = async (schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  const act = <T = Record<string, unknown>>(id: string, params: Record<string, unknown>) => executeModelAction<T>(core.mcl, locator, id, params);
  const type = await createTypeFromPalette(core.mcl, locator, "actor_type", "en");
  const graph = await ensureGraph(core.mcl, locator);
  const [actor] = await createActorsFromTypes(core.mcl, locator, graph, [type], { x: 0, y: 0 });
  return { core, locator, query, act, graph, actor: actor! };
}

test("a note shown in the graph targets its actor's node, once; hiding removes it", async () => {
  const { core, locator, act, graph, actor, query } = await setup("notes-show");
  try {
    const note = await act<{ id: string }>("scflow/add_note", { annotated: actor, content: "Check capacity" });
    expect(await act<unknown[]>("scflow/find_notes", { entity: actor })).toHaveLength(1);
    await showNote(core.mcl, locator, graph, note.id);
    await showNote(core.mcl, locator, graph, note.id);
    const [node] = await projectNodes(core.mcl, locator, graph, "en");
    const views = await projectAnnotations(core.mcl, locator, graph, "en");
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ noteId: note.id, text: "Check capacity", target: { type: "node", id: node!.id } });
    await moveAnnotation(core.mcl, locator, views[0]!.id, { x: 12, y: -34 });
    expect((await projectAnnotations(core.mcl, locator, graph, "en"))[0]!.offset).toEqual({ x: 12, y: -34 });
    await hideNote(core.mcl, locator, graph, note.id);
    expect(await query("graph.graph_annotation")).toHaveLength(0);
    expect(await query("scflow.note")).toHaveLength(1);
  } finally { await core.disposeDocument("doc"); }
});

test("removing the note or the actor hides its graph annotation", async () => {
  const { core, locator, act, graph, actor } = await setup("notes-delete");
  try {
    const kept = await act<{ id: string }>("scflow/add_note", { annotated: actor, content: "A" });
    const gone = await act<{ id: string }>("scflow/add_note", { annotated: actor, content: "B" });
    await showNote(core.mcl, locator, graph, kept.id);
    await showNote(core.mcl, locator, graph, gone.id);
    await act("scflow/remove_note", { id: gone.id });
    expect((await projectAnnotations(core.mcl, locator, graph, "en")).map((a) => a.noteId)).toEqual([kept.id]);
    await act("scflow/delete_actor", { id: actor, cascade: true });
    expect(await projectAnnotations(core.mcl, locator, graph, "en")).toEqual([]);
  } finally { await core.disposeDocument("doc"); }
});

test("a note whose entity is not in the graph is not drawn", async () => {
  const { core, locator, act, graph } = await setup("notes-absent");
  try {
    await act("scflow/create_scope_type", { name: "Region" });
    const scope = await act<{ id: string }>("scflow/create_scope", { name: "North", type: "Region" });
    const note = await act<{ id: string }>("scflow/add_note", { annotated: scope.id, content: "Region" });
    await showNote(core.mcl, locator, graph, note.id);
    expect(await projectAnnotations(core.mcl, locator, graph, "en")).toEqual([]);
  } finally { await core.disposeDocument("doc"); }
});

test("a note on a line of a transformation drawn as an edge targets that edge", async () => {
  const { core, locator, act, graph, actor, query } = await setup("notes-line");
  try {
    const { addItemsToActor, createEdge, projectAnnotations, projectEdges, projectNodes, resolveContainer } = await import("scflow-graph-core");
    const [part] = ((await writeRecords(core.mcl, locator, { kind: "create", schema: "scflow.item_type", input: { name: { en: "Part" }, domain: "physical" } } as never)).after as Record<string, unknown>[]);
    const partId = String(part!.id);
    const nodes = await projectNodes(core.mcl, locator, graph, "en");
    const actorNode = nodes.find((n) => n.actorId === actor)!;
    const container = (await resolveContainer(core.mcl, locator, graph, actorNode!.id))!;
    const [product] = ((await writeRecords(core.mcl, locator, { kind: "create", schema: "scflow.item_type", input: { name: { en: "Product" }, domain: "physical" } } as never)).after as Record<string, unknown>[]);
    const [a, b] = await addItemsToActor(core.mcl, locator, graph, { itemTypeIds: [partId, String(product!.id)] }, container, { x: 0, y: 0 });
    const inner = await projectNodes(core.mcl, locator, graph, "en");
    const na = inner.find((n) => n.heldItemId === a)!.id;
    const nb = inner.find((n) => n.heldItemId === b)!.id;
    expect((await createEdge(core.mcl, locator, graph, na, nb)).length).toBe(1);
    const [line] = await query("scflow.transformation_line");
    const [edge] = (await projectEdges(core.mcl, locator, graph, "en")).filter((e) => e.kind === "transformation_line");
    const note = await act<{ id: string }>("scflow/add_note", { annotated: String(line!.id), content: "Cook 5 min" });
    await showNote(core.mcl, locator, graph, note.id);
    const views = await projectAnnotations(core.mcl, locator, graph, "en");
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ noteId: note.id, text: "Cook 5 min", target: { type: "edge", id: edge!.id } });
  } finally { await core.disposeDocument("doc"); }
});

test("an edge is projected with defaults, then its saved geometry", async () => {
  const { core, locator, act, graph, actor, query } = await setup("edge-look");
  try {
    const { addCreatedToGraph, projectEdges, shapeEdge, snapshotModel } = await import("scflow-graph-core");
    const before = await snapshotModel(core.mcl, locator);
    const other = await act<{ id: string }>("scflow/create_actor", { name: "Depot", type: (await query("scflow.actor_type"))[0]!.id });
    await act("scflow/create_flow", await withDefaultItem(core.mcl, locator, { source: actor, destination: other.id }));
    await addCreatedToGraph(core.mcl, locator, graph, before);
    const [edge] = await projectEdges(core.mcl, locator, graph, "en");
    expect(edge).toMatchObject({ lineStyle: "solid", bidirectional: false });
    expect(edge!.color).toBeUndefined();
    expect(edge!.taxiTurn).toBe(0.5);
    await shapeEdge(core.mcl, locator, graph, edge!, { taxi_turn: 0.25 });
    // The two-way arrow comes from the flow itself, edited through scflow/update_flow.
    await act("scflow/update_flow", { id: edge!.flowIds![0], bidirectional: true });
    expect((await projectEdges(core.mcl, locator, graph, "en"))[0]).toMatchObject({ bidirectional: true, taxiTurn: 0.25 });
    // A note on a flow targets the edge that draws it.
    const note = await act<{ id: string }>("scflow/add_note", { annotated: edge!.flowIds![0], content: "Weekly" });
    await showNote(core.mcl, locator, graph, note.id);
    expect((await projectAnnotations(core.mcl, locator, graph, "en"))[0]!.target).toEqual({ type: "edge", id: edge!.id });
  } finally { await core.disposeDocument("doc"); }
});

test("a note keeps its text alignment; a node keeps its declared size", async () => {
  const { core, locator, act, graph, actor } = await setup("notes-align-size");
  try {
    const note = await act<{ id: string }>("scflow/add_note", { annotated: actor, content: "Hello" });
    await showNote(core.mcl, locator, graph, note.id);
    expect((await projectAnnotations(core.mcl, locator, graph, "en"))[0]!.align).toBe("left");
    await act("graph/place_note_annotation", { graph, note: note.id, align: "center" });
    expect((await projectAnnotations(core.mcl, locator, graph, "en"))[0]!.align).toBe("center");
    expect((await shownNoteAligns(core.mcl, locator, graph)).get(note.id)).toBe("center");
    const [node] = await projectNodes(core.mcl, locator, graph, "en");
    expect(node!.width).toBeUndefined();
    await executeModelAction(core.mcl, locator, "graph/place_node", { graph, actor, x: 10, y: 20, width: 240, height: 90 });
    expect((await projectNodes(core.mcl, locator, graph, "en"))[0]).toMatchObject({ x: 10, y: 20, width: 240, height: 90 });
  } finally { await core.disposeDocument("doc"); }
});
