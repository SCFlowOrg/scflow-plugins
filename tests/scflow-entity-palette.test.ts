import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, projectEntityPaletteSections } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
const run = async (mcl: any, locator: string, cmd: unknown) => (await writeRecords(mcl, locator, cmd)).after as any[];

test("entities palette groups entities in one section per type, item types first then actor types", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [plant] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"], graph: { color: "#111111", shape: "ellipse" } } });
  const [empty] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Empty" }, domains: ["physical"] } });
  const [widget] = await run(mcl, locator, { kind: "create", schema: "scflow.item_type", input: { display_name: { en: "Widget" }, domain: "physical" } });
  await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: [
    { display_name: { en: "Zeta" }, type: plant.id },
    { display_name: { en: "Alpha" }, type: plant.id, tags: ["vip"] },
  ] });
  await run(mcl, locator, { kind: "create", schema: "scflow.item", input: [{ display_name: { en: "Box" }, type: widget.id }] });
  await run(mcl, locator, { kind: "create", schema: "graph.tag_node_style", input: { tag: "vip", color: "#00ff00" } });
  const sections = await projectEntityPaletteSections(mcl, locator, "en");
  expect(sections.map((s) => `${s.schema}:${s.title}`)).toEqual(["item:Widget", "actor:Empty", "actor:Plant"]);
  expect(sections[0]!.id).toBe(`item_type/${widget!.id}`);
  expect(sections[0]!.items.map((i) => i.label)).toEqual(["Box"]);
  const plantSection = sections[2]!;
  expect(plantSection.id).toBe(`actor_type/${plant!.id}`);
  expect(plantSection.items.map((i) => i.label)).toEqual(["Alpha", "Zeta"]);
  expect(plantSection.items[0]!.style.color).toBe("#00ff00");
  expect(plantSection.items[0]!.style.shape).toBe("ellipse");
  expect(plantSection.items[1]!.style.color).toBe("#111111");
  expect(plantSection.items[1]!.domains).toEqual(["physical"]);
  expect(sections[1]!.items).toEqual([]);
});
