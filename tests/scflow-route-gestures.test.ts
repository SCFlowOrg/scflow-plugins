import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime } from "./helpers/runtime";
import { ensureGraph, executeModelAction, impactLines, inspectDelete, placeActors, placeRouteContent, projectEdges, targetsFromGraph, projectNodes } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";
import { writeRecords } from "./helpers/records";
import uiManifest from "../plugins/scflow/ui.json";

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
  const emitted: Array<{ event: string; payload: any }> = [];
  const choices: Array<{ title: string; message?: string; choices: Array<{ id: string; label: string }> }> = [];
  /** Answers of the next dialogs, in order; else "model" when offered, else "ok". */
  const answers: string[] = [];
  const forms: Array<{ title: string; message?: string; fields: Array<{ key: string; options?: string[] }>; values?: Row }> = [];
  /** Answers of the next forms, in order; else the form is cancelled. */
  const formAnswers: Row[] = [];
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
    emit: (event: string, payload: unknown) => { emitted.push({ event, payload }); },
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const context = { tabId: "graph-tab", params: { docId: "doc" } };
  const services = { dialogs: { choose: async (o: { title: string; message?: string; choices: Array<{ id: string; label: string }> }) => { choices.push(o); return answers.shift() ?? (o.choices.some((c) => c.id === "model") ? "model" : "ok"); }, form: async (o: (typeof forms)[number]) => { forms.push(o); return formAnswers.shift() ?? null; } } };
  const invoke = async (name: string, payload: unknown) => {
    const handler = handlers.get(name);
    if (!handler) throw new Error(`Missing ${name}`);
    await handler({ payload: { docId: "doc", context, ...payload as object }, services });
  };
  const plant = await act("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const actors: Row[] = [];
  for (const name of ["A", "B", "C"]) actors.push(await act("scflow/create_actor", { name: name, type: plant.id }));
  const graph = await ensureGraph(core.mcl, locator);
  // A new network graph shows the physical domain only: this test reads them all.
  await executeModelAction(core.mcl, locator, "graph/set_domains", { graph, domains: [] });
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
    core, locator, query, act, invoke, context, graph, actors, nodes, road, part, flow, refresh, drawn, choices, answers, forms, formAnswers, emitted,
    bindings: () => bindings,
    selected: () => selections,
    highlighted: () => bindings.values.graphSelectedIds.get(context) as string[],
  };
}

type Form = { id: string; selection: string; order: number; fields: Array<{ key: string; order: number }> | unknown };
const propertyForms = (uiManifest as unknown as { propertyForms: Form[] }).propertyForms;

/** The sections of the properties panel for a selection, in their order, as the manifest declares them. */
function expectSections(selected: Array<{ kind: string }>, ids: string[]) {
  const shown = selected.flatMap((entry) => propertyForms.filter((form) => form.selection === entry.kind));
  expect([...shown].sort((a, b) => a.order - b.order).map((form) => form.id)).toEqual(ids);
  // The order is the one of the selection too.
  expect(shown.map((form) => form.id)).toEqual(ids);
}

test("the properties of a flow start with its type", () => {
  const fields = propertyForms.find((form) => form.id === "flow")!.fields as Array<{ key: string; order: number }>;
  expect([...fields].sort((a, b) => a.order - b.order)[0]!.key).toBe("type");
});

