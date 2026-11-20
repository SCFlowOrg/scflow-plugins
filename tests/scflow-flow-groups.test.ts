import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import {
  GRAPH_SCHEMAS, ensureGraph, executeModelAction, groupFlowLines, groupLabel, isVirtualEdgeId, materializeVisualEdge, placeActors,
  projectEdges, setEdgeExpanded, setEdgeTaxiTurn, setNodeCollapsed, visualEdgeOf,
} from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
type Row = Record<string, any>;

/** Three actors A, B, C in one graph, item types in two domains, and a helper drawing flows actor to actor. */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (c: unknown) => (await writeRecords(mcl, locator, c)).after as Row[];
  const act = <T = Row>(id: string, params: Row) => executeModelAction<T>(mcl, locator, id, params);
  const plant = await act("scflow/create_actor_type", { display_name: "Plant", domains: ["physical", "information"] });
  const actors = [] as Row[];
  for (const name of ["A", "B", "C"]) actors.push(await act("scflow/create_actor", { display_name: name, type: plant.id }));
  const graph = await ensureGraph(mcl, locator);
  const nodes = await placeActors(mcl, locator, graph, actors.map((a) => String(a.id)), { x: 0, y: 0 });
  const part = await act("scflow/create_item_type", { display_name: "Part", domain: "physical" });
  const doc = await act("scflow/create_item_type", { display_name: "Document", domain: "information" });
  const items = new Map<string, string>();
  const item = async (name: string, type: Row) => {
    const created = await act("scflow/create_item", { display_name: name, type: type.id });
    for (const a of actors) await act("scflow/hold_item", { actor: a.id, item: created.id });
    items.set(name, String(created.id));
    return String(created.id);
  };
  const index = (name: string) => ["A", "B", "C"].indexOf(name);
  /** A flow from one actor to another, drawn in the graph between their nodes. */
  const flow = async (from: string, to: string, itemName?: string, extra: Row = {}) => {
    const created = await act("scflow/create_flow", {
      source: actors[index(from)]!.id, destination: actors[index(to)]!.id,
      ...(itemName ? { item: items.get(itemName) ?? await item(itemName, part) } : {}), ...extra,
    });
    await run({ kind: "create", schema: "graph.graph_edge", input: { graph, kind: "flow", source: nodes[index(from)], target: nodes[index(to)], flow: created.id } });
    return String(created.id);
  };
  const edges = () => projectEdges(mcl, locator, graph, "en");
  const drawn = async () => (await edges()).filter((e) => !e.hidden);
  return { mcl, locator, run, act, graph, actors, nodes: nodes as [string, string, string], item, part, doc, flow, edges, drawn };
}

test("the flows without a mode between two actors are drawn as one edge, with the directions present", async () => {
  const { flow, drawn, nodes } = await setup();
  const bolt = await flow("A", "B", "Bolt");
  expect((await drawn()).map((e) => e.kind)).toEqual(["flow"]);
  const nut = await flow("A", "B", "Nut");
  let [group, ...rest] = await drawn();
  expect(rest).toEqual([]);
  expect(group).toMatchObject({ kind: "flow_group", source: nodes[0], target: nodes[1], bidirectional: false, label: "Bolt, Nut", domain: "physical" });
  expect(group!.flowIds!.sort()).toEqual([bolt, nut].sort());
  expect(isVirtualEdgeId(group!.id)).toBe(true);
  // A flow the other way gives the one edge two arrows.
  const back = await flow("B", "A", "Screw");
  [group, ...rest] = await drawn();
  expect(rest).toEqual([]);
  expect(group).toMatchObject({ kind: "flow_group", bidirectional: true, label: "Bolt, Nut, Screw" });
  expect(group!.flowIds).toContain(back);
});

test("flows of different domains between the same actors stay apart", async () => {
  const { flow, drawn, item, doc } = await setup();
  await item("Order", doc);
  await flow("A", "B", "Bolt");
  await flow("A", "B", "Nut");
  await flow("A", "B", "Order");
  await flow("A", "B", "Invoice"); // a part: physical too
  const edges = await drawn();
  expect(edges.map((e) => [e.kind, e.domain ?? ""]).sort()).toEqual([["flow", ""], ["flow_group", "physical"]]);
  expect(edges.find((e) => e.kind === "flow_group")!.flowIds).toHaveLength(3);
});

