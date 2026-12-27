import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime, ensureDefaultItem } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, projectNodes, projectEdges } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";
import { writeRecords } from "./helpers/records";

async function setup(area: string) {
  const core = createScflowTestRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const query = async (command: unknown) => (await writeRecords(core.mcl, locator, command)).after as Record<string, unknown>[];
  const handlers = new Map<string, (event: any) => any>();
  let selections: any[] = [];
  const emitted: Array<{ event: string; payload: any }> = [];
  let bindings: any;
  const ctx = {
    useApi: () => ({ model: { get: () => ({ activeDocId: "doc" }), subscribe: () => () => {} }, registerExtension: () => () => {} }),
    ui: { define: (value: unknown) => { bindings = value; } },
    selection: { currentAll: { get: () => [], subscribe: () => () => {} }, subscribe: () => () => {}, get: () => selections[0] ?? null, getAll: () => selections, prune: () => {}, set: (_scope: unknown, value: any) => { selections = value ? Array.isArray(value) ? value : [value] : []; } },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    on: () => {},
    emit: (event: string, payload: unknown) => void emitted.push({ event, payload }),
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const context = { tabId: "graph-tab", params: { docId: "doc" } };
  const invoke = async (name: string, payload: unknown) => {
    const handler = handlers.get(name);
    if (!handler) throw new Error(`Missing ${name}`);
    await handler({ payload: { docId: "doc", context, ...payload as object } });
  };
  return { core, locator, query, invoke, emitted, context, selected: () => selections, highlighted: () => bindings.values.graphSelectedIds.get(context) };
}

test("each repeated item drop selects only the new representation, with item properties first", async () => {
  const s = await setup("new-item-node-selection");
  try {
    const [type] = await s.query({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
    const [actor] = await s.query({ kind: "create", schema: "scflow.actor", input: { name: "Plant", type: type?.id } });
    const [itemType] = await s.query({ kind: "create", schema: "scflow.item_type", input: { name: { en: "Product" }, domain: "physical" } });
    const [item] = await s.query({ kind: "create", schema: "scflow.item", input: { name: "Product", type: itemType?.id } });
    const graph = await ensureGraph(s.core.mcl, s.locator);
    const [parent] = await placeActors(s.core.mcl, s.locator, graph, [String(actor?.id)], { x: 0, y: 0 });
    const drop = { targetNodeId: parent, items: [{ id: String(item?.id), kind: "scflow/item", source: { params: { docId: "doc" } } }], position: { x: 20, y: 30 } };
    await s.invoke("scflow/graph.drop", drop);
    const first = s.highlighted();
    expect(first).toHaveLength(1);
    expect(s.selected().map((entry) => entry.kind)).toEqual(["core-plugin:held_item"]);
    expect(s.selected()[0].context.itemIds).toEqual([item?.id]);
    await s.invoke("scflow/graph.drop", drop);
    const second = s.highlighted();
    expect(second).toHaveLength(1);
    expect(second[0]).not.toBe(first[0]);
    expect((await projectNodes(s.core.mcl, s.locator, graph, "en")).filter((node) => node.kind === "held_item")).toHaveLength(2);
    expect(await s.query({ kind: "query", schema: "scflow.held_item" })).toHaveLength(1);
  } finally { await s.core.disposeDocument("doc"); }
});

test("edge creation replaces node selection with the new flow and its edge", async () => {
  const s = await setup("new-edge-selection");
  try {
    const [type] = await s.query({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical", "information"] } });
    const actors = await s.query({ kind: "create", schema: "scflow.actor", input: [{ name: "A", type: type?.id }, { name: "B", type: type?.id }] });
    const graph = await ensureGraph(s.core.mcl, s.locator);
    const [source, target] = await placeActors(s.core.mcl, s.locator, graph, actors.map((actor) => String(actor.id)), { x: 0, y: 0 });
    // Each gesture between the same two actors carries another item: two flows cannot link the same held items.
    await ensureDefaultItem(s.core.mcl, s.locator);
    const [crate] = await s.query({ kind: "create", schema: "scflow.item", input: { name: "Crate", type: "Default type (physical)" } });
    // The source shows a held item: without one, linking the two actors would create a route.
    await s.invoke("scflow/graph.drop", { targetNodeId: source, items: [{ id: String(crate?.id), kind: "scflow/item", source: { params: { docId: "doc" } } }], position: { x: 20, y: 30 } });
    await s.invoke("scflow/graph.select", { nodeId: source });
    await s.invoke("scflow/graph.edge.create", { source, target });
    const edges = await projectEdges(s.core.mcl, s.locator, graph, "en");
    expect(edges).toHaveLength(1);
    expect(s.selected().map((entry) => entry.kind)).toEqual(["core-plugin:flow", "scflow:missing_route", "scflow:edge_geometry"]);
    expect(s.selected()[0].ids).toEqual([edges[0]!.flowId]);
    expect(s.highlighted().sort()).toEqual(edges.map((edge) => edge.id).sort());
    // A second flow has its own edge: it is selected alone.
    await s.invoke("scflow/graph.edge.create", { source, target });
    const added = (await projectEdges(s.core.mcl, s.locator, graph, "en")).filter((edge) => edge.id !== edges[0]!.id);
    expect(added).toHaveLength(1);
    expect(s.selected().map((entry) => entry.kind)).toEqual(["core-plugin:flow", "scflow:missing_route", "scflow:edge_geometry"]);
    expect(s.selected()[0].ids).toEqual([added[0]!.flowId]);
    expect(s.highlighted()).toEqual([added[0]!.id]);
  } finally { await s.core.disposeDocument("doc"); }
});
test("a type created with the \"+\" of a palette opens its editor, and two creations get two names", async () => {
  const s = await setup("new-type-edit");
  try {
    const context = { pluginId: "scflow", panelId: "type_palette", tabId: "graph-tab", params: { docId: "doc" } };
    await s.invoke("scflow/palette.add", { sectionId: "actor_types", context });
    await s.invoke("scflow/palette.add", { sectionId: "actor_types", context });
    const types = await s.query({ kind: "query", schema: "scflow.actor_type" });
    expect(new Set(types.map((type) => JSON.stringify(type.name))).size).toBe(types.length);
    const edits = s.emitted.filter((entry) => entry.event === "shell/palette.editText");
    expect(edits.map((entry) => entry.payload)).toEqual(types.map((type) => ({ pluginId: "scflow", panelId: "type_palette", sectionId: "actor_types", id: type.id })));
  } finally { await s.core.disposeDocument("doc"); }
});

test("an actor dropped on a graph opens its editor, with a name that is free", async () => {
  const s = await setup("new-actor-edit");
  try {
    const [type] = await s.query({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
    const drop = { items: [{ id: String(type?.id), kind: "scflow/actor_type", source: { params: { docId: "doc" } } }], position: { x: 20, y: 30 } };
    await s.invoke("scflow/graph.drop", drop);
    await s.invoke("scflow/graph.drop", drop);
    const graph = await ensureGraph(s.core.mcl, s.locator);
    const nodes = (await projectNodes(s.core.mcl, s.locator, graph, "en")).filter((node) => node.kind === "actor");
    expect(nodes).toHaveLength(2);
    const edits = s.emitted.filter((entry) => entry.event === "shell/graph.editText").map((entry) => entry.payload);
    expect(edits).toHaveLength(2);
    expect(edits.map((edit) => edit.id).sort()).toEqual(nodes.map((node) => node.id).sort());
    expect(edits.every((edit) => edit.tabId === "graph-tab")).toBe(true);
    expect(new Set(nodes.map((node) => node.label)).size).toBe(2);
  } finally { await s.core.disposeDocument("doc"); }
});

test("a double-click opens the graph of an actor or of a held item, and edits the text of any other node", async () => {
  const s = await setup("node-open");
  try {
    const [type] = await s.query({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
    const [actor] = await s.query({ kind: "create", schema: "scflow.actor", input: { name: "Plant", type: type?.id } });
    const graph = await ensureGraph(s.core.mcl, s.locator);
    const [node] = await placeActors(s.core.mcl, s.locator, graph, [String(actor?.id)], { x: 0, y: 0 });
    await s.invoke("scflow/graph.node.open", { nodeId: node });
    expect(s.emitted.find((entry) => entry.event === "scflow/graph.open")?.payload.actorId).toBe(String(actor?.id));
    const [itemType] = await s.query({ kind: "create", schema: "scflow.item_type", input: { name: { en: "Part" }, domain: "physical" } });
    const [item] = await s.query({ kind: "create", schema: "scflow.item", input: { name: "Bolt", type: itemType?.id } });
    const [held] = await s.query({ kind: "create", schema: "scflow.held_item", input: { holder: actor?.id, item: item?.id } });
    const [box] = await s.query({ kind: "create", schema: "graph.graph_node", input: { graph, kind: "held_item", held_item: held?.id, x: 0, y: 0 } });
    await s.invoke("scflow/graph.node.open", { nodeId: String(box?.id) });
    expect(s.emitted.at(-1)?.payload.itemId).toBe(String(item?.id));
    await s.invoke("scflow/graph.node.open", { nodeId: "other" });
    expect(s.emitted.find((entry) => entry.event === "shell/graph.editText")?.payload).toEqual({ id: "other", tabId: "graph-tab" });
  } finally { await s.core.disposeDocument("doc"); }
});

test("a double-click on an entity card opens the graph of its actor, route or item", async () => {
  const s = await setup("palette-open");
  try {
    for (const [sectionId, named] of [["actor_type/t", "actorId"], ["route_type/t", "routeId"], ["item_type/t", "itemId"]] as const) {
      await s.invoke("scflow/palette.open", { sectionId, id: "x" });
      expect(s.emitted.at(-1)).toEqual({ event: "scflow/graph.open", payload: { docId: "doc", context: { tabId: undefined }, [named]: "x" } });
    }
  } finally { await s.core.disposeDocument("doc"); }
});
