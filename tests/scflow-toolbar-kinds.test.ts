import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime } from "./helpers/runtime";
import { ensureGraph, executeModelAction, placeActors, projectNodes } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";
import { writeRecords } from "./helpers/records";

type Row = Record<string, any>;

/** The SCFLOW graph plugin over a runtime, with three actors A, B, C placed in one graph. */
async function setup() {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  const query = async (command: unknown) => (await writeRecords(core.mcl, locator, command)).after as Row[];
  const act = (id: string, params: Row) => executeModelAction<Row>(core.mcl, locator, id, params);
  const handlers = new Map<string, (event: any) => any>();
  let selections: any[] = [];
  let bindings: any;
  const choices: Array<{ title: string; message?: string; choices: Array<{ id: string; label: string }> }> = [];
  /** Answers of the next dialogs, in order; else "model" when offered, else "ok". */
  const answers: string[] = [];
  const ctx = {
    useApi: () => ({ model: { get: () => ({ activeDocId: "doc" }), subscribe: () => () => {} }, registerExtension: () => () => {} }),
    ui: { define: (value: unknown) => { bindings = value; }, registerPropertyForm: () => () => {} },
    selection: {
      subscribe: () => () => {}, get: () => selections[0] ?? null, getAll: () => selections, prune: () => {},
      set: (_scope: unknown, value: any) => { selections = value ? Array.isArray(value) ? value : [value] : []; },
      currentAll: { get: () => selections, subscribe: () => () => {} },
    },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    on: () => {},
    emit: () => {},
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const context = { tabId: "graph-tab", params: { docId: "doc" } };
  const services = { dialogs: { choose: async (o: { title: string; message?: string; choices: Array<{ id: string; label: string }> }) => { choices.push(o); return answers.shift() ?? (o.choices.some((c) => c.id === "model") ? "model" : "ok"); } } };
  const invoke = async (name: string, payload: unknown) => {
    const handler = handlers.get(name);
    if (!handler) throw new Error(`Missing ${name}`);
    await handler({ payload: { docId: "doc", context, ...payload as object }, services });
  };
  const plant = await act("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const actors: Row[] = [];
  for (const name of ["A", "B", "C"]) actors.push(await act("scflow/create_actor", { name: name, type: plant.id }));
  const graph = await ensureGraph(core.mcl, locator);
  const nodes = await placeActors(core.mcl, locator, graph, actors.map((a) => String(a.id)), { x: 0, y: 0 }) as [string, string, string];
  const road = await act("scflow/create_route_type", { name: "Road", domains: ["physical"] });
  const part = await act("scflow/create_item_type", { name: "Part", domain: "physical" });
  /** A flow carrying a new part from one actor to another. */
  const flow = async (from: number, to: number, name: string) => {
    const item = await act("scflow/create_item", { name: name, type: part.id });
    for (const a of actors) await act("scflow/hold_item", { holder: a.id, item: item.id });
    const created = await act("scflow/create_flow", { source: actors[from]!.id, destination: actors[to]!.id, item: item.id });
    return String(created.id);
  };
  const refresh = () => invoke("scflow/graph.refresh", {});
  const drawn = () => bindings.graphEdges.graphEdges.get(context) as Row[];
  return {
    core, locator, query, act, invoke, context, graph, actors, nodes, road, part, flow, refresh, drawn, choices, answers,
    bindings: () => bindings,
    selected: () => selections,
    highlighted: () => bindings.values.graphSelectedIds.get(context) as string[],
  };
}

/** The buttons each kind of graph shows or hides, as the toolbar reads them. */
const PER_KIND = ["laneOrientationState", "toggleContentState", "actorGraphState", "productGraphState", "removeProductState", "removeFromGraphState"];
async function shownOn(s: Awaited<ReturnType<typeof setup>>, context: unknown) {
  s.bindings().states.laneOrientationState.get(context);
  await s.invoke("scflow/graph.refresh", { context });
  return PER_KIND.filter((name) => s.bindings().states[name].get(context).visible);
}

test("each kind of graph shows its own buttons", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  const item = (await s.query({ kind: "query", schema: "scflow.item" }))[0]!.id as string;
  await ensureGraph(s.core.mcl, s.locator, "Inside", "left-to-right", "graph:2", String(s.actors[0]!.id));
  await ensureGraph(s.core.mcl, s.locator, "Product", "left-to-right", "graph:3", undefined, [item]);
  const at = (viewKey: string) => ({ tabId: viewKey, params: { docId: "doc", viewKey } });
  expect(await shownOn(s, s.context)).toEqual(["laneOrientationState", "toggleContentState", "removeFromGraphState"]);
  expect(await shownOn(s, at("graph:2"))).toEqual(["actorGraphState"]);
  expect(await shownOn(s, at("graph:3"))).toEqual(["toggleContentState", "productGraphState", "removeProductState"]);
  // Only the network says it is empty.
  expect([s.context, at("graph:2"), at("graph:3")].map((context) => s.bindings().values.graphEmptyText.get(context))).toEqual(["graph.empty", "", ""]);
});

test("the Delete key removes an actor from the network and keeps it in the model", async () => {
  const s = await setup();
  await s.refresh();
  await s.invoke("scflow/graph.remove", { nodeIds: [s.nodes[0]] });
  expect(await s.query({ kind: "query", schema: "scflow.actor" })).toHaveLength(3);
  expect(await s.query({ kind: "query", schema: "graph.graph_node" })).toHaveLength(2);
  expect(s.choices).toEqual([]);
});

test("the graph of a product closes an actor in place and follows more items", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(1, 2, "Nut");
  const [bolt, nut] = (await s.query({ kind: "query", schema: "scflow.item" })).map((row) => String(row.id)) as [string, string];
  const graph = await ensureGraph(s.core.mcl, s.locator, "Product", "left-to-right", "graph:3", undefined, [bolt]);
  const nodes = () => projectNodes(s.core.mcl, s.locator, graph, "en");
  const actorId = String(s.actors[0]!.id);
  const open = (await nodes()).find((node) => node.actorId === actorId)!;
  await s.act("graph/set_actor_content", { graph, actors: [actorId], shown: false });
  const closed = await nodes();
  expect(closed.find((node) => node.id === open.id)).toMatchObject({ closed: true, x: open.x, y: open.y });
  expect(closed.some((node) => node.parentId === open.id)).toBe(false);
  await s.act("graph/set_actor_content", { graph, actors: [actorId], shown: true });
  expect((await nodes()).some((node) => node.parentId === open.id)).toBe(true);
  await s.act("graph/add_product", { graph, item: nut });
  expect((await nodes()).some((node) => node.itemId === nut)).toBe(true);
  await s.act("graph/remove_product", { graph, item: nut });
  expect((await nodes()).some((node) => node.itemId === nut)).toBe(false);
  await expect(s.act("graph/remove_product", { graph, item: bolt })).rejects.toThrow();
});
