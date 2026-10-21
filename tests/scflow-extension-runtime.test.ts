import { expect, test } from "bun:test";
import { createCoreRuntime } from "@scfloworg/core-plugin-core";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS } from "scflow-graph-core";

test("shared builtin extensions survive document transaction creation and readback", async () => {
  const runtime = createCoreRuntime({ area: "extension-runtime-test" });
  await runtime.init();
  await runtime.registerSchemas("scflow", {
    scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
    schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
  });
  const locator = await runtime.createDocument("extension-runtime");
  await runtime.history.begin("extension-runtime", "create type");
  await runtime.mcl.runCommand(locator, { kind: "create", schema: "actor_type", input: {
    name: "plant", display_name: { en: "Plant" }, domains: ["physical"],
    color: "#008800", icon: "truck", shape: "ellipse", icon_variant: "silhouette", label_position: "above",
  } } as never);
  await runtime.history.prepare("extension-runtime");
  await runtime.history.commit("extension-runtime");
  const result = await runtime.mcl.runCommand(locator, { kind: "query", schema: "actor_type" } as never);
  expect(result.after[0]).toMatchObject({ color: "#008800", icon: "truck", shape: "ellipse", icon_variant: "silhouette", label_position: "above" });
  await runtime.disposeDocument("extension-runtime");
});