import { expect, test } from "bun:test";
import { effectiveSchemas } from "../scripts/schema-properties";

test("a schema inherits the properties of its parent", () => {
  const schemas = [
    { name: "base", properties: [{ name: "tags", type: "string" }] },
    { name: "child", extends: "base", properties: [{ name: "label", type: "string" }] },
  ];
  expect(effectiveSchemas(schemas).find((s) => s.name === "child")?.properties?.map((p) => p.name)).toEqual(["tags", "label"]);
});

test("a cycle of inheritance is refused", () => {
  expect(() => effectiveSchemas([{ name: "a", extends: "b" }, { name: "b", extends: "a" }])).toThrow(/Cyclic/);
});
