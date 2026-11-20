import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime } from "./helpers/runtime";
import { ensureGraph, executeModelAction, impactLines, inspectDelete, placeActors, projectEdges, targetsFromGraph, projectNodes } from "scflow-graph-core";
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
    ui: { define: (value: unknown) => { bindings = value; } },
    selection: {
      subscribe: () => () => {}, get: () => selections[0] ?? null, getAll: () => selections, prune: () => {},
      set: (_scope: unknown, value: any) => { selections = value ? Array.isArray(value) ? value : [value] : []; },
      currentAll: { get: () => selections },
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
  const plant = await act("scflow/create_actor_type", { display_name: "Plant", domains: ["physical"] });
  const actors: Row[] = [];
  for (const name of ["A", "B", "C"]) actors.push(await act("scflow/create_actor", { display_name: name, type: plant.id }));
  const graph = await ensureGraph(core.mcl, locator);
  const nodes = await placeActors(core.mcl, locator, graph, actors.map((a) => String(a.id)), { x: 0, y: 0 }) as [string, string, string];
  const road = await act("scflow/create_mode_type", { display_name: "Road", domain: "physical" });
  const part = await act("scflow/create_item_type", { display_name: "Part", domain: "physical" });
  /** A flow carrying a new part from one actor to another, drawn between their nodes. */
  const flow = async (from: number, to: number, name: string) => {
    const item = await act("scflow/create_item", { display_name: name, type: part.id });
    for (const a of actors) await act("scflow/hold_item", { actor: a.id, item: item.id });
    const created = await act("scflow/create_flow", { source: actors[from]!.id, destination: actors[to]!.id, item: item.id });
    await query({ kind: "create", schema: "graph.graph_edge", input: { graph, kind: "flow", source: nodes[from], target: nodes[to], flow: created.id } });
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

const modeTypeDrop = (s: Awaited<ReturnType<typeof setup>>, target: string) =>
  s.invoke("scflow/graph.drop", { targetNodeId: target, items: [{ id: String(s.road.id), kind: "scflow/mode_type", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });

test("a mode type dropped on an actor creates a mode with a stop there, selected; a mode dropped on another adds a stop", async () => {
  const s = await setup();
  await modeTypeDrop(s, s.nodes[0]);
  const [mode] = await s.query({ kind: "query", schema: "scflow.mode" });
  expect(mode!.display_name).toEqual({ en: "Road: A" });
  expect(s.selected().map((e) => [e.kind, e.ids])).toEqual([["core-plugin:mode", [mode!.id]], ["scflow:mode_view", [mode!.id]]]);
  await s.invoke("scflow/graph.drop", { targetNodeId: s.nodes[1], items: [{ id: String(mode!.id), kind: "scflow/mode", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });
  const stops = (await s.query({ kind: "query", schema: "scflow.mode_stop" })).sort((a, b) => a.sequence - b.sequence);
  expect(stops.map((x) => x.actor)).toEqual([s.actors[0]!.id, s.actors[1]!.id]);
  // The two stops are drawn as one leg, and the mode is highlighted on it.
  await s.refresh();
  const legs = s.drawn().filter((e) => e.kind === "mode_leg");
  expect(legs.map((e) => [e.source, e.target])).toEqual([[s.nodes[0], s.nodes[1]]]);
  await s.invoke("scflow/graph.edge.select", { edgeId: legs[0]!.id });
  expect(s.selected().map((e) => e.kind)).toEqual(["core-plugin:mode", "scflow:mode_view"]);
  expect(s.highlighted()).toEqual([legs[0]!.id]);
});

test("a mode type dropped on one of several selected actors creates a round trip in the order they were picked", async () => {
  const s = await setup();
  await s.invoke("scflow/graph.select", { nodeIds: [s.nodes[2], s.nodes[0], s.nodes[1]] });
  await modeTypeDrop(s, s.nodes[0]);
  const stops = (await s.query({ kind: "query", schema: "scflow.mode_stop" })).sort((a, b) => a.sequence - b.sequence);
  expect(stops.map((x) => x.actor)).toEqual([s.actors[2]!.id, s.actors[0]!.id, s.actors[1]!.id]);
  const [mode] = await s.query({ kind: "query", schema: "scflow.mode" });
  expect(mode!.display_name).toEqual({ en: "Road: C → A → B" });
});

test("a tap on a grouped edge selects all its flows; its panel turns the group into a mode", async () => {
  const s = await setup();
  const bolt = await s.flow(0, 1, "Bolt");
  const nut = await s.flow(1, 0, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  expect(group).toMatchObject({ kind: "flow_group", bidirectional: true });
  await s.invoke("scflow/graph.edge.select", { edgeId: group!.id });
  expect(s.selected().map((e) => e.kind)).toEqual(["scflow:flow_group", "core-plugin:flow"]);
  expect(s.selected()[1].ids.sort()).toEqual([bolt, nut].sort());
  expect(s.highlighted()).toEqual([group!.id]);
  // The panel: ends, domain, and the flow table with one row per flow.
  const formContext = { selection: s.selected()[0] };
  expect(s.bindings().values.flowGroupValues.get(formContext)).toEqual([expect.objectContaining({ ends: "A ↔ B", domain: "flow_domain.physical", count: "2", expanded: false })]);
  const table = await s.bindings().tables.flowGroupFlows.getRows({ offset: 0, limit: 50 }, formContext);
  expect(table.rows.map((r: Row) => [r.direction, r.item])).toEqual([["A → B", "Bolt"], ["B → A", "Nut"]]);
  // A row opens its flow.
  await s.invoke("scflow/edgeFlows.open", { rowId: nut });
  expect(s.selected()).toEqual([expect.objectContaining({ kind: "core-plugin:flow", ids: [nut] })]);
  // Turn into a mode: both directions make a bidirectional mode.
  await s.invoke("scflow/graph.edge.select", { edgeId: group!.id });
  await s.invoke("scflow/flowGroup.set", { key: "create_mode", value: String(s.road.id) });
  const [mode] = await s.query({ kind: "query", schema: "scflow.mode" });
  expect(mode).toMatchObject({ bidirectional: true, display_name: { en: "Road: A ↔ B" } });
  expect((await s.query({ kind: "query", schema: "scflow.flow" })).map((f) => f.mode)).toEqual([mode!.id, mode!.id]);
  expect(s.drawn().map((e) => e.kind)).toEqual(["mode_leg"]);
  // The mode panel lists its flows with their lead times; removing a row takes the flow off the mode.
  const modeView = s.selected().find((e) => e.kind === "scflow:mode_view");
  const rows = (await s.bindings().tables.modeFlows.getRows({ offset: 0, limit: 50 }, { selection: modeView })).rows as Row[];
  expect(rows.map((r) => r.id).sort()).toEqual([bolt, nut].sort());
  await s.invoke("scflow/modeFlows.remove", { rowIds: [nut] });
  expect((await s.query({ kind: "query", schema: "scflow.flow", filters: { id: nut } }))[0]!.mode ?? null).toBeNull();
});

test("the panel expands a group into its flows; a tap on an expanded flow offers to collapse it", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  await s.invoke("scflow/graph.edge.select", { edgeId: group!.id });
  await s.invoke("scflow/flowGroup.set", { key: "expanded", value: true });
  const flows = s.drawn();
  expect(flows.map((e) => e.kind)).toEqual(["flow", "flow"]);
  // The group got its record and stays selected under it.
  const groupEntry = s.selected().find((e) => e.kind === "scflow:flow_group");
  expect(groupEntry.ids).toHaveLength(1);
  expect(s.selected().some((e) => e.kind === "core-plugin:graph_edge" && e.ids[0] === groupEntry.ids[0])).toBe(true);
  await s.invoke("scflow/graph.edge.select", { edgeId: flows[0]!.id });
  expect(s.selected().map((e) => e.kind)).toEqual(["scflow:flow_group", "core-plugin:flow", "core-plugin:graph_edge"]);
  await s.invoke("scflow/flowGroup.set", { key: "expanded", value: false });
  expect(s.drawn().map((e) => e.kind)).toEqual(["flow_group"]);
});

test("a flow created between grouped actors selects that flow and highlights the group", async () => {
  const s = await setup();
  // Two flows without item: the second joins the first in one group.
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[0], target: s.nodes[1] });
  await s.invoke("scflow/graph.edge.create", { source: s.nodes[0], target: s.nodes[1] });
  const [group] = s.drawn();
  expect(group).toMatchObject({ kind: "flow_group" });
  expect(s.selected()).toEqual([expect.objectContaining({ kind: "core-plugin:flow" })]);
  expect(s.highlighted()).toEqual([group!.id]);
});

test("the route of a group is saved on its own record; deleting a leg shows the flows kept off the mode", async () => {
  const s = await setup();
  const bolt = await s.flow(0, 1, "Bolt");
  const nut = await s.flow(0, 1, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  await s.invoke("scflow/graph.edge.route", { edgeId: group!.id, route: { taxiTurn: 0.3 } });
  const [routed] = s.drawn();
  expect(routed).toMatchObject({ kind: "flow_group", taxiTurn: 0.3 });
  expect(routed!.id).not.toBe(group!.id);
  await s.act("scflow/create_mode_from_flows", { flows: [bolt, nut], type: s.road.id, display_name: "Shuttle" });
  const edges = await projectEdges(s.core.mcl, s.locator, s.graph, "en");
  const leg = edges.find((e) => e.kind === "mode_leg")!;
  const targets = targetsFromGraph(await projectNodes(s.core.mcl, s.locator, s.graph, "en"), edges, [], [leg.id]);
  expect(targets).toEqual([{ schema: "mode", ref: leg.modeId! }]);
  const impact = await inspectDelete(s.core.mcl, s.locator, targets);
  expect(impact.targets.map((t) => t.label)).toEqual(["Shuttle"]);
  expect(impactLines(impact)).toEqual([{ key: "delete.impact.modeStops", count: 2 }, { key: "delete.impact.flowsOffMode", count: 2 }]);
  // Deleting from the graph removes the mode only: the flows are back in a group.
  await s.invoke("scflow/graph.remove", { edgeIds: [leg.id] });
  expect(await s.query({ kind: "query", schema: "scflow.mode" })).toEqual([]);
  expect((await projectEdges(s.core.mcl, s.locator, s.graph, "en")).map((e) => e.kind)).toEqual(["flow_group"]);
});

test("the type palette lists mode types by domain and creates one in the checked domain", async () => {
  const s = await setup();
  await s.act("scflow/create_mode_type", { display_name: "EDI", domain: "information" });
  await s.refresh();
  const tiles = () => (s.bindings().values.modeTypePaletteNodes.get(s.context) as Row[]).map((n) => n.label);
  expect(tiles()).toEqual(["EDI", "Road"]);
  await s.invoke("scflow/palette.filter", { selectedIds: ["information"] });
  expect(tiles()).toEqual(["EDI"]);
  await s.invoke("scflow/palette.add", { sectionId: "mode_types" });
  const created = (await s.query({ kind: "query", schema: "scflow.mode_type" })).find((t) => t.display_name.en === "Mode type");
  expect(created).toMatchObject({ domain: "information" });
  expect(s.selected()).toEqual([expect.objectContaining({ kind: "core-plugin:mode_type", ids: [created!.id] })]);
});

const itemDrop = (s: Awaited<ReturnType<typeof setup>>, edgeId: string, itemId: string) =>
  s.invoke("scflow/graph.drop", { targetEdgeId: edgeId, items: [{ id: itemId, kind: "scflow/item", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });

test("an item dropped on a grouped edge makes a flow between its actors, selected inside the group", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  const screw = await s.act("scflow/create_item", { display_name: "Screw", type: s.part.id });
  await itemDrop(s, group!.id, String(screw.id));
  const [flow] = await s.query({ kind: "query", schema: "scflow.flow", filters: { item: screw.id } });
  expect(flow).toMatchObject({ source: s.actors[0]!.id, destination: s.actors[1]!.id });
  const [after] = s.drawn();
  expect(after).toMatchObject({ kind: "flow_group", badge: 3, expandable: true, expanded: false });
  expect(s.selected()).toEqual([expect.objectContaining({ kind: "core-plugin:flow", ids: [flow!.id] })]);
  expect(s.highlighted()).toEqual([after!.id]);
});

test("an item dropped on a leg makes a flow between its stops, on the mode; a mode type dropped on a group turns it into a mode", async () => {
  const s = await setup();
  const bolt = await s.flow(1, 2, "Bolt");
  const nut = await s.flow(1, 2, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  await s.invoke("scflow/graph.drop", { targetEdgeId: group!.id, items: [{ id: String(s.road.id), kind: "scflow/mode_type", source: { params: { docId: "doc" } } }], position: { x: 0, y: 0 } });
  const [mode] = await s.query({ kind: "query", schema: "scflow.mode" });
  expect((await s.query({ kind: "query", schema: "scflow.flow" })).map((f) => f.mode)).toEqual([mode!.id, mode!.id]);
  expect(s.selected().map((e) => e.kind)).toEqual(["core-plugin:mode", "scflow:mode_view"]);
  const [leg] = s.drawn();
  expect(leg).toMatchObject({ kind: "mode_leg", chainId: `mode:${mode!.id}`, badge: 2, expandable: true });
  const gear = await s.act("scflow/create_item", { display_name: "Gear", type: s.part.id });
  await itemDrop(s, leg!.id, String(gear.id));
  const [flow] = await s.query({ kind: "query", schema: "scflow.flow", filters: { item: gear.id } });
  expect(flow).toMatchObject({ source: s.actors[1]!.id, destination: s.actors[2]!.id, mode: mode!.id });
  expect(s.drawn()[0]).toMatchObject({ kind: "mode_leg", badge: 3 });
  void bolt; void nut;
});

test("the expand button of a group shows its flows, and the button on the first flow collapses them", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.refresh();
  const [group] = s.drawn();
  await s.invoke("scflow/graph.edge.toggle", { edgeId: group!.id, expanded: true });
  const flows = s.drawn();
  expect(flows.map((e) => e.kind)).toEqual(["flow", "flow"]);
  // One button only, on the first flow, to collapse; parallel flows are spread by the graph.
  expect(flows.map((e) => [e.expandable ?? false, e.expanded ?? false])).toEqual([[true, true], [false, false]]);
  await s.invoke("scflow/graph.edge.toggle", { edgeId: flows[0]!.id, expanded: false });
  expect(s.drawn().map((e) => e.kind)).toEqual(["flow_group"]);
});

test("the context menu of an edge expands it, turns a group into a mode, and takes a flow off its mode", async () => {
  const s = await setup();
  const bolt = await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.act("scflow/create_mode_type", { display_name: "EDI", domain: "information" });
  await s.refresh();
  const [group] = s.drawn();
  const states = s.bindings().states;
  const at = { ...s.context, edgeId: group!.id, edgeIds: [group!.id] };
  expect(states.edgeExpandState.get(at)).toEqual({ visible: true, checked: false });
  expect(states.edgeCreateModeState.get(at)).toEqual({ visible: true });
  expect(states.edgeLeaveModeState.get(at)).toEqual({ visible: false });
  // Only the mode types of the group's domain are offered.
  s.answers.push(String(s.road.id));
  await s.invoke("scflow/edgeMenu.createMode", at);
  expect(s.choices.at(-1)!.choices.map((c) => c.label)).toEqual(["Road", "delete.cancel"]);
  const [mode] = await s.query({ kind: "query", schema: "scflow.mode" });
  expect(mode).toMatchObject({ type: s.road.id });
  const [leg] = s.drawn();
  await s.invoke("scflow/edgeMenu.expand", { ...s.context, edgeId: leg!.id });
  const flow = s.drawn().find((e) => e.payload.flowId === bolt)!;
  const onFlow = { ...s.context, edgeId: flow.id };
  expect(states.edgeLeaveModeState.get(onFlow)).toEqual({ visible: true });
  expect(states.edgeCreateModeState.get(onFlow)).toEqual({ visible: false });
  await s.invoke("scflow/edgeMenu.leaveMode", onFlow);
  expect((await s.query({ kind: "query", schema: "scflow.flow", filters: { id: bolt } }))[0]!.mode ?? null).toBeNull();
});

test("the mode pickers of a grouped edge list the mode types and modes of its domain by name", async () => {
  const s = await setup();
  await s.flow(0, 1, "Bolt");
  await s.flow(0, 1, "Nut");
  await s.act("scflow/create_mode_type", { display_name: "EDI", domain: "information" });
  await s.refresh();
  const [group] = s.drawn();
  await s.invoke("scflow/graph.edge.select", { edgeId: group!.id });
  // The first read loads the mode types in the background and notifies; the shell reads again.
  s.bindings().values.flowGroupFields.get({ selection: s.selected()[0] });
  await new Promise((resolve) => setTimeout(resolve, 50));
  const fields = s.bindings().values.flowGroupFields.get({ selection: s.selected()[0] }) as Row[];
  const createMode = fields.find((f) => f.key === "create_mode")!;
  expect(createMode.config).toEqual({ translate: false, options: [{ value: "", label: "—" }, { value: String(s.road.id), label: "Road" }] });
});