const routeTypeDrop = (s: Awaited<ReturnType<typeof setup>>, target: string) =>
  s.invoke("scflow/graph.drop", { targetNodeId: target, items: [{ id: String(s.road.id), kind: "scflow/route_type", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });

test("a route type dropped on an actor creates a route with a stop there, selected; a route dropped on another adds a stop", async () => {
  const s = await setup();
  await routeTypeDrop(s, s.nodes[0]);
  const [route] = await s.query({ kind: "query", schema: "scflow.route" });
  expect(route!.name).toEqual("Road: A");
  expect(s.selected().map((e) => [e.kind, e.ids])).toEqual([["core-plugin:route", [route!.id]], ["scflow:route_view", [route!.id]]]);
  await s.invoke("scflow/graph.drop", { targetNodeId: s.nodes[1], items: [{ id: String(route!.id), kind: "scflow/route", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });
  const stops = (await s.query({ kind: "query", schema: "scflow.route_stop" })).sort((a, b) => a.sequence - b.sequence);
  expect(stops.map((x) => x.actor)).toEqual([s.actors[0]!.id, s.actors[1]!.id]);
  // The two stops are drawn as one leg, and the route is highlighted on it.
  await s.refresh();
  const legs = s.drawn().filter((e) => e.kind === "route_leg");
  expect(legs.map((e) => [e.source, e.target])).toEqual([[s.nodes[0], s.nodes[1]]]);
  await s.invoke("scflow/graph.edge.select", { edgeId: legs[0]!.id });
  expect(s.selected().map((e) => e.kind)).toEqual(["core-plugin:route", "scflow:route_view", "scflow:edge_geometry"]);
  expectSections(s.selected(), ["route", "route_view", "edge_geometry"]);
  expect(s.highlighted()).toEqual([legs[0]!.id]);
});

test("a route type dropped on one of several selected actors creates a round trip in the order they were picked", async () => {
  const s = await setup();
  await s.invoke("scflow/graph.select", { nodeIds: [s.nodes[2], s.nodes[0], s.nodes[1]] });
  await routeTypeDrop(s, s.nodes[0]);
  const stops = (await s.query({ kind: "query", schema: "scflow.route_stop" })).sort((a, b) => a.sequence - b.sequence);
  expect(stops.map((x) => x.actor)).toEqual([s.actors[2]!.id, s.actors[0]!.id, s.actors[1]!.id]);
  const [route] = await s.query({ kind: "query", schema: "scflow.route" });
  expect(route!.name).toEqual("Road: C → A → B");
});

test("a tap on a grouped edge selects all its flows; its menu turns the group into a route and takes it off", async () => {
  const s = await setup();
  const bolt = await s.flow(0, 1, "Bolt");
  const nut = await s.flow(1, 0, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  expect(group).toMatchObject({ kind: "flow_group", arrows: "both" });
  await s.invoke("scflow/graph.edge.select", { edgeId: group!.id });
  expect(s.selected().map((e) => e.kind)).toEqual(["scflow:flow_group", "core-plugin:flow", "scflow:missing_route", "scflow:edge_geometry"]);
  expectSections(s.selected(), ["flow_group", "flow", "missing_route", "edge_geometry"]);
  expect(s.selected()[1].ids.sort()).toEqual([bolt, nut].sort());
  expect(s.highlighted()).toEqual([group!.id]);
  // The panel: domain, and the flow table with one row per flow.
  const formContext = { selection: s.selected()[0] };
  expect(s.bindings().values.flowGroupValues.get(formContext)).toEqual([expect.objectContaining({ domain: "flow_domain.physical" })]);
  const table = await s.bindings().tables.flowGroupFlows.getRows({ offset: 0, limit: 50 }, formContext);
  expect(table.rows.map((r: Row) => [r.direction, r.item])).toEqual([["A → B", "Bolt"], ["B → A", "Nut"]]);
  // A row opens its flow.
  await s.invoke("scflow/edgeFlows.open", { rowId: nut });
  expect(s.selected()).toEqual([expect.objectContaining({ kind: "core-plugin:flow", ids: [nut] })]);
  // Turn into a route: both directions make a bidirectional route.
  const at = { ...s.context, edgeId: group!.id };
  expect(s.bindings().states.edgeRemoveRouteState.get(at)).toEqual({ visible: false });
  s.answers.push(String(s.road.id));
  await s.invoke("scflow/edgeMenu.createRoute", at);
  const [route] = await s.query({ kind: "query", schema: "scflow.route" });
  expect(route).toMatchObject({ bidirectional: true, name: "Road: A ↔ B" });
  expect((await s.query({ kind: "query", schema: "scflow.flow" })).map((f) => f.route)).toEqual([route!.id, route!.id]);
  expect(s.drawn().map((e) => e.kind)).toEqual(["route_leg"]);
});


test("a flow drawn from an actor that shows content is selected and highlighted on its held item", async () => {
  const s = await setup();
  // Two items held by both actors: each gesture carries one.
  for (const name of ["Bolt", "Nut"]) {
    const item = await s.act("scflow/create_item", { name, type: s.part.id });
    for (const a of s.actors) await s.act("scflow/hold_item", { holder: a.id, item: item.id });
  }
  await s.act("scflow/create_item", { name: "Tray", type: s.part.id });
  await showItem(s, s.nodes[0], "Tray");
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[0], target: s.nodes[1] });
  const first = s.drawn().map((e) => e.id);
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[0], target: s.nodes[1] });
  const added = s.drawn().filter((e) => !first.includes(e.id));
  expect(added).toHaveLength(1);
  expect(s.selected().map((e) => e.kind)).toEqual(["core-plugin:flow", "scflow:missing_route", "scflow:edge_geometry"]);
  expect(s.highlighted()).toEqual([added[0]!.id]);
});

test("linking two actors that show no content creates a route of the single route type, and selects it", async () => {
  const s = await setup();
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[0], target: s.nodes[1] });
  const [route] = await s.query({ kind: "query", schema: "scflow.route" });
  expect(route).toMatchObject({ name: "Road: A → B" });
  expect(await s.query({ kind: "query", schema: "scflow.flow" })).toEqual([]);
  const [leg] = s.drawn();
  expect(leg).toMatchObject({ kind: "route_leg", source: s.nodes[0], target: s.nodes[1] });
  expect(s.selected().map((e) => e.kind)).toEqual(["core-plugin:route", "scflow:route_view"]);
  // A double-click on the leg opens the graph of its route.
  await s.invoke("scflow/graph.edge.open", { edgeId: leg!.id });
  expect(s.emitted.at(-1)).toMatchObject({ event: "scflow/graph.open", payload: { routeId: route!.id } });
});

