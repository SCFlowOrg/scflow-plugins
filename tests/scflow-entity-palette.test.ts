import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, projectEntityPalette } from "scflow-graph-core";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
const run = async (mcl: any, locator: string, cmd: unknown) => (await mcl.runCommand(locator, cmd as never)).after as any[];

test("entities palette lists every actor, placed or not, with type look, tag override and type domains", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [plant] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"], color: "#111111", shape: "ellipse" } });
  await run(mcl, locator, { kind: "create", schema: "actor", input: [
    { display_name: { en: "Zeta" }, type: plant.id },
    { display_name: { en: "Alpha" }, type: plant.id, tags: ["vip"] },
  ] });
  await run(mcl, locator, { kind: "create", schema: "tag_node_style", input: { tag: "vip", color: "#00ff00" } });
  const tiles = await projectEntityPalette(mcl, locator, "actor", "en");
  expect(tiles.map((t) => t.label)).toEqual(["Alpha", "Zeta"]);
  expect(tiles[0]!.style.color).toBe("#00ff00");
  expect(tiles[0]!.style.shape).toBe("ellipse");
  expect(tiles[1]!.style.color).toBe("#111111");
  expect(tiles[1]!.domains).toEqual(["physical"]);
});
