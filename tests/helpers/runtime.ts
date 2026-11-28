/** A document runtime with the SCFLOW modules installed, for the tests of the plugins. */
import fs from "node:fs";
import { readModuleManifest } from "@scfloworg/core";
import { defineModule } from "@scfloworg/module";
import { GRAPH_CODE } from "../../packages/scflow-graph-core/actions";
import { executeModelAction } from "../../packages/scflow-graph-core/modelActions";
import { SCFLOW_MODULE as scflowCore } from "../../packages/scflow-graph-core/scflowModule";
import { createDocumentRuntime, type HostAction } from "document-runtime-core";

const manifest = readModuleManifest(fs.readFileSync("packages/scflow-graph-core/module.yaml", "utf8"));
const graphModule = defineModule(manifest as never, GRAPH_CODE as never);

/** A document runtime with both SCFLOW modules installed; each document chooses its modules. */
export function createModulesRuntime() {
  const runtime = createDocumentRuntime();
  runtime.installModules([scflowCore, graphModule] as never);
  return runtime;
}

export function createScflowTestRuntime(_options?: unknown) {
  const runtime = createModulesRuntime();
  const envelope = (title: string) => ({ type: "scflow-model", title });
  return {
    ...runtime,
    init: async () => {},
    registerSchemas: async (..._args: unknown[]) => {},
    createDocument: (docId: string) => runtime.createDocument(docId, ["scflow:graph"], envelope(docId)),
    loadDocument: async (docId: string, sections: unknown) => {
      await runtime.disposeDocument(docId);
      return runtime.loadDocument(docId, sections, envelope(docId));
    },
    registerModelActions: (actions: readonly unknown[]) => runtime.registerHostActions(actions as HostAction[]),
    getModelActions: () => runtime.getHostActions(),
  };
}

let counter = 0;
export async function createTestDocument(_schemas?: unknown) {
  const runtime = createScflowTestRuntime();
  counter += 1;
  const docId = `doc${counter}`;
  const locator = await runtime.createDocument(docId);
  return { runtime, mcl: runtime.mcl, locator, docId };
}

/** Turns off the grid of a new graph, for a test that pins exact coordinates. */
export async function withoutGrid(runtime: unknown, locator: string, graph: string): Promise<string> {
  await executeModelAction(((runtime as { mcl?: unknown }).mcl ?? runtime) as never, locator, "graph/set_grid", { graph, enabled: false });
  return graph;
}