test("the bend of a group creates its record; deleting a leg shows the flows kept off the route", async () => {
  const s = await setup();
  const bolt = await s.flow(0, 1, "Bolt");
  const nut = await s.flow(0, 1, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  await s.invoke("scflow/graph.edge.route", { edgeId: group!.id, route: { taxiTurn: 0.3 } });
  const [routed] = s.drawn();
  // The first edit creates the record; the edge keeps its identity.
  expect(routed).toMatchObject({ id: group!.id, kind: "flow_group", taxiTurn: 0.3 });
  expect(await s.query({ kind: "query", schema: "graph.graph_edge" })).toEqual([expect.objectContaining({ kind: "flow_group", taxi_turn: 0.3 })]);
  await s.invoke("scflow/graph.edge.select", { edgeId: group!.id });
  const geometry = s.selected().find((e) => e.kind === "scflow:edge_geometry");
  await s.invoke("scflow/edgeGeometry.set", { key: "layout_correction", value: "against" });
  expect(s.bindings().values.edgeGeometryValues.get({ selection: geometry })).toEqual([expect.objectContaining({ layout_correction: "against" })]);
  expect(s.drawn()[0]).toMatchObject({ taxiTurn: 0.3 });
  expect(await s.query({ kind: "query", schema: "graph.graph_edge" })).toHaveLength(1);
  await s.act("scflow/create_route_from_flows", { flows: [bolt, nut], route_type: s.road.id, name: "Shuttle" });
  const edges = await projectEdges(s.core.mcl, s.locator, s.graph, "en");
  const leg = edges.find((e) => e.kind === "route_leg")!;
  const targets = targetsFromGraph(await projectNodes(s.core.mcl, s.locator, s.graph, "en"), edges, [], [leg.id]);
  expect(targets).toEqual([{ schema: "route", ref: leg.routeId! }]);
  const impact = await inspectDelete(s.core.mcl, s.locator, targets);
  expect(impact.targets.map((t) => t.label)).toEqual(["Shuttle"]);
  expect(impactLines(impact)).toEqual([{ key: "delete.impact.routeStops", count: 2 }, { key: "delete.impact.flowsOffRoute", count: 2 }]);
  // On the network the Delete key removes from the graph, and an edge is drawn from the model: nothing goes.
  await s.invoke("scflow/graph.remove", { edgeIds: [leg.id] });
  expect(await s.query({ kind: "query", schema: "scflow.route" })).toHaveLength(1);
  // Deleting a leg from the model deletes its route only: the flows are back in a group.
  await s.refresh();
  await s.invoke("scflow/graph.edge.select", { edgeId: leg.id });
  await s.invoke("scflow/delete", {});
  expect(await s.query({ kind: "query", schema: "scflow.route" })).toEqual([]);
  expect((await projectEdges(s.core.mcl, s.locator, s.graph, "en")).map((e) => e.kind)).toEqual(["flow_group"]);
});

test("the type palette lists route types of the domains of the graph and creates one in the only visible one", async () => {
  const s = await setup();
  await s.act("scflow/create_route_type", { name: "EDI", domains: ["information"] });
  await s.refresh();
  const tiles = () => (s.bindings().values.routeTypePaletteNodes.get(s.context) as Row[]).map((n) => n.label);
  expect(tiles()).toEqual(["EDI", "Road"]);
  // The graph shows no physical domain: the palettes follow it.
  await s.invoke("scflow/graph.domain.physical", {});
  expect(tiles()).toEqual(["EDI"]);
  await s.invoke("scflow/palette.add", { sectionId: "route_types" });
  const created = (await s.query({ kind: "query", schema: "scflow.route_type" })).find((t) => t.name.en === "Route type");
  expect(created).toMatchObject({ domains: ["information"] });
  expect(s.selected()).toEqual([expect.objectContaining({ kind: "core-plugin:route_type", ids: [created!.id] })]);
});

/** The actor and the item of both ends of a flow, read through its held items. */
async function heldItemsOf(s: Awaited<ReturnType<typeof setup>>, flow: Row) {
  const held = await s.query({ kind: "query", schema: "scflow.held_item" });
  return [flow.from_held_item, flow.to_held_item].map((id) => { const h = held.find((r) => r.id === (typeof id === "object" ? (id as Row).id : id))!; return [h.holder, h.item]; });
}

const itemDrop = (s: Awaited<ReturnType<typeof setup>>, edgeId: string, itemId: string) =>
  s.invoke("scflow/graph.drop", { targetEdgeId: edgeId, items: [{ id: itemId, kind: "scflow/item", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });

/** Shows the held item in the box of the actor: a link from it then draws a flow, not a route. */
const showItem = async (s: Awaited<ReturnType<typeof setup>>, nodeId: string, name: string) => {
  const item = (await s.query({ kind: "query", schema: "scflow.item", filters: { name } }))[0]!;
  await s.invoke("scflow/graph.drop", { targetNodeId: nodeId, items: [{ id: String(item.id), kind: "scflow/item", source: { params: { docId: "doc" } } }], position: { x: 20, y: 30 } });
};

test("an item dropped on a grouped edge makes a flow between its actors, selected inside the group", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  const screw = await s.act("scflow/create_item", { name: "Screw", type: s.part.id });
  const before = new Set((await s.query({ kind: "query", schema: "scflow.flow" })).map((f) => f.id));
  await itemDrop(s, group!.id, String(screw.id));
  const [flow] = (await s.query({ kind: "query", schema: "scflow.flow" })).filter((f) => !before.has(f.id));
  expect(flow).toBeDefined();
  expect(await heldItemsOf(s, flow!)).toEqual([[s.actors[0]!.id, screw.id], [s.actors[1]!.id, screw.id]]);
  const [after] = s.drawn();
  expect(after).toMatchObject({ kind: "flow_group" });
  // The graph draws no button and no counter on its edges.
  expect(["badge", "expandable", "expanded"].filter((key) => key in after!)).toEqual([]);
  expect(s.selected()).toEqual([expect.objectContaining({ kind: "core-plugin:flow", ids: [flow!.id] })]);
  expect(s.highlighted()).toEqual([after!.id]);
});

test("an item dropped on a leg makes a flow between its stops, on the route; a route type dropped on a group turns it into a route", async () => {
  const s = await setup();
  const bolt = await s.flow(1, 2, "Bolt");
  const nut = await s.flow(1, 2, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  await s.invoke("scflow/graph.drop", { targetEdgeId: group!.id, items: [{ id: String(s.road.id), kind: "scflow/route_type", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });
  const [route] = await s.query({ kind: "query", schema: "scflow.route" });
  expect((await s.query({ kind: "query", schema: "scflow.flow" })).map((f) => f.route)).toEqual([route!.id, route!.id]);
  expect(s.selected().map((e) => e.kind)).toEqual(["core-plugin:route", "scflow:route_view"]);
  const [leg] = s.drawn();
  expect(leg).toMatchObject({ kind: "route_leg", chainId: `route:${route!.id}` });
  const gear = await s.act("scflow/create_item", { name: "Gear", type: s.part.id });
  const before = new Set((await s.query({ kind: "query", schema: "scflow.flow" })).map((f) => f.id));
  await itemDrop(s, leg!.id, String(gear.id));
  const [flow] = (await s.query({ kind: "query", schema: "scflow.flow" })).filter((f) => !before.has(f.id));
  expect(flow).toMatchObject({ route: route!.id });
  expect(await heldItemsOf(s, flow!)).toEqual([[s.actors[1]!.id, gear.id], [s.actors[2]!.id, gear.id]]);
  expect(s.drawn().map((e) => e.kind)).toEqual(["route_leg"]);
  void bolt; void nut;
});

test("the context menu of an edge turns a group into a route", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.act("scflow/create_route_type", { name: "EDI", domains: ["information"] });
  await s.refresh();
  const [group] = s.drawn();
  const states = s.bindings().states;
  const at = { ...s.context, edgeId: group!.id, edgeIds: [group!.id] };
  expect(states.edgeCreateRouteState.get(at)).toEqual({ visible: true });
  // Only the route types of the group's domain are offered.
  s.answers.push(String(s.road.id));
  await s.invoke("scflow/edgeMenu.createRoute", at);
  expect(s.choices.at(-1)!.choices.map((c) => c.label)).toEqual(["Road", "delete.cancel"]);
  const [route] = await s.query({ kind: "query", schema: "scflow.route" });
  expect(route).toMatchObject({ route_type: s.road.id });
  const [leg] = s.drawn();
  expect(states.edgeCreateRouteState.get({ ...s.context, edgeId: leg!.id })).toEqual({ visible: false });
});

const flowTypeDrop = (s: Awaited<ReturnType<typeof setup>>, edgeId: string, typeId: unknown) =>
  s.invoke("scflow/graph.drop", { targetEdgeId: edgeId, items: [{ id: String(typeId), kind: "scflow/flow_type", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });

test("a flow type dropped on a grouped edge types its flows; one of another domain is refused with the reason", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.refresh();
  const order = await s.act("scflow/create_flow_type", { name: "Order", domain: "information" });
  await expect(flowTypeDrop(s, s.drawn()[0]!.id, order.id)).rejects.toThrow("domain of the item must be the domain of the flow type");
  const delivery = await s.act("scflow/create_flow_type", { name: "Delivery", domain: "physical" });
  await flowTypeDrop(s, s.drawn()[0]!.id, delivery.id);
  const flows = await s.query({ kind: "query", schema: "scflow.flow" });
  expect(flows.map((f) => f.type)).toEqual([delivery.id, delivery.id]);
});

test("a new flow takes the flow type selected in the palette", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.refresh();
  const delivery = await s.act("scflow/create_flow_type", { name: "Delivery", domain: "physical" });
  await s.invoke("scflow/palette.select", { sectionId: "flow_types", id: String(delivery.id) });
  const screw = await s.act("scflow/create_item", { name: "Screw", type: s.part.id });
  await itemDrop(s, s.drawn()[0]!.id, String(screw.id));
  const flows = await s.query({ kind: "query", schema: "scflow.flow" });
  expect(flows.map((f) => f.type ?? null).sort()).toEqual([delivery.id, null].sort());
});

test("a flow drawn between two actors takes the selected flow type, or is refused when no item of its domain fits", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.act("scflow/create_item", { name: "Tray", type: s.part.id });
  await showItem(s, s.nodes[1], "Tray");
  const order = await s.act("scflow/create_flow_type", { name: "Order", domain: "information" });
  await s.invoke("scflow/palette.select", { sectionId: "flow_types", id: String(order.id) });
  await expect(s.invoke("scflow/graph.edge.create", { source: s.nodes[1], target: s.nodes[2] })).rejects.toThrow("information domain");
  const delivery = await s.act("scflow/create_flow_type", { name: "Delivery", domain: "physical" });
  await s.invoke("scflow/palette.select", { sectionId: "flow_types", id: String(delivery.id) });
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[1], target: s.nodes[2] });
  const flows = await s.query({ kind: "query", schema: "scflow.flow" });
  expect(flows.map((f) => f.type ?? null).sort()).toEqual([delivery.id, null].sort());
});

const routeDrop = (s: Awaited<ReturnType<typeof setup>>, at: Row, id: unknown, kind: "route" | "route_type" = "route") =>
  s.invoke("scflow/graph.drop", { ...at, items: [{ id: String(id), kind: `scflow/${kind}`, source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });
const routesOf = (s: Awaited<ReturnType<typeof setup>>) => s.query({ kind: "query", schema: "scflow.route" });
const flowRoutes = async (s: Awaited<ReturnType<typeof setup>>) => (await s.query({ kind: "query", schema: "scflow.flow" })).map((f) => f.route ?? null);

test("a route dropped on a grouped edge takes all its flows, and the menu of a routed flow takes them off", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.refresh();
  const route = await s.act("scflow/create_route", { name: "Shuttle", route_type: s.road.id });
  for (const a of s.actors.slice(0, 2)) await s.act("scflow/add_route_stop", { route: route.id, actor: a.id });
  await routeDrop(s, { targetEdgeId: s.drawn().find((e) => e.kind === "flow_group")!.id }, route.id);
  expect(await flowRoutes(s)).toEqual([route.id, route.id]);
  expect(s.selected().map((e) => e.kind)).toEqual(["core-plugin:route", "scflow:route_view"]);
});

test("a route that does not serve the flows of an edge is refused and changes none", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.refresh();
  const route = await s.act("scflow/create_route", { name: "Elsewhere", route_type: s.road.id });
  for (const a of s.actors.slice(1)) await s.act("scflow/add_route_stop", { route: route.id, actor: a.id });
  await expect(routeDrop(s, { targetEdgeId: s.drawn().find((e) => e.kind === "flow_group")!.id }, route.id)).rejects.toThrow("stop");
  expect(await flowRoutes(s)).toEqual([null, null]);
});

test("the menu of a flow line on a route takes the flow off it", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await showItem(s, s.nodes[0], "Bolt");
  const route = await s.act("scflow/create_route", { name: "Shuttle", route_type: s.road.id });
  for (const a of s.actors) await s.act("scflow/add_route_stop", { route: route.id, actor: a.id });
  const [flow] = await s.query({ kind: "query", schema: "scflow.flow" });
  await s.act("scflow/set_flow_route", { id: flow!.id, route: route.id });
  await s.refresh();
  const line = s.drawn().find((e) => e.kind === "flow")!;
  const at = { ...s.context, edgeId: line.id };
  expect(s.bindings().states.edgeRemoveRouteState.get(at)).toEqual({ visible: true });
  await s.invoke("scflow/edgeMenu.removeRoute", at);
  expect(await flowRoutes(s)).toEqual([null]);
});

