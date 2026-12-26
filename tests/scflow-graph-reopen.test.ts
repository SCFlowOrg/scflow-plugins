import { expect, test } from "bun:test";
import type { DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime } from "./helpers/runtime";
import { ACTIONS, SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, projectNodes } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";
import { writeRecords } from "./helpers/records";

const pause = () => new Promise((resolve) => setTimeout(resolve, 100));

test("reopening the graph of an actor ends its transaction, then completes the graph", async () => {
  const core = createScflowTestRuntime({ area: "graph-reopen" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const create = async (schema: string, input: Record<string, unknown>) =>
    ((await writeRecords(core.mcl, locator, { kind: "create", schema, input })).after as Record<string, unknown>[])[0]!;
  const type = await create("scflow.actor_type", { name: { en: "Plant" }, domains: ["physical"] });
  const actor = await create("scflow.actor", { name: "Plant", type: type.id });
  const graph = await ensureGraph(core.mcl, locator, "Plant", "left-to-right", "graph:2", String(actor.id));

  const views = [{ key: "graph:2", typeId: "graph" }];
  const docs = { model: { get: () => ({ activeDocId: "doc", documents: [{ id: "doc", views }] }), subscribe: () => () => {} }, registerExtension: () => () => {} } as unknown as DocumentsApi;
  const handlers = new Map<string, (event: any) => any>();
  const emitted: string[] = [];
  const ctx = {
    useApi: () => docs,
    ui: { define: () => {} },
    selection: { currentAll: { get: () => [], subscribe: () => () => {} }, subscribe: () => () => {}, getAll: () => [], prune: () => {}, set: () => {} },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    on: () => () => {},
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    emit: (name: string) => emitted.push(name),
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  await pause();

  // What the actor holds and its graph lacks, for the opening to add.
  const itemType = await create("scflow.item_type", { name: { en: "Good" }, domain: "physical" });
  const item = await create("scflow.item", { name: "Part", type: itemType.id });
  await create("scflow.item_at_actor", { actor: actor.id, item: item.id });

  // The shell runs a handler inside a transaction of the document, and ends it when the handler returns.
  await core.history.begin("doc", "Open");
  const opened = Promise.resolve(handlers.get("scflow/graph.open")!({ payload: { docId: "doc", actorId: String(actor.id) } }));
  expect(await Promise.race([opened.then(() => "returned"), pause().then(() => "blocked")])).toBe("returned");
  expect(emitted).toContain("documents/view.open");
  await core.history.prepare("doc");
  await core.history.commit("doc");
  await pause();

  expect((await projectNodes(core.mcl, locator, graph, "en")).map((node) => node.label)).toContain("Part");
  await core.disposeDocument("doc");
});
