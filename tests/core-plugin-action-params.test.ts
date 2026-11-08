import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/scflow-core";
import { toFrameworkParameters } from "../plugins/core-plugin/src/actionParams";

test("union parameters (string or language map) leave the framework schema but stay required", () => {
  const create = ACTIONS.find((a) => a.id === "scflow/create_actor")!;
  const { schema, note } = toFrameworkParameters(create.parameters as never);
  expect(schema.properties.display_name).toBeUndefined();
  expect(schema.properties.type).toBeDefined();
  expect(schema.required).toContain("display_name");
  expect(schema.additionalProperties).toBeUndefined();
  expect(note).toContain("- display_name:");
});

test("every scflow parameter left in the framework schema has a single supported type", () => {
  for (const action of ACTIONS) {
    const { schema } = toFrameworkParameters(action.parameters as never);
    for (const prop of Object.values(schema.properties)) {
      expect(["string", "number", "boolean", "array", "object"]).toContain(prop.type as string);
    }
  }
});
