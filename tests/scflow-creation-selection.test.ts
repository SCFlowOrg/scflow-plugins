import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime } from "./helpers/runtime";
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
  let bindings: any;
  const ctx = {
    useApi: () => ({ model: { get: () => ({ activeDocId: "doc" }), subscribe: () => () => {} }, registerExtension: () => () => {} }),
    ui: { define: (value: unknown) => { bindings = value; } },
    selection: { subscribe: () => () => {}, get: () => selections[0] ?? null, getAll: () => selections, prune: () => {}, set: (_scope: unknown, value: any) => { selections = value ? Array.isArray(value) ? value : [value] : []; } },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    on: () => {},
    emit: () => {},
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const context = { tabId: "graph-tab", params: { docId: "doc" } };
  const invoke = async (name: string, payload: unknown) => {
    const handler = handlers.get(name);
    if (!handler) throw new Error(`Missing ${name}`);
    await handler({ payload: { docId: "doc", context, ...payload as object } });
  };
  return { core, locator, query, invoke, context, selected: () => selections, highlighted: () => bindings.values.graphSelectedIds.get(context) };
}

test("each repeated item drop selects only the new representation, with item properties first", async () => {
  const s = await setup("new-item-node-selection");
  try {
    const [type] = await s.query({ kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
    const [actor] = await s.query({ kind: "create", schema: "scflow.actor", input: { display_name: { en: "Plant" }, type: type?.id } });
    const [itemType] = await s.query({ kind: "create", schema: "scflow.item_type", input: { display_name: { en: "Product" }, domain: "physical" } });
    const [item] = await s.query({ kind: "create", schema: "scflow.item", input: { display_name: { en: "Product" }, type: itemType?.id } });
    const graph = await ensureGraph(s.core.mcl, s.locator);
    const [parent] = await placeActors(s.core.mcl, s.locator, graph, [String(actor?.id)], { x: 0, y: 0 });
    const drop = { targetNodeId: parent, items: [{ id: String(item?.id), kind: "scflow/item", source: { params: { docId: "doc" } } }], position: { x: 20, y: 30 } };
    await s.invoke("scflow/graph.drop", drop);
    const first = s.highlighted();
    expect(first).toHaveLength(1);
    expect(s.selected().map((entry) => entry.kind)).toEqual(["core-plugin:item", "core-plugin:item_at_actor"]);
    expect(s.selected()[0].ids).toEqual([item?.id]);
    await s.invoke("scflow/graph.drop", drop);
    const second = s.highlighted();
    expect(second).toHaveLength(1);
    expect(second[0]).not.toBe(first[0]);
    expect((await projectNodes(s.core.mcl, s.locator, graph, "en")).filter((node) => node.kind === "item_at_actor")).toHaveLength(2);
    expect(await s.query({ kind: "query", schema: "scflow.item_at_actor" })).toHaveLength(1);
  } finally { await s.core.disposeDocument("doc"); }
});

test("edge creation replaces node selection with the new flow and graph edge", async () => {
  const s = await setup("new-edge-selection");
  try {
    const [type] = await s.query({ kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical", "information"] } });
    const actors = await s.query({ kind: "create", schema: "scflow.actor", input: [{ display_name: { en: "A" }, type: type?.id }, { display_name: { en: "B" }, type: type?.id }] });
    const graph = await ensureGraph(s.core.mcl, s.locator);
    const [source, target] = await placeActors(s.core.mcl, s.locator, graph, actors.map((actor) => String(actor.id)), { x: 0, y: 0 });
    await s.invoke("scflow/graph.select", { nodeId: source });
    await s.invoke("scflow/graph.edge.create", { source, target });
    const edges = await projectEdges(s.core.mcl, s.locator, graph, "en");
    expect(edges).toHaveLength(1);
    expect(s.selected().map((entry) => entry.kind)).toEqual(["core-plugin:flow", "core-plugin:graph_edge"]);
    expect(s.selected()[0].ids.sort()).toEqual(edges.map((edge) => edge.flowId).sort());
    expect(s.highlighted().sort()).toEqual(edges.map((edge) => edge.id).sort());
    await s.invoke("scflow/graph.edge.create", { source, target });
    expect(s.highlighted()).toHaveLength(1);
    expect(s.highlighted().some((id: string) => edges.some((edge) => edge.id === id))).toBe(false);
  } finally { await s.core.disposeDocument("doc"); }
});