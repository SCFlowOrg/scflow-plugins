import { expect, test } from "bun:test";
import { createCoreRuntime } from "@scfloworg/core-plugin-core";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS } from "scflow-graph-core";
import { registerProperties } from "../plugins/core-plugin/src/properties";
import type { PluginContext } from "@app/kernel/plugin-api";

test("editing a restored pre-style file fills missing extension defaults and supports undo and save", async () => {
  const old = createCoreRuntime({ area: "pre-style-source" });
  await old.init();
  await old.registerSchemas("scflow", SCHEMAS);
  const oldLocator = await old.createDocument("legacy");
  await old.mcl.runCommand(oldLocator, { kind: "create", schema: "actor_type", input: {
    display_name: { en: "Plant" }, domains: ["physical"],
  } } as never);
  const dump = await old.saveDocument("legacy");
  const runtime = createCoreRuntime({ area: "pre-style-restored" });
  await runtime.init();
  const schemas = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
  await runtime.registerSchemas("scflow", schemas);
  const locator = await runtime.loadDocument("restored", dump);
  const ctx = { ui: { define() {} }, registerHandler() {} } as unknown as PluginContext;
  const properties = registerProperties(ctx, runtime, { get: () => ({ activeDocId: null }), subscribe: () => () => {} });
  properties.trackSchemas("scflow", schemas);
  const read = async () => (await runtime.mcl.runCommand(locator, { kind: "query", schema: "actor_type" } as never)).after[0] as Record<string, unknown>;
  const before = await read();
  expect(before.shape).toBe("round-rectangle"); // core now fills extension defaults on restore
  const id = before.id;
  if (typeof id !== "string") throw new Error("Missing actor type id");
  await expect(runtime.mcl.runCommand(locator, { kind: "update", schema: "actor_type", filters: { id }, input: { color: "#aa2244" } } as never)).rejects.toThrow('got undefined');
  await runtime.history.begin("restored", "edit legacy style");
  await properties.updateProperty(locator, "actor_type", id, "color", "#aa2244");
  const delta = await runtime.history.prepare("restored");
  await runtime.history.commit("restored");
  expect(await read()).toMatchObject({ color: "#aa2244", icon: "factory", icon_variant: "outline", shape: "round-rectangle", label_position: "inside", display_name: { en: "Plant" }, domains: ["physical"] });
  if (!delta.delta) throw new Error("Style edit must produce an undo delta");
  await runtime.history.revert("restored", delta.delta);
  expect((await read()).color).toBeUndefined();
  await properties.updateProperty(locator, "actor_type", id, "color", "#aa2244");
  await properties.updateProperty(locator, "actor_type", id, "shape", "ellipse");
  expect(await read()).toMatchObject({ color: "#aa2244", shape: "ellipse" });
  const saved = await runtime.saveDocument("restored");
  const reopened = await runtime.loadDocument("reopened", saved);
  expect((await runtime.mcl.runCommand(reopened, { kind: "query", schema: "actor_type" } as never)).after[0]).toMatchObject({ color: "#aa2244", shape: "ellipse" });
  await runtime.disposeDocument("reopened");
  await runtime.disposeDocument("restored");
  await old.disposeDocument("legacy");
});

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