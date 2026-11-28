import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import { moduleDigest, readModuleManifest, type ModuleManifest } from "@scfloworg/core";
import { createEnvironment } from "@scfloworg/environment/browser";
import { createSectionsFormat } from "@scfloworg/format-file/browser";
import { defineModule } from "@scfloworg/module";
import { GRAPH_CODE } from "../packages/scflow-graph-core/actions";
import { createSectionsWorkspace } from "@scfloworg/workspace/browser";
import { SCFLOW_MODULE as scflowCore } from "../packages/scflow-graph-core/scflowModule";
import { convertLegacyDump } from "scflow-graph-core";

const read = (file: string): ModuleManifest => readModuleManifest(fs.readFileSync(file, "utf8"));
const core = read("node_modules/@scfloworg/module-scflow-core/module.yaml");
const graph = read("packages/scflow-graph-core/module.yaml");
const modules = [
  { manifest: core, digest: await moduleDigest(core) },
  { manifest: graph, digest: await moduleDigest(graph) },
];

const FIXTURES = "tests/fixtures/legacy";
const samples = fs.readdirSync(FIXTURES);
const dumpOf = (file: string) => JSON.parse(fs.readFileSync(`${FIXTURES}/${file}`, "utf8")).data;
const namespaces: Record<string, string> = Object.fromEntries([
  ...core.schemas.map((schema) => [schema.name, "scflow"]),
  ...graph.schemas.map((schema) => [schema.name, "graph"]),
]);

async function open(sections: Record<string, unknown>) {
  const file = createSectionsFormat();
  const environment = createEnvironment({ formats: [file] });
  environment.modules.install(scflowCore);
  environment.modules.install(defineModule(graph as never, GRAPH_CODE as never));
  const workspace = createSectionsWorkspace({ environment, file });
  return workspace.open("doc", { type: "scflow-model", title: "t", sections: new Map(Object.entries(sections)) });
}

describe("conversion of a current document", () => {
  test("finds the samples", () => expect(samples.length).toBe(4));

  for (const sample of samples) {
    test(`${sample} opens on the modules and keeps its instances`, async () => {
      const dump = dumpOf(sample);
      const doc = await open(convertLegacyDump(dump, modules).sections);
      expect(doc.readOnly).toBe(false);
      for (const [schema, instances] of Object.entries(dump.data as Record<string, object>)) {
        const count = Object.keys(instances).length;
        if (count === 0 || schema.endsWith("_style")) continue;
        const { after } = await doc.dataset.query({ kind: "query", schema: `${namespaces[schema]}.${schema}` });
        expect([schema, after.length]).toEqual([schema, count]);
      }
    });
  }

  test("styles become facet values under the key of their target", async () => {
    const dump = dumpOf("Model one.json");
    const style = Object.values(dump.data.graph_node_style as Record<string, Record<string, unknown>>)[0]!;
    const { sections } = convertLegacyDump(dump, modules);
    const stored = (sections.data.instances["graph.graph_node_style"] as Record<string, unknown>[])[0]!;
    expect(stored.id).toBe(style.id);
    expect(stored.actor_type).toBeUndefined();
    const doc = await open(sections);
    const { after } = await doc.dataset.query({ kind: "query", schema: "scflow.actor_type", filters: { id: style.id } });
    expect((after[0] as any).graph.icon).toBe(style.icon);
  });

  test("reports the fields the model no longer has", () => {
    const { dropped } = convertLegacyDump(dumpOf("Model one.json"), modules);
    expect(dropped.map((entry) => entry.property)).toContain("domain");
    // A flow has no name any more, and the group of a lane is no longer kept in the style of its scope (it is a
    // property of the scope: nothing is carried over from the old files).
    // Graph edges hold geometry only: their old ends and looks are reported as left out too.
    const dropped2 = convertLegacyDump(dumpOf("simple.json"), modules).dropped;
    expect(dropped2.filter((entry) => entry.schema === "graph_edge").map((entry) => entry.property)).toContain("source");
    expect(dropped2.filter((entry) => entry.schema !== "graph_edge" && entry.schema !== "graph_node")).toEqual([
      { schema: "flow", property: "display_name", count: 2 },
      { schema: "graph_lane_style", property: "group", count: 1 },
    ]);
  });

  test("moves a two-way graph edge to its flow", () => {
    const dump = {
      dataset: { name: "d" },
      data: {
        flow: { f: { id: "f", source: "a", destination: "b" } },
        graph_edge: { e: { id: "e", flow: "f", bidirectional: true } },
      },
    };
    const { sections, dropped } = convertLegacyDump(dump, modules);
    expect((sections.data.instances["scflow.flow"] as Record<string, unknown>[])[0]!.bidirectional).toBe(true);
    expect(dropped).toEqual([]);
  });

  test("reports an instance whose schema no longer exists", () => {
    const dump = { dataset: { name: "d" }, data: { item_on_flow: { x: { id: "x" } } } };
    expect(convertLegacyDump(dump, modules).dropped).toEqual([{ schema: "item_on_flow", count: 1 }]);
  });
});