test("a route type dropped on the background creates an empty route and opens its graph", async () => {
  const s = await setup();
  await routeDrop(s, {}, s.road.id, "route_type");
  const [route] = await routesOf(s);
  expect(route).toMatchObject({ name: "Road", route_type: s.road.id });
  expect(await s.query({ kind: "query", schema: "scflow.route_stop" })).toEqual([]);
  expect(s.emitted.at(-1)).toMatchObject({ event: "scflow/graph.open", payload: { routeId: route!.id } });
});

const link = (s: Awaited<ReturnType<typeof setup>>, from: number, to: number) => s.invoke("scflow/graph.edge.create", { source: s.nodes[from], target: s.nodes[to] });
const routeTypes = () => ({ kind: "query", schema: "scflow.route_type" });

test("a link with no route type of a common domain creates one, named after the chosen domain", async () => {
  const s = await setup();
  await s.act("scflow/delete_route_type", { id: s.road.id });
  await link(s, 0, 1);
  // Cancelled: nothing is written.
  expect(s.forms.at(-1)).toMatchObject({ message: "graph.refused.noRouteType", values: { name: "routeType.default.physical", domain: "flow_domain.physical" } });
  expect(await s.query(routeTypes())).toEqual([]);
  expect(await routesOf(s)).toEqual([]);
  s.formAnswers.push({ name: "Truck", domain: "flow_domain.physical" });
  await link(s, 0, 1);
  const [type] = await s.query(routeTypes());
  expect(type).toMatchObject({ name: { en: "Truck" }, domains: ["physical"] });
  expect(await routesOf(s)).toEqual([expect.objectContaining({ name: "Truck: A → B", route_type: type!.id })]);
});

