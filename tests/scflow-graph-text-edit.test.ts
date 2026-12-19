import { expect, test } from "bun:test";
import type { CorePluginApi } from "document-runtime-core";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createTableWriter } from "../plugins/core-plugin/src/tableWriter";
import { createTestDocument } from "./helpers/runtime";
import { registerGraphTextEdit, type GraphTextSources } from "../plugins/scflow/src/textEdit";

type Handler = (event: { payload: Record<string, unknown> }) => unknown;

/** The handlers registered by the module, over a fake model holding `rows` by schema. */
function setup(rows: Record<string, Record<string, unknown>[]>, sources: Partial<GraphTextSources>, languages: string[] = []) {
  const handlers = new Map<string, Handler>();
  const emitted: Array<{ event: string; payload: unknown }> = [];
  const refusals: string[] = [];
  const ctx = {
    i18n: { locale: "fr" },
    getServices: () => ({ notifications: { notify: (_title: string, message: string) => void refusals.push(message) } }),
    registerHandler: (id: string, handler: Handler) => void handlers.set(id, handler),
    emit: (event: string, payload: unknown) => void emitted.push({ event, payload }),
  } as unknown as PluginContext;
  const core = {
    locatorOf: (docId: string) => docId,
    languagesOf: () => languages,
    mcl: {
      runCommand: async (_locator: string, command: { schema: string; filters: { id: string } }) => ({
        after: (rows[command.schema] ?? []).filter((row) => row["id"] === command.filters.id),
      }),
    },
  } as unknown as CorePluginApi;
  registerGraphTextEdit(ctx, core, {
    docOf: () => "doc",
    nodes: () => [],
    lanes: () => [],
    annotations: () => [],
    ...sources,
  });
  return { emitted, refusals, run: async (id: string, payload: Record<string, unknown>) => void (await handlers.get(id)!({ payload })) };
}

test("renaming an actor node writes its name as a string", async () => {
  const { run, emitted } = setup(
    { "scflow.actor": [{ id: "a1", name: "Plant" }] },
    { nodes: () => [{ id: "n1", kind: "actor", actorId: "a1" } as never] },
  );
  await run("scflow/graph.node.text", { nodeId: "n1", text: "  Usine  " });
  expect(emitted).toEqual([{ event: "core-plugin/row.update", payload: { docId: "doc", schema: "actor", rowId: "a1", key: "name", value: "Usine" } }]);
});

test("an empty text, an item node and a transformation node are not renamed", async () => {
  const { run, emitted } = setup(
    { "scflow.actor": [{ id: "a1", name: "Plant" }] },
    { nodes: () => [{ id: "n1", kind: "actor", actorId: "a1" }, { id: "n2", kind: "item_at_actor", itemAtActorId: "h1" }, { id: "n3", kind: "transformation", transformationId: "t1" }] as never },
  );
  await run("scflow/graph.node.text", { nodeId: "n1", text: "   " });
  await run("scflow/graph.node.text", { nodeId: "n2", text: "Palette" });
  await run("scflow/graph.node.text", { nodeId: "n3", text: "Assemblage" });
  expect(emitted).toEqual([]);
});

test("a lane renames its scope, unless the lane has a label of its own", async () => {
  const lanes = () => [{ id: "l1", scopeId: "s1" }, { id: "l2", scopeId: "s2" }] as never;
  const { run, emitted } = setup(
    {
      "scflow.scope": [{ id: "s1", name: "Europe" }, { id: "s2", name: "Asia" }],
      "graph.graph_lane": [{ id: "l1" }, { id: "l2", label: { en: "Custom" } }],
    },
    { lanes },
  );
  await run("scflow/graph.lane.text", { laneId: "l1", text: "Europe du Nord" });
  await run("scflow/graph.lane.text", { laneId: "l2", text: "Asie" });
  expect(emitted).toEqual([{ event: "core-plugin/row.update", payload: { docId: "doc", schema: "scope", rowId: "s1", key: "name", value: { fr: "Europe du Nord" } } }]);
});

