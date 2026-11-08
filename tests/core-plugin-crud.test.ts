import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { qualifyingAccess } from "document-runtime-core";
import { ACTIONS, SCHEMAS } from "@scfloworg/scflow-core";
import type { PluginContext } from "@app/kernel/plugin-api";
import { registerProperties } from "../plugins/core-plugin/src/properties";
import { createCrudWriter, recordActions, synthesizeSchemaActions, type CrudWriter } from "../plugins/core-plugin/src/crud";

async function setup() {
  const doc = await createTestDocument(SCHEMAS as never);
  const ctx = { ui: { define() {} }, registerHandler() {} } as unknown as PluginContext;
  const writerRef: { current: CrudWriter | null } = { current: null };
  const properties = registerProperties(ctx, doc.runtime as never, { get: () => ({ activeDocId: null }), subscribe: () => () => {} }, writerRef);
  properties.trackSchemas("scflow", SCHEMAS as never);
  doc.runtime.registerModelActions(recordActions(properties.schemaDef, properties.createInput).map((action) => ({ ...action, execute: (mcl: never, locator: string, params: never) => action.execute(qualifyingAccess(mcl, doc.runtime.qualify), locator, params) })));
  const explicit = new Map(ACTIONS.map((a) => [a.id, a]));
  const writer = createCrudWriter({
    ...properties,
    ownerOf: () => "scflow",
    isSchema: (t) => properties.schemaDef(t) !== undefined,
    explicitAction: (id) => explicit.get(id) as never,
    runModelAction: (d, a, p) => doc.runtime.runModelAction(d, a, p),
  });
  writerRef.current = writer;
  const run = (id: string, params: Record<string, unknown>) => doc.runtime.runModelAction(doc.docId, id, params) as Promise<any>;
  const read = async (schema: string) => (await doc.mcl.runCommand(doc.locator, { kind: "query", schema: doc.runtime.qualify(schema) } as never)).after as any[];
  return { ...doc, properties, writer, run, read };
}

test("a property edit that would make an actor its own ancestor is refused", async () => {
  const { writer, run, read, docId } = await setup();
  await run("scflow/create_actor_type", { display_name: "Plant", domains: ["physical"] });
  const a = await run("scflow/create_actor", { display_name: "A", type: "Plant" });
  const b = await run("scflow/create_actor", { display_name: "B", type: "Plant", parent_actor: a.id });
  await expect(writer.setProperty(docId, "actor", a.id, "parent_actor", b.id)).rejects.toThrow(/parent_actor/);
  await expect(writer.setProperty(docId, "actor", a.id, "parent_actor", a.id)).rejects.toThrow(/parent_actor/);
  expect((await read("scflow.actor")).find((x) => x.id === a.id).parent_actor ?? null).toBeNull();
});

test("a field the domain action does not cover falls back to the generic record update", async () => {
  const { writer, run, read, docId } = await setup();
  const t = await run("scflow/create_actor_type", { display_name: "Plant", domains: ["physical"] });
  await writer.setProperty(docId, "actor_type", t.id, "domains", ["physical", "financial"]);
  expect((await read("scflow.actor_type"))[0].domains).toEqual(["physical", "financial"]);
});

test("deleting a table row uses the domain delete action, which refuses an actor with flows", async () => {
  const { writer, run, read, docId } = await setup();
  await run("scflow/create_actor_type", { display_name: "Plant", domains: ["physical"] });
  const a = await run("scflow/create_actor", { display_name: "A", type: "Plant" });
  const b = await run("scflow/create_actor", { display_name: "B", type: "Plant" });
  await run("scflow/create_flow", { source: a.id, destination: b.id });
  await expect(writer.deleteRows(docId, "actor", [a.id])).rejects.toThrow();
  expect(await read("scflow.actor")).toHaveLength(2);
});

test("synthesized CRUD actions follow the schema: plugin prefix, required mandatory fields, no constant field on update", async () => {
  const { properties } = await setup();
  const deps = { ...properties, isSchema: (t: string) => properties.schemaDef(t) !== undefined, isAbstract: (n: string) => n === "annotable" };
  const flow = synthesizeSchemaActions("scflow", properties.schemaDef("flow")!, deps);
  expect(flow.map((a) => a.id)).toEqual(["scflow/create_flow", "scflow/update_flow", "scflow/delete_flow"]);
  const create = flow.find((a) => a.op === "create")!;
  expect([...(create.parameters.required ?? [])].sort()).toEqual(["destination", "source"]);
  expect(create.parameters.properties.source).toMatchObject({ type: "string" });
  expect(create.parameters.properties.bidirectional).toMatchObject({ type: "boolean" });
  const update = flow.find((a) => a.op === "update")!;
  expect(synthesizeSchemaActions("scflow", properties.schemaDef("annotable")!, deps)).toEqual([]);
});

test("a synthesized create runs through the generic record action as one step", async () => {
  const { properties, run, read } = await setup();
  const deps = { ...properties, isSchema: (t: string) => properties.schemaDef(t) !== undefined };
  const create = synthesizeSchemaActions("scflow", properties.schemaDef("scope")!, deps).find((a) => a.op === "create")!;
  const record = create.toRecord({ display_name: { en: "Europe" } });
  await run(record.action, record.params);
  expect((await read("scflow.scope")).map((s) => s.display_name.en)).toEqual(["Europe"]);
});
