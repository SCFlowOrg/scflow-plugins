/**
 * The context of the assistant: what it knows of the active graph, `current_context`, `describe_dataset` by scope and
 * the system prompt. The provider is the one of the plugin scflow, without the shell.
 */
import { expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { buildSystemPrompt, currentContext, describeByScope, nameScopesOf, type ContextProvider } from "ai-assistant-core";
import { GRAPH_SCHEMAS, assistantContext, ensureGraph, readScope } from "scflow-graph-core";
import { createScflowTestRuntime } from "./helpers/runtime";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { writeRecords } from "./helpers/records";

async function fixture(area: string) {
  const core = createScflowTestRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const create = async (schema: string, input: Record<string, unknown>) => {
    const [row] = (await writeRecords(core.mcl, locator, { kind: "create", schema, input })).after as Record<string, unknown>[];
    return String(row!.id);
  };
  const type = await create("scflow.actor_type", { name: { en: "Site" }, domains: ["physical"] });
  const itemType = await create("scflow.item_type", { name: { en: "Material" }, domain: "physical" });
  const steel = await create("scflow.item", { name: "Steel", type: itemType });
  const plant = await create("scflow.actor", { name: "Plant", type });
  const scopeType = await create("scflow.scope_type", { name: { en: "Region" } });
  const north = await create("scflow.scope", { name: { en: "North" }, type: scopeType });
  const line = await create("scflow.actor", { name: "Line 1", type, scope: north });
  const supplier = await create("scflow.actor", { name: "Supplier", type });
  const plantStock = await create("scflow.item_at_actor", { actor: plant, item: steel });
  const lineStock = await create("scflow.item_at_actor", { actor: line, item: steel });
  const supplierStock = await create("scflow.item_at_actor", { actor: supplier, item: steel });
  await create("scflow.flow", { from_held_item: plantStock, to_held_item: lineStock });
  await create("scflow.flow", { from_held_item: supplierStock, to_held_item: plantStock });
  const graph = await ensureGraph(core.mcl, locator, "Network", "left-to-right", "graph:2");
  const inside = await ensureGraph(core.mcl, locator, "Plant", "left-to-right", "graph:3", plant);
  return { core, locator, graph, inside, plant, line, supplier, plantStock };
}

/** The provider of the plugin scflow, with the graph of the page given by the test. */
function providerOf(f: Awaited<ReturnType<typeof fixture>>, active: () => string | null, selection = {}): ContextProvider {
  return {
    current: (locator) => assistantContext(f.core.mcl, locator, active(), "en", selection),
    readScope: async (locator, scope) => {
      const graph = active();
      const { graphActorOf } = await import("scflow-graph-core");
      const fallback = scope || !graph ? undefined : await graphActorOf(f.core.mcl, locator, graph);
      return readScope(f.core.mcl, locator, "en", scope, fallback);
    },
  };
}

test("the context of a graph of the network has the actors with their scopes, the scopes and the vocabulary", async () => {
  const f = await fixture("ctx-network");
  const context: any = await assistantContext(f.core.mcl, f.locator, f.graph, "en");
  expect(context.graph_of_actor).toBeUndefined();
  expect(context.actors.map((a: any) => a.name).sort()).toEqual(["Line 1", "Plant", "Supplier"]);
  expect(context.actors.find((a: any) => a.name === "Line 1").scope).toBe("North");
  expect(context.scopes).toEqual([{ scope: "North", actors: 1 }]);
  expect(context.vocabulary.items).toEqual(["Steel"]);
  expect(context.vocabulary.actor_types).toEqual(["Site"]);
});

test("the context of the graph of an actor names the actor, its held items and the selection", async () => {
  const f = await fixture("ctx-actor");
  const context: any = await assistantContext(f.core.mcl, f.locator, f.inside, "en", { heldItems: [f.plantStock] });
  expect(context.graph_of_actor).toBe("Plant");
  expect(context.actors).toBeUndefined();
  expect(context.held_items).toEqual(["Steel at Plant"]);
  expect(context.selection).toEqual({ held_items: ["Steel at Plant"] });
  expect(JSON.stringify(context)).not.toContain(f.plantStock);
});

test("with no active graph the context is the network and no selection", async () => {
  const f = await fixture("ctx-none");
  const context: any = await assistantContext(f.core.mcl, f.locator, null, "en");
  expect(context.actors).toHaveLength(3);
  expect(context.selection).toEqual({});
});

test("current_context gives the provider's context and the notes of the document, in full", async () => {
  const f = await fixture("ctx-tool");
  await executeModelAction(f.core.mcl, f.locator, "scflow/add_document_note", { title: { en: "Purpose" }, content: { en: "x".repeat(300) } });
  const result = await currentContext(f.core.mcl, f.locator, providerOf(f, () => f.graph));
  expect(result.actors).toHaveLength(3);
  const notes = result.document_notes as { content: Record<string, string> }[];
  expect(notes[0]!.content.en!.length).toBe(300);
  expect(await currentContext(f.core.mcl, f.locator)).toHaveProperty("document_notes");
});

test("describe_dataset reads the whole model, the actors of a scope, or the actor of the graph", async () => {
  const f = await fixture("ctx-dataset");
  const scopes = nameScopesOf(await f.core.installedManifests() as never);
  const names = ["scflow.actor", "scflow.item_at_actor", "scflow.flow", "scflow.scope", "scflow.item"];
  const actorsOf = (d: any) => d.instances["scflow.actor"].map((a: any) => a.reference).sort();
  let active = f.graph;
  const provider = providerOf(f, () => active);
  const whole: any = await describeByScope(f.core.mcl, f.locator, names, scopes, provider);
  expect(actorsOf(whole)).toEqual(["Line 1", "Plant", "Supplier"]);
  expect(whole.instances["scflow.flow"].length).toBe(2);

  const north: any = await describeByScope(f.core.mcl, f.locator, names, scopes, provider, "North");
  expect(north.scope).toBe("North");
  expect(actorsOf(north)).toEqual(["Line 1"]);
  expect(north.instances["scflow.item"].length).toBe(1);

  active = f.inside;
  expect(actorsOf(await describeByScope(f.core.mcl, f.locator, names, scopes, provider))).toEqual(["Plant"]);
  // The actor of the graph is a default, never a limit.
  expect(actorsOf(await describeByScope(f.core.mcl, f.locator, names, scopes, provider, "North"))).toEqual(["Line 1"]);
});

test("a scope that does not exist is refused with the names of the scopes", async () => {
  const f = await fixture("ctx-refused");
  const scopes = nameScopesOf(await f.core.installedManifests() as never);
  const result: any = await describeByScope(f.core.mcl, f.locator, ["scflow.actor"], scopes, providerOf(f, () => f.graph), "Nowhere");
  expect(result.error).toContain('No scope named "Nowhere"');
  expect(result.error).toContain("North");
  const none: any = await describeByScope(f.core.mcl, f.locator, ["scflow.actor"], scopes, undefined, "North");
  expect(none.error).toBeDefined();
});

test("the system prompt tells the assistant to begin each turn with current_context and that the page is never a limit", () => {
  const prompt = buildSystemPrompt();
  expect(prompt).toContain("Begin each turn by calling current_context");
  expect(prompt).toContain("never a limit");
});
