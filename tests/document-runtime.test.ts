import { expect, test } from "bun:test";
import fs from "node:fs";
import { moduleDigest, readModuleManifest } from "@scfloworg/core";
import { defineModule } from "@scfloworg/module";
import { GRAPH_CODE } from "../packages/scflow-graph-core/actions";
import { SCFLOW_MODULE as scflowCore } from "../packages/scflow-graph-core/scflowModule";
import { createDocumentRuntime } from "document-runtime-core";
import { convertLegacyDump } from "scflow-graph-core";

const coreManifest = readModuleManifest(fs.readFileSync("node_modules/@scfloworg/module-scflow-core/module.yaml", "utf8"));
const graphManifest = readModuleManifest(fs.readFileSync("packages/scflow-graph-core/module.yaml", "utf8"));
const graphModule = defineModule(graphManifest as never, GRAPH_CODE as never);
const ENVELOPE = { type: "t", title: "A" };

function runtimeWith(modules: unknown[] = [scflowCore, graphModule]) {
  const runtime = createDocumentRuntime();
  runtime.installModules(modules as never);
  return runtime;
}

const count = async (runtime: ReturnType<typeof runtimeWith>, docId: string, schema: string) =>
  (await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema } as never)).after.length;

async function createType(runtime: ReturnType<typeof runtimeWith>, name: string) {
  await runtime.history.begin("a", name);
  await runtime.runModelAction("a", "scflow/create_actor_type", { display_name: name, domains: ["physical"] });
  const { delta } = await runtime.history.prepare("a");
  await runtime.history.commit("a");
  return delta;
}

test("actions join the framework transaction, and consecutive undos revert them", async () => {
  const runtime = runtimeWith();
  await runtime.createDocument("a", ["scflow:graph"], ENVELOPE);
  let changes = 0;
  runtime.onChange("a", () => (changes += 1));
  const first = await createType(runtime, "One");
  const second = await createType(runtime, "Two");
  expect(changes).toBe(2);
  expect(await count(runtime, "a", "scflow.actor_type")).toBe(2);
  for (const delta of [second, first]) {
    await runtime.history.begin("a", "undo");
    await runtime.history.revert("a", delta);
    await runtime.history.prepare("a");
    await runtime.history.commit("a");
  }
  expect(await count(runtime, "a", "scflow.actor_type")).toBe(0);
});

test("a refused action rolls back with its transaction", async () => {
  const runtime = runtimeWith();
  await runtime.createDocument("a", ["scflow:core"], ENVELOPE);
  await expect(runtime.runModelAction("a", "scflow/create_actor_type", { domains: [] })).rejects.toThrow();
  expect(await count(runtime, "a", "scflow.actor_type")).toBe(0);
});

test("an action of a module the document does not use is refused", async () => {
  const runtime = runtimeWith();
  await runtime.createDocument("a", ["scflow:core"], ENVELOPE);
  await expect(runtime.runModelAction("a", "graph/none", {})).rejects.toMatchObject({ code: "unknown_action" });
});

test("a presentation module is added once", async () => {
  const runtime = runtimeWith();
  await runtime.createDocument("a", ["scflow:core"], ENVELOPE);
  expect(await runtime.ensureModule("a", "scflow:graph")).toEqual(["scflow:graph"]);
  expect(await runtime.ensureModule("a", "scflow:graph")).toEqual([]);
  expect(await count(runtime, "a", "graph.graph_node")).toBe(0);
});

test("a converted document saves and reloads without loss", async () => {
  const modules = [
    { manifest: coreManifest, digest: await moduleDigest(coreManifest) },
    { manifest: graphManifest, digest: await moduleDigest(graphManifest) },
  ];
  const dump = JSON.parse(fs.readFileSync("tests/fixtures/legacy/Model two.json", "utf8")).data;
  const { sections } = convertLegacyDump(dump, modules);
  const runtime = runtimeWith();
  await runtime.loadDocument("a", sections, ENVELOPE);
  expect(runtime.isReadOnly("a")).toBe(false);
  const saved = await runtime.saveDocument("a");
  expect(Object.keys(saved)).toEqual(["modules", "model", "data"]);
  const again = runtimeWith();
  await again.loadDocument("a", saved, ENVELOPE);
  expect(await count(again, "a", "scflow.actor")).toBe(18);
});

test("a document that needs a module not installed opens read only", async () => {
  const first = runtimeWith();
  await first.createDocument("a", ["scflow:graph"], ENVELOPE);
  const saved = await first.saveDocument("a");
  const runtime = runtimeWith([scflowCore]);
  await runtime.loadDocument("a", saved, ENVELOPE);
  expect(runtime.isReadOnly("a")).toBe(true);
  await expect(runtime.runModelAction("a", "scflow/create_actor_type", { display_name: "P", domains: ["physical"] })).rejects.toThrow();
});

test("a second module at another version is refused", () => {
  const runtime = runtimeWith();
  const other = defineModule({ ...graphManifest, version: "9.0.0" } as never, GRAPH_CODE as never);
  expect(() => runtime.installModules([other])).toThrow();
});

test("a name is qualified from the installed modules", () => {
  const runtime = runtimeWith();
  expect(runtime.qualify("actor")).toBe("scflow.actor");
  expect(runtime.qualify("graph_node")).toBe("graph.graph_node");
  expect(runtime.qualify("unknown")).toBe("unknown");
});

test("document languages: set on creation, changed, undone", async () => {
  const runtime = runtimeWith();
  await runtime.createDocument("l", ["scflow:core"], { ...ENVELOPE, languages: ["fr"] });
  expect(runtime.languagesOf("l")).toEqual(["fr"]);
  await runtime.history.begin("l", "langs");
  await runtime.setLanguages("l", ["fr", "en"]);
  const { delta } = await runtime.history.prepare("l");
  await runtime.history.commit("l");
  expect(runtime.languagesOf("l")).toEqual(["fr", "en"]);
  await runtime.history.begin("l", "undo");
  await runtime.history.revert("l", delta);
  await runtime.history.commit("l");
  expect(runtime.languagesOf("l")).toEqual(["fr"]);
});
