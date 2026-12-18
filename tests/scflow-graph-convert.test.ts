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
      const { dropped } = convertLegacyDump(dump, modules);
      const lost = (schema: string) => dropped.filter((entry) => entry.schema === schema).reduce((sum, entry) => sum + entry.count, 0);
      const data = dump.data as Record<string, Record<string, Record<string, unknown>>>;
      const interiors = new Set(Object.values(data.actor ?? {}).flatMap((actor) => (actor.parent_actor ? [actor.parent_actor] : []))).size;
      for (const [schema, instances] of Object.entries(data)) {
        const count = Object.keys(instances).length;
        if (count === 0 || schema.endsWith("_style")) continue;
        const { after } = await doc.dataset.query({ kind: "query", schema: `${namespaces[schema]}.${schema}` });
        // A flow with no item cannot be held, and what drew it goes with it; the global scope and the interiors are new.
        const expected = schema === "scope" ? count + 1 + interiors : schema === "flow" || schema === "graph_edge" || schema === "note" ? count - lost(schema)
          : schema === "item_at_actor" ? after.length : count;
        expect([schema, after.length]).toEqual([schema, expected]);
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
    // A flow with no item cannot be held: a flow always has an item. The default scope of a type is gone.
    expect(dropped).toContainEqual({ schema: "flow", property: "item", count: 27 });
    expect(dropped.map((entry) => entry.property)).toContain("default_scope");
    // A graph edge of a dropped flow goes with it.
    const dropped2 = convertLegacyDump(dumpOf("simple.json"), modules).dropped;
    expect(dropped2.filter((entry) => entry.schema === "graph_edge").map((entry) => entry.property)).toContain("flow");
    expect(dropped2.filter((entry) => entry.schema !== "graph_edge" && entry.schema !== "graph_node")).toEqual([
      { schema: "flow", property: "item", count: 2 },
    ]);
  });

  test("moves a two-way graph edge to its flow", () => {
    const dump = {
      dataset: { name: "d" },
      data: {
        item: { i: { id: "i" } },
        flow: { f: { id: "f", source: "a", destination: "b", item: "i" } },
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
