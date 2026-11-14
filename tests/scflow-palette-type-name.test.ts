import { expect, test } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, createTypeFromPalette } from "scflow-graph-core";

test("palette types are named after their kind, numbered when the name is taken", async () => {
  const core = createScflowTestRuntime({ area: "palette-type-name" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const names = async (schema: string) => ((await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[]).map((t) => t.display_name.en).sort();
  await createTypeFromPalette(core.mcl, locator, "actor_type", "en");
  await createTypeFromPalette(core.mcl, locator, "actor_type", "en");
  await createTypeFromPalette(core.mcl, locator, "item_type", "en");
  await createTypeFromPalette(core.mcl, locator, "transformation_type", "en");
  expect(await names("scflow.actor_type")).toEqual(["Actor", "Actor 2"]);
  expect(await names("scflow.item_type")).toEqual(["Item"]);
  expect(await names("scflow.transformation_type")).toEqual(["Transformation"]);
});