test("a lane of an actor renames the actor, not its interior, and the marker of the icon is not part of the name", async () => {
  const { run, emitted } = setup(
    { "scflow.actor": [{ id: "a1", name: "Lyon" }], "scflow.scope": [{ id: "s9", name: "Lyon" }], "graph.graph_lane": [{ id: "l1" }] },
    { lanes: () => [{ id: "l1", kind: "actor", actorId: "a1", scopeId: "s9", icon: "site" }] as never },
  );
  await run("scflow/graph.lane.text", { laneId: "l1", text: "▪ Lille" });
  expect(emitted).toEqual([{ event: "core-plugin/row.update", payload: { docId: "doc", schema: "actor", rowId: "a1", key: "name", value: "Lille" } }]);
});

test("a scope node renames its scope", async () => {
  const { run, emitted } = setup(
    { "scflow.scope": [{ id: "s1", name: "Europe" }] },
    { nodes: () => [{ id: "n1", kind: "scope", scopeId: "s1" } as never] },
  );
  await run("scflow/graph.node.text", { nodeId: "n1", text: "Europe du Nord" });
  expect(emitted).toEqual([{ event: "core-plugin/row.update", payload: { docId: "doc", schema: "scope", rowId: "s1", key: "name", value: { fr: "Europe du Nord" } } }]);
});

test("a note is updated for the current language only, and never emptied", async () => {
  const { run, emitted } = setup({}, { annotations: () => [{ id: "an1", noteId: "note1" }] as never });
  await run("scflow/graph.annotation.text", { annotationId: "an1", text: "À vérifier" });
  await run("scflow/graph.annotation.text", { annotationId: "an1", text: "  " });
  expect(emitted).toEqual([{ event: "scflow/notes.update", payload: { docId: "doc", note: "note1", content: { fr: "À vérifier" } } }]);
});

test("a name is not edited in a language other than the source language of the project", async () => {
  const { run, emitted, refusals } = setup(
    { "scflow.actor": [{ id: "a1", name: "Plant" }] },
    { nodes: () => [{ id: "n1", kind: "actor", actorId: "a1" } as never] },
    ["en", "fr"],
  );
  await run("scflow/graph.node.text", { nodeId: "n1", text: "Usine" });
  expect(emitted).toEqual([]);
  expect(refusals).toHaveLength(1);
  expect(refusals[0]).toContain("source language");
});

/** The edit run against the model: the event of the handler goes to the writer of tables, as `core-plugin` does. */
async function editedModel(text: string, actor: string) {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params) as Promise<Record<string, unknown>>;
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_actor", { type: "Site", name: "Plant" });
  await exec("scflow/create_actor", { type: "Site", name: "Depot" });
  const query = async (name: string) => ((await mcl.runCommand(locator, { kind: "query", schema: "scflow.actor", filters: { name } } as never)).after as Record<string, unknown>[])[0];
  const target = await query(actor);
  const writer = createTableWriter(runtime as never);
  const handlers = new Map<string, Handler>();
  const ctx = {
    i18n: { locale: "en" },
    registerHandler: (id: string, handler: Handler) => void handlers.set(id, handler),
    emit: (event: string, payload: Record<string, string>) => { if (event === "core-plugin/row.update") pending.push(writer.setProperty(payload.docId!, payload.schema!, payload.rowId!, payload.key!, payload.value)); },
    getServices: () => ({ notifications: { notify() {} } }),
  } as unknown as PluginContext;
  const pending: Promise<unknown>[] = [];
  const core = { locatorOf: runtime.locatorOf, mcl, languagesOf: () => ["en"] } as unknown as CorePluginApi;
  registerGraphTextEdit(ctx, core, { docOf: () => docId, nodes: () => [{ id: "n1", kind: "actor", actorId: String(target!.id) } as never], lanes: () => [], annotations: () => [] });
  await handlers.get("scflow/graph.node.text")!({ payload: { nodeId: "n1", text } });
  const outcome = await Promise.allSettled(pending);
  return { outcome, query };
}

test("renaming an actor node is accepted by the model, which keeps the name as a string", async () => {
  const { outcome, query } = await editedModel("  Factory  ", "Plant");
  expect(outcome.map((r) => r.status)).toEqual(["fulfilled"]);
  expect(await query("Plant")).toBeUndefined();
  expect((await query("Factory"))?.name).toBe("Factory");
});

