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
  const run = runtime.runModelAction.bind(runtime) as (docId: string, action: string, params: Record<string, unknown>, ...rest: unknown[]) => Promise<unknown>;
  // A flow always carries an item: a fixture that names none gets the default one.
  runtime.runModelAction = (async (docId: string, action: string, params: Record<string, unknown>, ...rest: unknown[]) =>
    run(docId, action, action === "scflow/create_flow" ? await withDefaultItem(runtime.mcl, runtime.locatorOf(docId), params)
      : action === "scflow/create_scope" ? await withDefaultScopeType(runtime.mcl, runtime.locatorOf(docId), params) : params, ...rest)) as never;
  return runtime;
}

/**
 * A flow always carries an item. A test that has no use for one gets a default item of the domain its flow type
 * says (physical without a type), created on first use, so that the fixtures keep to what they exercise.
 */
export async function withDefaultItem(mcl: any, locator: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (params.item || params.from_held_item) return params;
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];
  const text = (value: unknown) => (typeof value === "string" ? value : Object.values((value ?? {}) as object)[0]);
  const type = params.type ? (await query("scflow.flow_type")).find((t) => t.id === params.type || text(t.name) === text(params.type)) : undefined;
  return { ...params, item: await ensureDefaultItem(mcl, locator, String(type?.domain ?? "physical")) };
}

/**
 * A lane always has a scope type. A test that has no use for one gets a default scope type, created on first use,
 * so that the fixtures keep to what they exercise. The interior of an actor has none.
 */
export async function withDefaultScopeType(mcl: any, locator: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (params.type || params.owner_actor) return params;
  return { ...params, type: await ensureDefaultScopeType(mcl, locator) };
}

/** The default scope type, created when the document has none; returns its name. */
export async function ensureDefaultScopeType(mcl: any, locator: string): Promise<string> {
  const name = "Default scope type";
  const { after } = await mcl.runCommand(locator, { kind: "query", schema: "scflow.scope_type" } as never);
  const text = (value: unknown) => (typeof value === "string" ? value : Object.values((value ?? {}) as object)[0]);
  if (!(after as Record<string, any>[]).some((type) => text(type.name) === name)) await executeModelAction(mcl, locator, "scflow/create_scope_type", { name });
  return name;
}

/** The default item of a domain, created when the document has none; returns its name. */
export async function ensureDefaultItem(mcl: any, locator: string, domain = "physical"): Promise<string> {
  const name = `Default item (${domain})`;
  const { after } = await mcl.runCommand(locator, { kind: "query", schema: "scflow.item" } as never);
  if (!(after as Record<string, any>[]).some((item) => item.name === name)) {
    await executeModelAction(mcl, locator, "scflow/create_item_type", { name: `Default type (${domain})`, domain });
    await executeModelAction(mcl, locator, "scflow/create_item", { name, type: `Default type (${domain})` });
  }
  return name;
}

export function createScflowTestRuntime(_options?: unknown) {
  const runtime = createModulesRuntime();
  const envelope = (title: string) => ({ type: "scflow-model", title });
  return {
    ...runtime,
    runModelAction: runtime.runModelAction,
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
