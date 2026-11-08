import { expect, test } from "bun:test";
import { effectiveSchemas } from "../scripts/schema-properties";
import { GRAPH_SCHEMAS } from "scflow-graph-core";
import { SCHEMAS } from "@scfloworg/scflow-core";

test("extension fields are inherited and conflicting names are rejected", () => {
  const schemas = [
    { name: "actor_type", properties: [{ name: "name", type: "string" }] },
    { name: "special_type", extends: "actor_type", properties: [] },
    { name: "style", properties: [{ name: "type", type: "actor_type", extension: true }, { name: "color", type: "string", default_value: "red" }] },
  ];
  expect(effectiveSchemas(schemas).find((s) => s.name === "special_type")?.properties?.map((p) => p.name)).toEqual(["name", "color"]);
  expect(() => effectiveSchemas([...schemas, { name: "other_style", properties: [{ name: "type", type: "actor_type", extension: true }, { name: "color", type: "string" }] }])).toThrow("Extension property collision");
});