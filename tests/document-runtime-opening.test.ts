import { expect, test } from "bun:test";
import fs from "node:fs";
import { readModuleManifest } from "@scfloworg/core";
import { defineModule } from "@scfloworg/module";
import { GRAPH_CODE } from "../packages/scflow-graph-core/actions";
import { createDocumentRuntime } from "document-runtime-core";
import { SCFLOW_MODULE, convertLegacyDump } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const graphManifest = readModuleManifest(fs.readFileSync("packages/scflow-graph-core/module.yaml", "utf8"));
const GRAPH = defineModule(graphManifest as never, GRAPH_CODE as never);
const ENVELOPE = { type: "t", title: "A" };
const sample = (name: string) => JSON.parse(fs.readFileSync(`tests/fixtures/legacy/${name}.json`, "utf8")).data;

function runtimeWith(modules: unknown[] = [SCFLOW_MODULE, GRAPH]) {
  const runtime = createDocumentRuntime();
  runtime.installModules(modules as never);
  return runtime;
}

async function converted(runtime: ReturnType<typeof runtimeWith>, dump: unknown) {
  return convertLegacyDump(dump, await runtime.convertibleManifests()).sections;
}

test("Model one has flows between a parent and its child with no item: it opens read only", async () => {
  const runtime = runtimeWith();
  await runtime.loadDocument("a", await converted(runtime, sample("Model one")), ENVELOPE);
  expect(runtime.isReadOnly("a")).toBe(true);
  const { violations } = runtime.openingReport("a");
  expect(violations.length).toBe(17);
  expect(new Set(violations.map((entry) => entry.rule))).toEqual(new Set(["internal_flow_item"]));
});

const violating = () => ({
  dataset: { name: "d" },
  data: {
    actor_type: { p: { id: "p", display_name: { en: "P" }, domains: ["physical"], tags: [] }, f: { id: "f", display_name: { en: "F" }, domains: ["physical"], tags: [] } },
    actor: { a: { id: "a", display_name: { en: "A" }, type: "p", scope: null, tags: [] }, b: { id: "b", display_name: { en: "B" }, type: "f", scope: null, parent_actor: "a", tags: [] } },
    flow: { x: { id: "x", source: "a", destination: "b", tags: [] } },
  },
});

for (const name of ["simple", "Model two", "Model three"]) {
  test(`${name} satisfies the declared rules and opens editable`, async () => {
    const runtime = runtimeWith();
    await runtime.loadDocument("a", await converted(runtime, sample(name)), ENVELOPE);
    expect(runtime.openingReport("a").violations).toEqual([]);
    expect(runtime.isReadOnly("a")).toBe(false);
  });
}

test("a converted document that breaks a declared rule opens read only and lists the instances", async () => {
  const runtime = runtimeWith();
  await runtime.loadDocument("a", await converted(runtime, violating()), ENVELOPE);
  expect(runtime.isReadOnly("a")).toBe(true);
  expect(runtime.openingReport("a").violations.map((entry) => entry.key)).toContain("x");
  const { after } = await runtime.mcl.runCommand(runtime.locatorOf("a"), { kind: "query", schema: "scflow.flow" } as never);
  expect(after.length).toBe(1);
});

test("a read-only document refuses every write, and a framework transaction on it stays harmless", async () => {
  const first = runtimeWith();
  await first.createDocument("a", ["scflow:graph"], ENVELOPE);
  const saved = await first.saveDocument("a");
  const runtime = runtimeWith([SCFLOW_MODULE]);
  await runtime.loadDocument("a", saved, ENVELOPE);
  expect(runtime.isReadOnly("a")).toBe(true);
  const locator = runtime.locatorOf("a");
  await expect(writeRecords(runtime.mcl, locator, { kind: "create", schema: "scflow.scope", input: { display_name: { en: "S" } } } as never)).rejects.toMatchObject({ code: "read_only_dataset" });
  runtime.registerHostActions([{ id: "host/write", title: "Write", execute: () => "written" }]);
  await expect(runtime.runModelAction("a", "host/write", {})).rejects.toMatchObject({ code: "read_only_document" });
  await runtime.history.begin("a", "gesture");
  expect(await runtime.history.prepare("a")).toEqual({ changed: false, delta: null });
  await runtime.history.commit("a");
  expect(await runtime.ensureModule("a", "scflow:graph")).toEqual([]);
});

test("a compatible change of a module under the same version upgrades the document on open", async () => {
  const first = runtimeWith();
  await first.createDocument("a", ["scflow:graph"], ENVELOPE);
  const saved = await first.saveDocument("a");
  const changed = structuredClone(graphManifest) as any;
  changed.schemas.find((schema: any) => schema.name === "flow_graph").properties.push({ name: "extra", type: "string", default_value: "" });
  const runtime = runtimeWith([SCFLOW_MODULE, defineModule(changed, GRAPH_CODE as never)]);
  await runtime.loadDocument("a", saved, ENVELOPE);
  expect(runtime.isReadOnly("a")).toBe(false);
  expect(runtime.openingReport("a").major).toEqual([]);
});

test("a major upgrade is reported, and a conversion is not", async () => {
  const first = runtimeWith();
  await first.createDocument("a", ["scflow:graph"], ENVELOPE);
  const saved = await first.saveDocument("a");
  const runtime = runtimeWith([SCFLOW_MODULE, defineModule({ ...graphManifest, version: "2.0.0" } as never, GRAPH_CODE as never)]);
  await runtime.loadDocument("a", saved, ENVELOPE);
  expect(runtime.openingReport("a").major).toEqual([{ module: "scflow:graph", from: (graphManifest as { version: string }).version, to: "2.0.0" }]);
  const other = runtimeWith();
  await other.loadDocument("b", await converted(other, sample("simple")), ENVELOPE);
  expect(other.openingReport("b").major).toEqual([]);
});
