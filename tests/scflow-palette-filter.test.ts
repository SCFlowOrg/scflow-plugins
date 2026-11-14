import { expect, test } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, addScopeLanes, ensureGraph, filterPaletteByDomains, projectLanes, scopeOfLane } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

test("palette domain filter keeps a type when one of its domains is checked", () => {
  const nodes = [
    { id: "plant", domains: ["physical"] },
    { id: "bank", domains: ["financial", "information"] },
    { id: "assemble" }, // transformation type: no domain
  ];
  expect(filterPaletteByDomains(nodes, ["physical"]).map((n) => n.id)).toEqual(["plant", "assemble"]);
  expect(filterPaletteByDomains(nodes, ["information"]).map((n) => n.id)).toEqual(["bank", "assemble"]);
  expect(filterPaletteByDomains(nodes, []).map((n) => n.id)).toEqual(["assemble"]);
});

test("a lane resolves to the scope it shows", async () => {
  const core = createScflowTestRuntime({ area: "palette-filter-lane" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const [scope] = (await writeRecords(core.mcl, locator, { kind: "create", schema: "scflow.scope", input: { display_name: { en: "MAKE" } } } as never)).after as Record<string, unknown>[];
  const graph = await ensureGraph(core.mcl, locator);
  await addScopeLanes(core.mcl, locator, graph, [String(scope!.id)], { x: 0, y: 0 });
  const [lane] = await projectLanes(core.mcl, locator, graph, "en");
  expect(await scopeOfLane(core.mcl, locator, lane!.id)).toBe(String(scope!.id));
});
