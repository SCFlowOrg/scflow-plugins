import { expect, test } from "bun:test";
import { routeCreate, routeDelete, routeEdit, type RoutingManifest } from "document-runtime-core/routing";
import { createTableWriter } from "../plugins/core-plugin/src/tableWriter";
import { createTestDocument } from "./helpers/runtime";

const manifests: RoutingManifest[] = [
  {
    namespace: "scflow",
    schemas: [
      { name: "annotable", properties: [{ name: "tags", type: "string" }] },
      { name: "actor_type", crud: { create: "scflow/create_actor_type", delete: "scflow/delete_actor_type" }, extends: "annotable", properties: [{ name: "name", type: "string" }] },
      { name: "flow", crud: { update: "scflow/update_flow" }, properties: [{ name: "item", type: "item", updated_by: "scflow/set_flow_item" }, { name: "bidirectional", type: "boolean" }] },
      { name: "log", crud: { create: "none", update: "none", delete: "none" }, properties: [{ name: "text", type: "string" }] },
    ],
  },
  {
    namespace: "graph",
    schemas: [{ name: "graph_node_style", facet_of: "scflow.actor_type", properties: [{ name: "color", type: "string" }] }],
  },
];

test("an edit goes to the action the schema declares", () => {
  expect(routeEdit(manifests, "actor_type", "name")).toEqual({ action: "scflow/update_actor_type", param: "name" });
  expect(routeEdit(manifests, "flow", "bidirectional")).toEqual({ action: "scflow/update_flow", param: "bidirectional" });
  expect(routeEdit(manifests, "flow", "item")).toEqual({ action: "scflow/set_flow_item", param: "item" });
  expect(routeEdit(manifests, "actor_type", "tags")).toEqual({ action: "scflow/update_actor_type", param: "tags" });
});

test("a qualified schema name, as published by graph selections, routes like the short one", () => {
  expect(routeEdit(manifests, "scflow.actor_type", "name")).toEqual(routeEdit(manifests, "actor_type", "name"));
  expect(routeEdit(manifests, "scflow.actor_type", "graph.color")).toEqual({ action: "graph/update_graph_node_style", param: "color" });
  expect(routeEdit(manifests, "graph.actor_type", "name")).toBeNull();
  expect(routeDelete(manifests, "scflow.flow")).toBe("scflow/delete_flow");
});

test("an edit of a facet goes to the action of the facet", () => {
  expect(routeEdit(manifests, "actor_type", "graph.color")).toEqual({ action: "graph/update_graph_node_style", param: "color" });
});

test("create and delete follow crud, and none means the operation does not exist", () => {
  expect(routeCreate(manifests, "actor_type")).toBe("scflow/create_actor_type");
  expect(routeCreate(manifests, "flow")).toBe("scflow/create_flow");
  expect(routeDelete(manifests, "flow")).toBe("scflow/delete_flow");
  expect(routeCreate(manifests, "log")).toBeNull();
  expect(routeDelete(manifests, "log")).toBeNull();
  expect(routeEdit(manifests, "log", "text")).toBeNull();
});

async function setup() {
  const doc = await createTestDocument();
  const writer = createTableWriter(doc.runtime);
  const read = async (schema: string) => (await doc.mcl.runCommand(doc.locator, { kind: "query", schema } as never)).after as any[];
  const run = (id: string, params: Record<string, unknown>) => doc.runtime.runModelAction(doc.docId, id, params) as Promise<any>;
  return { ...doc, writer, read, run };
}

test("the real modules route the qualified schemas published by graph selections", async () => {
  const { runtime } = await setup();
  const m = runtime.routingManifests();
  expect(routeEdit(m, "scflow.actor", "name")).toEqual({ action: "scflow/update_actor", param: "name" });
  expect(routeEdit(m, "graph.graph_edge", "routing")).toEqual({ action: "graph/update_graph_edge", param: "routing" });
});

test("a table creates, edits and deletes through the actions", async () => {
  const { writer, docId, read, run } = await setup();
  await run("scflow/create_scope_type", { name: "Region" });
  const [region] = await read("scflow.scope_type");
  await writer.createRow(docId, "scope", { name: { en: "North" }, type: region.id });
  const [scope] = await read("scflow.scope");
  await writer.setProperty(docId, "scope", scope.id, "name", { en: "South" });
  await writer.setProperty(docId, "scope", scope.id, "graph.color", "#123456");
  const [edited] = await read("scflow.scope");
  expect(edited.name).toEqual({ en: "South" });
  expect(edited.graph.color).toBe("#123456");
  await writer.deleteRows(docId, "scope", [scope.id]);
  // The global scope stays: it is never deleted.
  expect(await read("scflow.scope")).toHaveLength(1);
});

test("a refusal of the action reaches the table", async () => {
  const { writer, docId, run } = await setup();
  await run("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const a = await run("scflow/create_actor", { name: "A", type: "Plant" });
  const b = await run("scflow/create_actor", { name: "B", type: "Plant", inside: a.id });
  const c = await run("scflow/create_actor", { name: "C", type: "Plant", inside: b.id });
  // An actor cannot be put inside its own interior: the scopes would lead back to themselves.
  await expect(writer.setProperty(docId, "actor", a.id, "scope", c.scope)).rejects.toThrow(/container_acyclic|inside itself|scope/i);
});

test("a table edit runs the action of the module, not the graph follow-up of the host", async () => {
  const { writer, docId, runtime, run, read } = await setup();
  let hosted = 0;
  await run("scflow/create_scope_type", { name: "Region" });
  const [region] = await read("scflow.scope_type");
  runtime.registerHostActions([{ id: "scflow/create_scope", title: "Wrapped", execute: () => { hosted += 1; } }]);
  await writer.createRow(docId, "scope", { name: { en: "North" }, type: region.id });
  expect(hosted).toBe(0);
});

test("the actions of the modules are listed once, generated ones included", async () => {
  const { runtime } = await setup();
  const ids = (await runtime.actionsOfModules()).map((action) => action.id);
  expect(ids).toEqual(expect.arrayContaining(["scflow/create_actor", "graph/style_actor_type", "graph/update_graph_edge", "graph/update_graph_node_style"]));
  expect(new Set(ids).size).toBe(ids.length);
});