test("a group expands into its flows and collapses again, per graph", async () => {
  const { mcl, locator, graph, flow, edges, drawn } = await setup();
  await flow("A", "B", "Bolt");
  await flow("A", "B", "Nut");
  const [group] = await drawn();
  await setEdgeExpanded(mcl, locator, graph, group!, true, await edges());
  const expanded = await drawn();
  expect(expanded.map((e) => e.kind)).toEqual(["flow", "flow"]);
  const all = await edges();
  const hidden = all.find((e) => e.kind === "flow_group")!;
  expect(hidden).toMatchObject({ hidden: true, expanded: true });
  // A tap on an expanded flow finds its group, to collapse it again.
  expect(visualEdgeOf(all, expanded[0]!.id)?.id).toBe(hidden.id);
  await setEdgeExpanded(mcl, locator, graph, hidden, false, all);
  expect((await drawn()).map((e) => e.kind)).toEqual(["flow_group"]);
});

test("the route of a group is stored once, on its own record", async () => {
  const { mcl, locator, graph, flow, drawn } = await setup();
  await flow("A", "B", "Bolt");
  await flow("A", "B", "Nut");
  const [group] = await drawn();
  const id = await materializeVisualEdge(mcl, locator, graph, group!);
  await setEdgeTaxiTurn(mcl, locator, id, 0.2);
  const [after] = await drawn();
  expect(after).toMatchObject({ id, recordId: id, kind: "flow_group", taxiTurn: 0.2 });
  // A second edit reuses the record.
  expect(await materializeVisualEdge(mcl, locator, graph, after!)).toBe(id);
});

test("a mode is drawn as its legs and hides its flows until expanded", async () => {
  const { mcl, locator, graph, act, flow, edges, drawn, nodes } = await setup();
  const bolt = await flow("A", "B", "Bolt");
  const nut = await flow("A", "B", "Nut");
  const road = await act("scflow/create_mode_type", { display_name: "Road", domain: "physical" });
  const shuttle = await act("scflow/create_mode_from_flows", { flows: [bolt, nut], type: road.id, display_name: "Shuttle", bidirectional: true });
  let legs = await drawn();
  expect(legs).toHaveLength(1);
  expect(legs[0]).toMatchObject({ kind: "mode_leg", modeId: shuttle.id, source: nodes[0], target: nodes[1], bidirectional: true, label: "Shuttle" });
  expect(legs[0]!.flowIds!.sort()).toEqual([bolt, nut].sort());
  await setEdgeExpanded(mcl, locator, graph, legs[0]!, true, await edges());
  const flows = await drawn();
  expect(flows.map((e) => [e.kind, e.modeId ?? ""])).toEqual([["flow", shuttle.id], ["flow", shuttle.id]]);
  await setEdgeExpanded(mcl, locator, graph, visualEdgeOf(await edges(), flows[0]!.id)!, false, await edges());
  legs = await drawn();
  expect(legs.map((e) => e.kind)).toEqual(["mode_leg"]);
});

test("a round trip is a chain of legs; a stop at a folded actor falls back to its parent", async () => {
  const { mcl, locator, act, actors, drawn, nodes } = await setup();
  const road = await act("scflow/create_mode_type", { display_name: "Road", domain: "physical" });
  const milkRun = await act("scflow/create_mode", { display_name: "Milk run", type: road.id });
  for (const a of [actors[0], actors[1], actors[2], actors[0]]) await act("scflow/add_mode_stop", { mode: milkRun.id, actor: a!.id });
  const legs = await drawn();
  expect(legs.map((e) => [e.source, e.target])).toEqual([[nodes[0], nodes[1]], [nodes[1], nodes[2]], [nodes[2], nodes[0]]]);
  expect(legs.every((e) => e.kind === "mode_leg" && !e.bidirectional)).toBe(true);
  // C inside A, A folded: the legs B -> C and C -> A become B -> A; the leg A -> A is dropped.
  await act("scflow/update_actor", { id: actors[2]!.id, parent_actor: actors[0]!.id });
  await setNodeCollapsed(mcl, locator, nodes[0]!, true);
  const folded = await drawn();
  expect(folded.map((e) => [e.source, e.target])).toEqual([[nodes[0], nodes[1]], [nodes[1], nodes[0]]]);
});

test("the pure grouping keeps a single flow as is and labels groups shortly", () => {
  const record = { kind: "flow" };
  const result = groupFlowLines({
    lines: [{ id: "e1", flowId: "f1", source: "a", target: "b", record }],
    flows: new Map([["f1", { domain: "physical", bidirectional: false, label: "Bolt" }]]),
    modes: [],
    records: [],
    actorNode: () => undefined,
  });
  expect(result.lines.map((l) => l.id)).toEqual(["e1"]);
  expect(result.groups).toEqual([]);
  expect(groupLabel(["d", "a", "c", "b", "a"])).toBe("a, b, c +1");
});