test("a name already used among its siblings is refused by the model and the old name stays", async () => {
  const { outcome, query } = await editedModel("Depot", "Plant");
  expect(outcome.map((r) => r.status)).toEqual(["rejected"]);
  expect((await query("Plant"))?.name).toBe("Plant");
});

// ---- palettes: a type or a scope renamed on its card ----------------------------------------------------------------

test("each section of the type palette renames the row of its schema, with the name as a map for the language shown", async () => {
  const sections = { actor_types: "actor_type", item_types: "item_type", transformation_types: "transformation_type", flow_types: "flow_type", route_types: "route_type", scope_types: "scope_type" };
  for (const [sectionId, schema] of Object.entries(sections)) {
    const { run, emitted } = setup({ [`scflow.${schema}`]: [{ id: "r1", name: "Old" }] }, {});
    await run("scflow/palette.text", { id: "r1", sectionId, text: "  New  " });
    expect(emitted).toEqual([{ event: "core-plugin/row.update", payload: { docId: "doc", schema, rowId: "r1", key: "name", value: { fr: "New" } } }]);
  }
});

test("a name written in a palette keeps the other languages", async () => {
  const { run, emitted } = setup({ "scflow.flow_type": [{ id: "r1", name: { en: "Delivery", fr: "Livraison" } }] }, {}, ["en", "fr"]);
  await run("scflow/palette.text", { id: "r1", sectionId: "flow_types", text: "Expédition" });
  expect((emitted[0]!.payload as { value: unknown }).value).toEqual({ en: "Delivery", fr: "Expédition" });
});

test("an empty text, a tag style, an entity section and an unknown row are not renamed in a palette", async () => {
  const { run, emitted } = setup({ "scflow.actor_type": [{ id: "r1", name: "Site" }] }, {});
  await run("scflow/palette.text", { id: "r1", sectionId: "actor_types", text: "   " });
  await run("scflow/palette.text", { id: "r1", sectionId: "tag_node_styles", text: "Hot" });
  await run("scflow/palette.text", { id: "r1", sectionId: "actor_type/t1", text: "Hot" });
  await run("scflow/palette.text", { id: "r2", sectionId: "actor_types", text: "Hot" });
  expect(emitted).toEqual([]);
});

test("a type name already used is refused by the model and the old name stays", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params) as Promise<Record<string, unknown>>;
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_actor_type", { name: "Depot", domains: ["physical"] });
  const types = async () => (await mcl.runCommand(locator, { kind: "query", schema: "scflow.actor_type" } as never)).after as Record<string, unknown>[];
  const site = (await types()).find((t) => (t["name"] as Record<string, string>)["en"] === "Site")!;
  const writer = createTableWriter(runtime as never);
  const handlers = new Map<string, Handler>();
  const pending: Promise<unknown>[] = [];
  const ctx = {
    i18n: { locale: "en" },
    registerHandler: (id: string, handler: Handler) => void handlers.set(id, handler),
    emit: (event: string, payload: Record<string, string>) => { if (event === "core-plugin/row.update") pending.push(writer.setProperty(payload.docId!, payload.schema!, payload.rowId!, payload.key!, payload.value)); },
    getServices: () => ({ notifications: { notify() {} } }),
  } as unknown as PluginContext;
  const core = { locatorOf: runtime.locatorOf, mcl, languagesOf: () => ["en"] } as unknown as CorePluginApi;
  registerGraphTextEdit(ctx, core, { docOf: () => docId, nodes: () => [], lanes: () => [], annotations: () => [] });
  await handlers.get("scflow/palette.text")!({ payload: { id: String(site["id"]), sectionId: "actor_types", text: "Depot" } });
  expect((await Promise.allSettled(pending)).map((r) => r.status)).toEqual(["rejected"]);
  expect((await types()).map((t) => (t["name"] as Record<string, string>)["en"]).sort()).toEqual(["Depot", "Site"]);
  await handlers.get("scflow/palette.text")!({ payload: { id: String(site["id"]), sectionId: "actor_types", text: "Factory" } });
  expect((await Promise.allSettled(pending.slice(1))).map((r) => r.status)).toEqual(["fulfilled"]);
  expect((await types()).map((t) => (t["name"] as Record<string, string>)["en"]).sort()).toEqual(["Depot", "Factory"]);
});
