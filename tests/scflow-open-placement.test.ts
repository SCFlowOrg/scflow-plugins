import { describe, expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import {
  GRAPH_SCHEMAS, addItemsToActor, addScopeLanes, ensureGraph, placeActors, projectLanes, projectNodes, resolveContainer, setActorContent, settleLaneGeometry,
} from "scflow-graph-core";
import { writeRecords } from "./helpers/records";
import { createTestDocument } from "./helpers/runtime";

const lane = (id: string, x: number, y: number, width: number, height: number) => ({ id, group: "", index: 1, x, y, width, height });
const boxes = (lanes: ReturnType<typeof lane>[]) => new Map(lanes.map((entry) => [entry.id, entry]));

describe("a lane that grows", () => {
  const before = [lane("make", 460, 0, 540, 560), lane("source", 1000, 0, 380, 560), lane("finance", 620, 780, 300, 180)];
  const grown = [lane("make", 460, 0, 540, 900), before[1]!, before[2]!];

  test("pushes the lane below it further down, not aside", () => {
    expect(settleLaneGeometry(grown, false, boxes(before)).find((move) => move.id === "finance"))
      .toMatchObject({ x: 620, y: 950, dx: 0, dy: 170 });
  });

  test("does so for horizontal lanes too", () => {
    const flip = (entry: ReturnType<typeof lane>) => lane(entry.id, entry.y, entry.x, entry.height, entry.width);
    const moves = settleLaneGeometry([flip(grown[0]!), flip(grown[2]!)], true, boxes([flip(before[0]!), flip(before[2]!)]));
    const finance = moves.find((move) => move.id === "finance")!;
    expect(finance.dx).toBeGreaterThan(0);
    expect(finance.x).toBeGreaterThanOrEqual(900);
  });
});

test("opening an actor ignores the nodes of the lanes below, which stay under it", async () => {
  const { mcl, locator } = await createTestDocument({
    scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
    schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
  } as never);
  const create = async (schema: string, input: Record<string, unknown>) => String((await writeRecords(mcl, locator, { kind: "create", schema, input })).after[0]!.id);
  const update = (schema: string, id: string, input: Record<string, unknown>) => writeRecords(mcl, locator, { kind: "update", schema, filters: { id }, input });
  const type = await create("scflow.actor_type", { name: { en: "Plant" }, domains: ["physical"] });
  // Enough items for a box that would reach the node of the lane below.
  const parts: string[] = [];
  for (let i = 1; i <= 16; i++) parts.push(await create("scflow.item_type", { name: { en: `Part ${i}` }, domain: "physical" }));
  const make = await create("scflow.scope", { name: { en: "Make" } });
  const finance = await create("scflow.scope", { name: { en: "Finance" } });
  const site = await create("scflow.actor", { name: "Site", type, scope: make });
  const bank = await create("scflow.actor", { name: "Bank", type, scope: finance });
  const graph = await ensureGraph(mcl, locator);
  await addScopeLanes(mcl, locator, graph, [make, finance], { x: 0, y: 0 });
  const [siteNode, bankNode] = await placeActors(mcl, locator, graph, [site, bank], { x: 200, y: 300 });
  const lanes = await projectLanes(mcl, locator, graph, "en");
  const laneOf = (scope: string) => lanes.find((entry) => entry.scopeId === scope)!;
  const container = (await resolveContainer(mcl, locator, graph, siteNode))!;
  await addItemsToActor(mcl, locator, graph, { itemTypeIds: parts }, container, { x: 240, y: 360 });
  await setActorContent(mcl, locator, graph, [site], false);
  // The closed actor, and under its lane the other one.
  await update("graph.graph_lane", laneOf(make).id, { x: 0, y: 0, width: 480, height: 560 });
  await update("graph.graph_lane", laneOf(finance).id, { x: 100, y: 580, width: 300, height: 200 });
  await update("graph.graph_node", siteNode!, { x: 240, y: 360 });
  await update("graph.graph_node", bankNode!, { x: 240, y: 680 });
  await setActorContent(mcl, locator, graph, [site], true);
  const content = (await projectNodes(mcl, locator, graph, "en")).filter((node) => node.parentId === siteNode);
  expect(Math.max(...content.map((node) => node.y))).toBeLessThan(580);
  const after = (await projectLanes(mcl, locator, graph, "en")).find((entry) => entry.scopeId === finance)!;
  expect(after).toMatchObject({ x: 100 });
});