test("a suggested name follows the domain chosen in the dialog", async () => {
  const s = await setup();
  const hub = await s.act("scflow/create_actor_type", { name: "Hub", domains: ["physical", "information"] });
  for (const a of s.actors) await s.act("scflow/update_actor", { id: a.id, type: hub.id });
  await s.act("scflow/create_route_type", { name: "Rail", domains: ["physical"] });
  s.answers.push("new");
  s.formAnswers.push({ name: "routeType.default.physical", domain: "flow_domain.information" });
  await link(s, 0, 1);
  expect(s.choices.at(-1)!.choices.map((c) => c.id).slice(-2)).toEqual(["new", "cancel"]);
  expect((await s.query(routeTypes())).find((t) => (t.domains as string[])[0] === "information")!.name).toEqual({ en: "routeType.default.information" });
});

test("a link between actors with no common domain is refused with the domains of each", async () => {
  const s = await setup();
  const bank = await s.act("scflow/create_actor_type", { name: "Bank", domains: ["financial"] });
  await s.act("scflow/update_actor", { id: s.actors[1]!.id, type: bank.id });
  await link(s, 0, 1);
  expect(s.choices.at(-1)!.message).toEqual("graph.refused.noCommonDomain A: flow_domain.physical · B: flow_domain.financial");
  expect(await routesOf(s)).toEqual([]);
});

