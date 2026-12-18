/**
 * Lanes that follow the lane orientation of their graph, grouped lanes that
 * always touch, and the grid of a new graph. The first tests replay the first two
 * steps of the pharmaceutical script, in the orders an assistant may take.
 */
import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH, LANE_GAP } from "../packages/scflow-graph-core/placement";
import { expect, test } from "bun:test";
import { SCFLOW_MODULE, ensureGraph, executeModelAction, nodeLanes, settleLaneGeometry, type GraphDescription } from "scflow-graph-core";
import { createScflowTestRuntime } from "./helpers/runtime";
import { GRID_CELL, graphGridOf } from "../packages/scflow-graph-core/grid";
import { writeRecords } from "./helpers/records";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTableWriter } from "../plugins/core-plugin/src/tableWriter";

type Row = Record<string, unknown>;
type Step = [string, Row];
const CHAIN = "Chaîne pharmaceutique", AUTHORITIES = "Autorités";

let count = 0;
async function setup() {
  const runtime = createScflowTestRuntime();
  const docId = `lanes${++count}`;
  const locator = await runtime.createDocument(docId);
  const graph = await ensureGraph(runtime.mcl, locator);
  runtime.registerModelActions(withGraphFollowUp((SCFLOW_MODULE as unknown as { manifest: { actions: never[] } }).manifest.actions));
  const act = async (id: string, params: Row) => await runtime.runModelAction(docId, id, params) as Row;
  /** What the framework does around one call of an assistant: one transaction. */
  const batch = async (steps: Step[]) => {
    await runtime.history.begin(docId, "batch");
    for (const [id, params] of steps) await act(id, params);
    await runtime.history.prepare(docId);
    await runtime.history.commit(docId);
  };
  const query = async (schema: string) => (await runtime.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Row[];
  /** The lanes from top to bottom, then from left to right, named by their scope. */
  const lanes = async () => {
    const shown = await act("graph/describe_graph", {}) as unknown as GraphDescription;
    return [...shown.lanes].sort((a, b) => Number(a.y) - Number(b.y) || Number(a.x) - Number(b.x))
      .map((lane) => ({ scope: String(lane.scope), x: Number(lane.x), y: Number(lane.y), width: Number(lane.width), height: Number(lane.height) }));
  };
  /** Every actor drawn in a lane is inside it. */
  const expectNodesInside = async () => {
    const { nodes, laneOf } = await nodeLanes(runtime.mcl, locator, graph);
    const records = await query("graph.graph_lane");
    for (const node of nodes.filter((entry) => entry.kind === "actor" && laneOf.has(String(entry.id)))) {
      const lane = records.find((entry) => entry.id === laneOf.get(String(node.id)))!;
      expect(Number(node.x)).toBeGreaterThan(Number(lane.x));
      expect(Number(node.x)).toBeLessThan(Number(lane.x) + Number(lane.width));
      expect(Number(node.y)).toBeGreaterThan(Number(lane.y));
      expect(Number(node.y)).toBeLessThan(Number(lane.y) + Number(lane.height));
    }
  };
  return { runtime, docId, locator, graph, act, batch, query, lanes, expectNodesInside };
}

type Lanes = Awaited<ReturnType<Awaited<ReturnType<typeof setup>>["lanes"]>>;

/** One left edge, the default length at least, and each lane `gap` under the one above. */
function expectStacked(lanes: Lanes, gaps: number[]) {
  expect(new Set(lanes.map((lane) => lane.x)).size).toBe(1);
  expect(new Set(lanes.map((lane) => lane.width)).size).toBe(1);
  expect(lanes[0]!.width).toBeGreaterThanOrEqual(HORIZONTAL_LANE_LENGTH);
  expect(lanes.slice(1).map((lane, i) => lane.y - (lanes[i]!.y + lanes[i]!.height))).toEqual(gaps);
}

const siteType: Step = ["scflow/create_actor_type", { name: { fr: "Site" }, domains: ["physical"] }];
const site = (name: string, scope?: string): Step => ["scflow/create_actor", { name, type: "Site", ...(scope ? { scope } : {}) }];
/** Step 2 of the script: the actors of the chain. */
const chainActors: Step[] = [siteType, ...["Laboratoire", "Répartiteur", "Pharmacie hospitalière", "Pharmacie de ville", "Destruction des déchets"].map((name) => site(name, CHAIN))];
const horizontal: Step = ["graph/set_lane_orientation", { lane_orientation: "horizontal" }];
const scopes = (grouped: boolean): Step[] => [CHAIN, AUTHORITIES].flatMap((name, i): Step[] => [
  ["scflow/create_scope", { name: { fr: name } }],
  ...(grouped ? [["graph/style_scope", { scope: name, group: "G", group_index: i + 1 }] as Step] : []),
]);
const groupByStyle: Step[] = [CHAIN, AUTHORITIES].map((scope, i): Step => ["graph/style_scope", { scope, group: "G", group_index: i + 1 }]);

/** Each order is a list of assistant calls; the last one is step 2. */
const orders: Array<[string, Step[][]]> = [
  ["grouped at creation, the orientation set after", [scopes(true), [horizontal], chainActors]],
  ["grouped at creation, the orientation set before", [[horizontal], scopes(true), chainActors]],
  ["one batch, the scopes before the orientation", [[...scopes(true), horizontal], chainActors]],
  ["grouped by style_scope", [scopes(false), [horizontal, ...groupByStyle], chainActors]],
  ["grouped by style_scope before the orientation", [[...scopes(false), ...groupByStyle], [horizontal], chainActors]],
];

for (const [title, calls] of orders) {
  test(`steps 1 and 2 of the script keep the grouped lanes stacked and touching: ${title}`, async () => {
    const f = await setup();
    for (const steps of calls.slice(0, -1)) await f.batch(steps);
    let lanes = await f.lanes();
    expect(lanes.map((lane) => lane.scope)).toEqual([CHAIN, AUTHORITIES]);
    expect(lanes.map((lane) => [lane.width, lane.height])).toEqual([[HORIZONTAL_LANE_LENGTH, DEFAULT_LANE_HEIGHT], [HORIZONTAL_LANE_LENGTH, DEFAULT_LANE_HEIGHT]]);
    expectStacked(lanes, [0]);

    await f.batch(calls.at(-1)!);
    lanes = await f.lanes();
    expect(lanes.map((lane) => lane.scope)).toEqual([CHAIN, AUTHORITIES]);
    // The lane of the five actors grew downwards, and the one below went down with it.
    expect(lanes[0]!.height).toBeGreaterThan(DEFAULT_LANE_HEIGHT);
    expectStacked(lanes, [0]);
    await f.expectNodesInside();
  });
}

test("vertical scopes created one call at a time with a group touch, without a gap", async () => {
  const f = await setup();
  for (const [id, params] of scopes(true)) await f.act(id, params);
  const [first, second] = await f.lanes();
  expect(second!.x).toBe(first!.x + first!.width);
});

test("a lane that grows pushes the horizontal lanes below it down, with their nodes, not to the right", async () => {
  const f = await setup();
  await f.act(...horizontal);
  await f.batch([...scopes(false), siteType, site("ANSM", AUTHORITIES)]);
  const before = await f.lanes();
  const ansm = async () => (await f.query("graph.graph_node"))[0]!;
  const was = await ansm();
  for (const name of ["A", "B", "C"]) await f.act(...site(name, CHAIN));
  const after = await f.lanes();
  expect(after[0]!.height).toBeGreaterThan(before[0]!.height);
  expect(after.map((lane) => [lane.x, lane.width])).toEqual(before.map((lane) => [lane.x, lane.width]));
  expect(after[1]!.y).toBe(after[0]!.y + after[0]!.height + 50);
  const is = await ansm();
  expect([is.x, Number(is.y) - Number(was.y)]).toEqual([was.x, after[1]!.y - before[1]!.y]);
  await f.expectNodesInside();
});

test("a group or a position changed by a business action keeps its lanes touching, the others pushed after them", async () => {
  const f = await setup();
  await f.act(...horizontal);
  for (const name of ["A", "B", "C"]) await f.act("scflow/create_scope", { name: { fr: name } });
  await f.act(...siteType);
  for (const name of ["A", "B", "C"]) await f.act(...site(`Actor ${name}`, name));
  const names = async () => (await f.lanes()).map((lane) => lane.scope);
  const expectTouching = async (first: string, second: string) => {
    const lanes = await f.lanes();
    const at = (scope: string) => lanes.find((lane) => lane.scope === scope)!;
    expect(at(second).y).toBe(at(first).y + at(first).height);
  };
  const expectNoOverlap = async () => {
    const lanes = await f.lanes();
    lanes.slice(1).forEach((lane, i) => expect(lane.y).toBeGreaterThanOrEqual(lanes[i]!.y + lanes[i]!.height));
    await f.expectNodesInside();
  };
  // The path of the property panel and of an assistant alike: the generated update of the graph facet of a scope.
  await f.act("graph/update_graph_lane_style", { id: "A", group: "G", group_index: 1 });
  await f.act("graph/update_graph_lane_style", { id: "C", group: "G", group_index: 2 });
  expect(await names()).toEqual(["A", "C", "B"]);
  await expectTouching("A", "C");
  await expectNoOverlap();
  await f.act("graph/update_graph_lane_style", { id: "C", group_index: 1 });
  await f.batch([["graph/update_graph_lane_style", { id: "A", group_index: 2 }]]);
  await expectTouching("C", "A");
  await expectNoOverlap();
  // Leaving the group: the lanes no longer cover each other.
  await f.act("graph/update_graph_lane_style", { id: "C", group: "" });
  await expectNoOverlap();
});

test("a group typed in the property panel, in the transaction of its event or without one, brings the lanes together", async () => {
  for (const inEvent of [true, false]) {
    const f = await setup();
    await f.act(...horizontal);
    for (const name of ["A", "B", "C"]) await f.act("scflow/create_scope", { name: { fr: name } });
    const writer = createTableWriter(f.runtime as never);
    const scopesByName = new Map((await f.query("scflow.scope")).map((scope) => [(scope.name as Row).fr, String(scope.id)]));
    for (const [name, key, value] of [["A", "graph.group", "G"], ["C", "graph.group", "G"], ["C", "graph.group_index", 2]] as const) {
      if (inEvent) await f.runtime.history.begin(f.docId, "property");
      await writer.setProperty(f.docId, "scope", scopesByName.get(name)!, key, value);
      if (inEvent) {
        await f.runtime.history.prepare(f.docId);
        await f.runtime.history.commit(f.docId);
      }
    }
    const lanes = await f.lanes();
    expect(lanes.map((lane) => lane.scope)).toEqual(["A", "C", "B"]);
    expect(lanes[1]!.y).toBe(lanes[0]!.y + lanes[0]!.height);
    expect(lanes[2]!.y).toBeGreaterThanOrEqual(lanes[1]!.y + lanes[1]!.height);
  }
});

test("arrange keeps horizontal lanes at least their default length, on the grid, and a group touching", async () => {
  const f = await setup();
  for (const steps of [[horizontal], scopes(true), chainActors]) await f.batch(steps);
  await f.act("graph/arrange", {});
  const lanes = await f.lanes();
  expectStacked(lanes, [0]);
  for (const lane of lanes) expect([lane.x, lane.y, lane.width, lane.height].map((value) => Math.abs(value % 20))).toEqual([0, 0, 0, 0]);
  await f.expectNodesInside();
});

test("lanes that hold actors take the sizes of each orientation and keep them inside", async () => {
  const f = await setup();
  for (const steps of [scopes(false), chainActors]) await f.batch(steps);
  await f.act(...horizontal);
  let lanes = await f.lanes();
  expectStacked(lanes, [lanes[1]!.y - (lanes[0]!.y + lanes[0]!.height)]);
  expect(lanes[1]!.height).toBe(DEFAULT_LANE_HEIGHT);
  await f.expectNodesInside();
  await f.act("graph/set_lane_orientation", { lane_orientation: "vertical" });
  lanes = await f.lanes();
  for (const lane of lanes) expect(lane.width).toBeGreaterThanOrEqual(DEFAULT_LANE_WIDTH);
  await f.expectNodesInside();
});

test("a lane joining a group goes after it, the lanes it would cover pushed along the stacking direction", () => {
  const lane = (id: string, y: number, group = "", index = 1) => ({ id, group, index, x: 0, y, width: 1200, height: 200 });
  const before = new Map([["a", lane("a", 0)], ["u", lane("u", 200)]]);
  const moves = settleLaneGeometry([lane("a", 0, "G"), lane("u", 200), { ...lane("c", 600, "G", 2), joining: true }], true, before);
  expect(moves.map((move) => [move.id, move.x, move.y, move.dy])).toEqual([["u", 0, 450, 250], ["c", 0, 200, -400]]);
  // Two lanes already over each other, and unchanged, stay.
  const over = [lane("a", 0), lane("b", 100)];
  expect(settleLaneGeometry(over, true, new Map(over.map((entry) => [entry.id, entry])))).toEqual([]);
});

test("a new graph has its grid on; a graph already there keeps its own setting", async () => {
  const f = await setup();
  expect((await f.query("graph.flow_graph"))[0]).toMatchObject({ grid: true });
  await executeModelAction(f.runtime.mcl, f.locator, "graph/set_grid", { graph: f.graph, enabled: false });
  expect(await ensureGraph(f.runtime.mcl, f.locator)).toBe(f.graph);
  expect((await f.query("graph.flow_graph"))[0]).toMatchObject({ grid: false });
  await expect(executeModelAction(f.runtime.mcl, f.locator, "graph/set_grid", { graph: f.graph, enabled: true, cell_size: 40 })).rejects.toThrow();
});

test("a cell of the grid is always 20, whatever size an older document holds", async () => {
  const f = await setup();
  await writeRecords(f.runtime.mcl, f.locator, { kind: "update", schema: "graph.flow_graph", filters: { id: f.graph }, input: { grid_size: 40 } });
  expect(await graphGridOf(f.runtime.mcl, f.locator, f.graph)).toEqual({ enabled: true, cellSize: GRID_CELL });
  expect(GRID_CELL).toBe(20);
});

test("with the grid on, actors created one by one fill the rows without skipping one", async () => {
  const f = await setup();
  await f.act(...siteType);
  for (const name of ["A", "B", "C"]) await f.act(...site(name));
  const ys = (await f.query("graph.graph_node")).map((node) => Number(node.y));
  expect(ys.slice(1).map((y, i) => y - ys[i]!)).toEqual([120, 120]);
});
