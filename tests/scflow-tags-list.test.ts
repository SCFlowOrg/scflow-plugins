import { expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { interiorOf, listTags } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";
import { createTestDocument } from "./helpers/runtime";

test("lists the tags with their carriers, and lights the held items of a tagged item", async () => {
  const { mcl, locator } = await createTestDocument(SCHEMAS as never);
  const create = async (schema: string, input: Record<string, unknown>) =>
    ((await writeRecords(mcl, locator, { kind: "create", schema: `scflow.${schema}`, input })).after as { id: string }[])[0]!.id;
  expect(await listTags(mcl, locator)).toEqual([]);
  const actorType = await create("actor_type", { name: { en: "Site" }, domains: ["physical"], tags: ["north"] });
  const paris = await create("actor", { name: "Paris", type: actorType, tags: ["north", "critical"] });
  const itemType = await create("item_type", { name: { en: "Part" }, domain: "physical" });
  const bolt = await create("item", { name: "Bolt", type: itemType, tags: ["critical"] });
  const held = await create("held_item", { holder: paris, item: bolt });

  const tags = await listTags(mcl, locator);
  expect(tags.map((t) => [t.tag, t.total])).toEqual([["critical", 2], ["north", 2]]);
  expect(tags[0]!.counts).toEqual({ actor: 1, item: 1 });
  expect(tags[0]!.carriers.sort()).toEqual([paris, bolt].sort());
  expect(tags[0]!.lit.sort()).toEqual([paris, bolt, held].sort());
  expect(tags[1]!.counts).toEqual({ actor: 1, actor_type: 1 });
});

test("the inside of an actor holds its held items, their declarations and its transformations", async () => {
  const { mcl, locator } = await createTestDocument(SCHEMAS as never);
  const create = async (schema: string, input: Record<string, unknown>) =>
    ((await writeRecords(mcl, locator, { kind: "create", schema: `scflow.${schema}`, input })).after as { id: string }[])[0]!.id;
  const actorType = await create("actor_type", { name: { en: "Site" }, domains: ["physical"] });
  const paris = await create("actor", { name: "Paris", type: actorType });
  const lyon = await create("actor", { name: "Lyon", type: actorType });
  const itemType = await create("item_type", { name: { en: "Part" }, domain: "physical" });
  const bolt = await create("item", { name: "Bolt", type: itemType });
  const held = await create("held_item", { holder: paris, item: bolt });
  await create("held_item", { holder: lyon, item: bolt });
  const source = await create("source", { held_item: held });
  const transformationType = await create("transformation_type", { name: { en: "Assembly" } });
  const make = await create("transformation", { name: "Make", holder: paris, type: transformationType });

  expect((await interiorOf(mcl, locator, [paris])).sort()).toEqual([held, source, make].sort());
});