test("an item type dropped on a leg creates an item and its flow on the route; a refused domain creates neither", async () => {
  const s = await setup();
  const route = await s.act("scflow/create_route", { name: "Shuttle", route_type: s.road.id });
  for (const actor of [s.actors[0]!, s.actors[1]!]) await s.act("scflow/add_route_stop", { route: route.id, actor: actor.id });
  await s.refresh();
  const [leg] = s.drawn();
  const typeDrop = (typeId: string) =>
    s.invoke("scflow/graph.drop", { targetEdgeId: leg!.id, items: [{ id: typeId, kind: "scflow/item_type", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });
  await typeDrop(String(s.part.id));
  const items = await s.query({ kind: "query", schema: "scflow.item" });
  expect(items.map((i) => i.name)).toEqual(["Part"]);
  const [flow] = await s.query({ kind: "query", schema: "scflow.flow" });
  expect(await heldItemsOf(s, flow!)).toEqual([[s.actors[0]!.id, items[0]!.id], [s.actors[1]!.id, items[0]!.id]]);
  expect(typeof flow!.route === "object" ? flow!.route.id : flow!.route).toEqual(route.id);
  const order = await s.act("scflow/create_item_type", { name: "Order", domain: "information" });
  await typeDrop(String(order.id));
  expect(await s.query({ kind: "query", schema: "scflow.item" })).toHaveLength(1);
  expect(await s.query({ kind: "query", schema: "scflow.flow" })).toHaveLength(1);
});

/** A round of the three actors and its own graph, drawn; `on` gives the payload of a gesture there. */
async function routeGraphOf() {
  const s = await setup();
  const route = await s.act("scflow/create_route", { name: "Round", route_type: s.road.id });
  for (const actor of s.actors) await s.act("scflow/add_route_stop", { route: route.id, actor: actor.id });
  const graph = await ensureGraph(s.core.mcl, s.locator, "Round", "left-to-right", "graph:2", undefined, [], String(route.id));
  const context = { tabId: "route-tab", params: { docId: "doc", viewKey: "graph:2" } };
  await placeRouteContent(s.core.mcl, s.locator, graph, String(route.id));
  await s.invoke("scflow/graph.refresh", { context });
  const nodes = async () => (await projectNodes(s.core.mcl, s.locator, graph, "en")).filter((n) => n.kind === "actor");
  const stops = async () => (await s.query({ kind: "query", schema: "scflow.route_stop" })).sort((a, b) => a.sequence - b.sequence);
  return { s, route, graph, context, nodes, stops };
}

test("on the graph of a route, a box selects the stop of its actor and an empty place selects the route", async () => {
  const { s, route, context, nodes, stops } = await routeGraphOf();
  const [first] = await nodes();
  await s.invoke("scflow/graph.select", { context, nodeIds: [first!.id] });
  expect(s.selected().map((e) => [e.kind, e.ids])).toEqual([["core-plugin:route_stop", [(await stops())[0]!.id]]]);
  await s.invoke("scflow/graph.select", { context, nodeIds: [] });
  expect(s.selected().map((e) => [e.kind, e.ids])).toEqual([["core-plugin:route", [route.id]]]);
});

test("on the graph of a route, Delete on a box takes the actor off the route and keeps it in the model", async () => {
  const { s, context, nodes, stops } = await routeGraphOf();
  const before = await nodes();
  await s.invoke("scflow/graph.remove", { context, nodeIds: [before[1]!.id] });
  expect((await stops()).map((x) => x.actor)).toEqual([s.actors[0]!.id, s.actors[2]!.id]);
  expect(await s.query({ kind: "query", schema: "scflow.actor" })).toHaveLength(3);
  expect((await nodes()).map((n) => n.label)).toEqual(["A", "C"]);
});

test("changing the direction of the graph of a route arranges it again", async () => {
  const { s, context, nodes } = await routeGraphOf();
  const order = async () => (await nodes()).sort((a, b) => a.x - b.x).map((n) => n.label);
  const before = await order();
  await s.invoke("scflow/graph.orientation", { context });
  expect(await order()).not.toEqual(before);
});

test("an actor dropped on the graph of a route becomes its last stop, once", async () => {
  const { s, context, nodes, stops } = await routeGraphOf();
  const added = await s.act("scflow/create_actor", { name: "D", type: (await s.query({ kind: "query", schema: "scflow.actor_type" }))[0]!.id });
  const drop = () => s.invoke("scflow/graph.drop", { context, items: [{ kind: "scflow/actor", id: String(added.id), source: { params: { docId: "doc" } } }] });
  await drop();
  expect((await stops()).map((x) => x.actor)).toEqual([...s.actors, added].map((a) => a.id));
  expect((await nodes()).map((n) => n.label).sort()).toEqual(["A", "B", "C", "D"]);
  await drop();
  expect(await stops()).toHaveLength(4);
});

test("the box of an actor shows the name of its held item after the item", async () => {
  const s = await setup();
  await s.act("scflow/create_item", { name: "Bolt", type: s.part.id });
  await s.refresh();
  await showItem(s, s.nodes[0], "Bolt");
  const held = (await s.query({ kind: "query", schema: "scflow.held_item" }))[0]!;
  await s.act("scflow/update_held_item", { id: held.id, name: "stock" });
  const node = (await projectNodes(s.core.mcl, s.locator, s.graph, "en")).find((n) => n.kind === "held_item")!;
  expect(node.parentId).toBe(s.nodes[0]);
  expect(node.label).toBe("Bolt (stock)");
});

test("a source is added from the panel of its held item, selected on its mark and removed by the key", async () => {
  const { s, route, graph, context } = await routeGraphOf();
  const item = await s.act("scflow/create_item", { name: "Bolt", type: s.part.id });
  const held = await s.act("scflow/hold_item", { holder: route.id, item: item.id });
  await placeRouteContent(s.core.mcl, s.locator, graph, String(route.id));
  // The first read of the nodes registers the graph: the next refresh projects it.
  s.bindings().graphNodes.graphNodes.get(context);
  await s.invoke("scflow/graph.refresh", { context });
  const rows = (schema: string) => s.query({ kind: "query", schema });
  const marks = () => (s.bindings().graphNodes.graphNodes.get(context) as Row[]).filter((n) => ["graph.source", "graph.missingSource"].includes(String(n.label)));

  // The mark of the gap selects the held item, where a source is added.
  await s.invoke("scflow/graph.select", { context, nodeIds: [marks()[0]!.id] });
  expect(s.selected().map((e) => [e.kind, e.ids])).toEqual([["core-plugin:held_item", [held.id]]]);
  await s.invoke("scflow/declaration.add", { context, key: "source" });
  await s.invoke("scflow/declaration.add", { context, key: "source" });
  expect(await rows("scflow.source")).toHaveLength(1);

  await s.invoke("scflow/graph.refresh", { context });
  // A second one from the held item again: two marks, each selecting its own source.
  await s.invoke("scflow/graph.select", { context, nodeIds: [(s.bindings().graphNodes.graphNodes.get(context) as Row[]).find((n) => n.kind === "held_item")!.id] });
  await s.invoke("scflow/declaration.add", { context, key: "source" });
  await s.invoke("scflow/graph.refresh", { context });
  expect(await rows("scflow.source")).toHaveLength(2);
  expect(marks()).toHaveLength(2);
  const [first] = marks();
  await s.invoke("scflow/graph.select", { context, nodeIds: [first!.id] });
  const picked = s.selected()[0]!;
  expect([picked.kind, picked.ids.length]).toEqual(["core-plugin:source", 1]);

  await s.invoke("scflow/graph.remove", { context, nodeIds: [first!.id] });
  expect((await rows("scflow.source")).map((r) => r.id)).not.toContain(picked.ids[0]);
  expect(marks()).toHaveLength(1);
});

test("the mark of a flow dropped on another held item of its item redirects the flow", async () => {
  const s = await setup();
  const id = await s.flow(0, 1, "Gear");
  const b = String(s.actors[1]!.id);
  const rows = (schema: string) => s.query({ kind: "query", schema });
  const [before] = await rows("scflow.flow");
  const held = await rows("scflow.held_item");
  const arrival = held.find((h) => h.id === before!.to_held_item)!;
  const inspection = await s.act("scflow/hold_item", { holder: b, item: arrival.item, name: "Inspection" });
  await s.act("scflow/create_item", { name: "Nut", type: s.part.id });
  const other = await s.act("scflow/hold_item", { holder: b, item: "Nut" });
  const graph = await ensureGraph(s.core.mcl, s.locator, "B", "left-to-right", "graph:2", b);
  await executeModelAction(s.core.mcl, s.locator, "graph/show", { graph, items: [arrival, other].map((h) => ({ actor: b, item: h.item })) });
  await s.query({ kind: "create", schema: "graph.graph_node", input: [{ graph, kind: "held_item", held_item: inspection.id, x: 900, y: 900 }] });
  const context = { tabId: "actor-tab", params: { docId: "doc", viewKey: "graph:2" } };
  const nodes = () => s.bindings().graphNodes.graphNodes.get(context) as Row[];
  nodes();
  await s.invoke("scflow/graph.refresh", { context });
  // The held items in the order they were shown; the inspection one is the node put apart.
  const boxes = () => nodes().filter((n) => n.kind === "held_item");
  const apart = () => boxes().find((n) => (n.x ?? n.position?.x) === 900)!;
  const labelled = (name: string) => boxes().find((n) => n.label === name && (n.x ?? n.position?.x) !== 900)!;
  const mark = () => nodes().find((n) => n.kind === "boundary" && n.label === "A")!;
  const drop = (on: Row) => s.invoke("scflow/graph.move", { context, nodeId: mark().id, position: on.position ?? { x: on.x, y: on.y } });
  const end = async () => (await rows("scflow.flow"))[0]!.to_held_item;

  // On the background the mark goes back; on another item it is refused.
  await s.invoke("scflow/graph.move", { context, nodeId: mark().id, position: { x: -5000, y: -5000 } });
  await drop(labelled("Nut"));
  expect(s.choices.map((c) => c.message)).toEqual(["graph.refused.redirectItem"]);
  expect(await end()).toBe(arrival.id);

  await drop(apart());
  expect(await end()).toBe(inspection.id);
  expect((await rows("scflow.flow"))[0]!.id).toBe(id);
  // The mark now stands beside the held item it was dropped on.
  expect(Math.abs((mark().y ?? mark().position.y) - (apart().y ?? apart().position.y))).toBeLessThan(60);
});

test("an end of a link dropped on another actor moves all its flows there", async () => {
  const s = await setup();
  const id = await s.flow(0, 1, "Gear");
  const [a, b, c] = s.actors.map((actor) => String(actor.id));
  const context = { tabId: "graph-tab", params: { docId: "doc" } };
  s.drawn();
  await s.refresh();
  const edge = s.drawn().find((e) => e.kind === "flow_group")!;
  expect(edge.reconnect).toEqual({ source: [s.nodes[2]], target: [s.nodes[2]] });
  // The node at the other end takes nothing.
  await s.invoke("scflow/graph.edge.end", { context, edgeId: edge.id, end: "target", nodeId: s.nodes[0] });
  const flows = async () => await s.query({ kind: "query", schema: "scflow.flow" });
  expect((await flows())[0]!.destination).toBe(b);
  await s.invoke("scflow/graph.edge.end", { context, edgeId: edge.id, end: "target", nodeId: s.nodes[2] });
  expect((await flows()).map((f) => [f.id, f.source, f.destination])).toEqual([[id, a, c]]);
});

test("a flow created between two actors takes the only route that links them in its direction", async () => {
  const s = await setup();
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[0], target: s.nodes[1] });
  const [route] = await s.query({ kind: "query", schema: "scflow.route" });
  for (const name of ["Bolt", "Nut", "Screw"]) {
    const item = await s.act("scflow/create_item", { name, type: s.part.id });
    for (const a of s.actors) await s.act("scflow/hold_item", { holder: a.id, item: item.id });
  }
  await s.act("scflow/create_item", { name: "Tray", type: s.part.id });
  await showItem(s, s.nodes[0], "Tray");
  const routesOfFlows = async () => (await s.query({ kind: "query", schema: "scflow.flow" })).map((f) => f.route ?? null);
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[0], target: s.nodes[1] });
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[0], target: s.nodes[1] });
  expect(await routesOfFlows()).toEqual([route!.id, route!.id]);
  // Against the order of the stops, the route does not serve the flow.
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[1], target: s.nodes[0] });
  expect(await routesOfFlows()).toEqual([route!.id, route!.id, null]);
});
