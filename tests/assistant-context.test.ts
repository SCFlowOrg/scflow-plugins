/**
 * The context of the assistant: what it knows of the page of a graph, `current_context`, `describe_dataset` by scope and
 * the system prompt. The provider is the one of the plugin scflow, without the shell.
 */
import { expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { buildSystemPrompt, currentContext, describeByScope, nameScopesOf, type ContextProvider } from "ai-assistant-core";
import { GRAPH_SCHEMAS, assistantContext, ensureGraph, readScope, setGraphScope } from "scflow-graph-core";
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
  const supplier = await create("scflow.actor", { name: "Supplier", type });
  const line = await create("scflow.actor", { name: "Line 1", type, inside: plant });
  const press = await create("scflow.actor", { name: "Press", type, inside: plant });
  const plantStock = await create("scflow.item_at_actor", { actor: plant, item: steel });
  const lineStock = await create("scflow.item_at_actor", { actor: line, item: steel });
  const pressStock = await create("scflow.item_at_actor", { actor: press, item: steel });
  const supplierStock = await create("scflow.item_at_actor", { actor: supplier, item: steel });
  await create("scflow.flow", { from_held_item: lineStock, to_held_item: pressStock });
  await create("scflow.flow", { from_held_item: supplierStock, to_held_item: plantStock });
  const interior = (await writeRecords(core.mcl, locator, { kind: "query", schema: "scflow.scope", filters: { owner_actor: plant } })).after as Record<string, unknown>[];
  const graph = await ensureGraph(core.mcl, locator, "Detail", "left-to-right", "graph:2");
  return { core, locator, graph, plant, line, press, supplier, lineStock, interior: String(interior[0]!.id) };
}

/** The provider of the plugin scflow, with the graph of the page given by the test. */
function providerOf(f: Awaited<ReturnType<typeof fixture>>, active: () => string | null, selection = {}): ContextProvider {
  return {
    current: (locator) => assistantContext(f.core.mcl, locator, active(), "en", selection),
    readScope: async (locator, scope) => {
      const graph = active();
      const { graphScopeOf } = await import("scflow-graph-core");
      const fallback = scope || !graph ? undefined : (await graphScopeOf(f.core.mcl, locator, graph)).scopeId;
      return readScope(f.core.mcl, locator, "en", scope, fallback);
    },
  };
}

test("the context of the global page has no owner, the actors of the level, the tree of scopes and the vocabulary", async () => {
  const f = await fixture("ctx-global");
  const context = await assistantContext(f.core.mcl, f.locator, f.graph, "en");
  expect(context.scope).toBe("global scope");
  expect(context.owner).toBeUndefined();
  expect(context.actors.map((a) => a.name).sort()).toEqual(["Plant", "Supplier"]);
  expect(context.actors.find((a) => a.name === "Plant")?.has_interior).toBe(true);
  expect(context.scopes.find((s) => s.kind === "interior")).toMatchObject({ scope: "Plant", owner: "Plant", actors: 2 });
  expect(context.vocabulary.items).toEqual(["Steel"]);
  expect(context.vocabulary.actor_types).toEqual(["Site"]);
});

test("the context of the page of an interior names its scope, its owner, the held items of the owner and the selection", async () => {
  const f = await fixture("ctx-interior");
  await setGraphScope(f.core.mcl, f.locator, f.graph, f.interior);
  const context = await assistantContext(f.core.mcl, f.locator, f.graph, "en", { actors: [f.line], heldItems: [f.lineStock] });
  expect(context.scope).toBe("Plant");
  expect(context.owner).toBe("Plant");
  expect(context.actors.map((a) => a.name).sort()).toEqual(["Line 1", "Press"]);
  expect(context.held_items_of_owner).toEqual(["Steel at Plant"]);
  expect(context.selection).toEqual({ actors: ["Line 1"], held_items: ["Steel at Line 1"] });
  expect(JSON.stringify(context)).not.toContain(f.line);
});

test("with no active graph the context is the global scope and no selection", async () => {
  const f = await fixture("ctx-none");
  const context = await assistantContext(f.core.mcl, f.locator, null, "en");
  expect(context.scope).toBe("global scope");
  expect(context.selection).toEqual({});
});

test("current_context gives the provider's context and the notes of the document, in full", async () => {
  const f = await fixture("ctx-tool");
  await executeModelAction(f.core.mcl, f.locator, "scflow/add_document_note", { title: { en: "Purpose" }, content: { en: "x".repeat(300) } });
  const result = await currentContext(f.core.mcl, f.locator, providerOf(f, () => f.graph));
  expect(result.scope).toBe("global scope");
  const notes = result.document_notes as { content: Record<string, string> }[];
  expect(notes[0]!.content.en!.length).toBe(300);
  expect((await currentContext(f.core.mcl, f.locator)).scope).toBe("global scope");
});

test("describe_dataset reads one level: the global one by default, an interior by its scope, and the page of the context without it", async () => {
  const f = await fixture("ctx-dataset");
  const scopes = nameScopesOf(await f.core.installedManifests() as never);
  const names = ["scflow.actor", "scflow.item_at_actor", "scflow.flow", "scflow.scope", "scflow.item"];
  const actorsOf = (d: any) => d.instances["scflow.actor"].map((a: any) => a.reference).sort();
  const provider = providerOf(f, () => f.graph);
  const global: any = await describeByScope(f.core.mcl, f.locator, names, scopes, provider);
  expect(global.scope).toBe("global scope");
  expect(actorsOf(global)).toEqual(["Plant", "Supplier"]);
  expect(global.instances["scflow.flow"].length).toBe(1);
  expect(global.scopes_below).toEqual([{ scope: "Plant", kind: "interior" }]);
  expect(global.instances["scflow.item"].length).toBe(1);

  const inner: any = await describeByScope(f.core.mcl, f.locator, names, scopes, provider, "Plant");
  expect(inner.owner).toBe("Plant");
  expect(actorsOf(inner)).toEqual(["Line 1", "Press"]);
  expect(inner.instances["scflow.flow"].length).toBe(1);
  expect(inner.instances["scflow.item_at_actor"].length).toBe(3);

  await setGraphScope(f.core.mcl, f.locator, f.graph, f.interior);
  expect(actorsOf(await describeByScope(f.core.mcl, f.locator, names, scopes, provider))).toEqual(["Line 1", "Press"]);
  // The scope of the page is a default, never a limit.
  expect(actorsOf(await describeByScope(f.core.mcl, f.locator, names, scopes, provider, "global scope"))).toEqual(["Plant", "Supplier"]);
});

test("a scope that does not exist is refused with the names of the scopes", async () => {
  const f = await fixture("ctx-refused");
  const scopes = nameScopesOf(await f.core.installedManifests() as never);
  const result: any = await describeByScope(f.core.mcl, f.locator, ["scflow.actor"], scopes, providerOf(f, () => f.graph), "Nowhere");
  expect(result.error).toContain('No scope named "Nowhere"');
  expect(result.error).toContain("Plant");
  const none: any = await describeByScope(f.core.mcl, f.locator, ["scflow.actor"], scopes, undefined, "Plant");
  expect(none.error).toBeDefined();
});

test("the system prompt tells the assistant to begin each turn with current_context and that the page is never a limit", () => {
  const prompt = buildSystemPrompt();
  expect(prompt).toContain("Begin each turn by calling current_context");
  expect(prompt).toContain("never a limit");
});
