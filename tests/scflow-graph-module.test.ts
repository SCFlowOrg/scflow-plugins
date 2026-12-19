import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import { createModuleSet, readModuleManifest, type ModuleManifest } from "@scfloworg/core";
import { createEnvironment } from "@scfloworg/environment/browser";
import { createJsPersistenceInterface } from "@scfloworg/format-js/browser";
import { defineModule } from "@scfloworg/module";
import { GRAPH_CODE } from "../packages/scflow-graph-core/actions";
import { SCFLOW_MODULE as scflowCore } from "../packages/scflow-graph-core/scflowModule";

const dir = "packages/scflow-graph-core";
const text = fs.readFileSync(`${dir}/module.yaml`, "utf8");
const manifest: ModuleManifest = readModuleManifest(text);
const packageJson = JSON.parse(fs.readFileSync(`${dir}/package.json`, "utf8")) as { version: string };
const scflow = readModuleManifest(fs.readFileSync("node_modules/@scfloworg/module-scflow-core/module.yaml", "utf8"));

const FACETS: Record<string, string> = {
  graph_node_style: "scflow.actor_type",
  graph_item_style: "scflow.item_type",
  graph_transformation_style: "scflow.transformation_type",
  graph_lane_style: "scflow.scope",
  graph_scope_type_style: "scflow.scope_type",
  graph_flow_style: "scflow.flow_type",
  graph_route_style: "scflow.route_type",
};

describe("module scflow:graph", () => {
  test("has its identity, and the version of its package", () => {
    expect(manifest.name).toBe("scflow:graph");
    expect(manifest.namespace).toBe("graph");
    expect(manifest.version).toBe(packageJson.version);
    expect(manifest.dependencies.map((entry) => entry.module)).toEqual(["scflow:core"]);
  });

  test("resolves on scflow:core", () => {
    expect(createModuleSet([scflow, manifest]).resolveSchema("graph.graph_node")).toBeDefined();
  });

  test("declares the styles as facets and no extension", () => {
    expect(text).not.toMatch(/^\s*extension:/m);
    const targets = Object.fromEntries(
      manifest.schemas.flatMap((schema) => (schema.facet_of ? [[schema.name, schema.facet_of]] : [])),
    );
    expect(targets).toEqual(FACETS);
  });

  test("keeps the look of a type that has no stored style", async () => {
    const environment = createEnvironment({ formats: [createJsPersistenceInterface()] });
    environment.modules.install(scflowCore);
    environment.modules.install(defineModule(manifest as never, GRAPH_CODE as never));
    const dataset = await environment.datasets.create({ modules: ["scflow:graph"] });
    expect(dataset.modules.map((entry) => entry.module)).toContain("scflow:core");
    await dataset.run("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
    const types = (await dataset.query({ kind: "query", schema: "scflow.actor_type" })).after as Record<string, any>[];
    expect(types[0]!.graph.color).toBe("#3b82f6");
    expect(types[0]!.graph.shape).toBe("round-rectangle");
  });
});
