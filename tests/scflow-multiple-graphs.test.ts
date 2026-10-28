import { expect, test } from "bun:test";
import type { DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import { createCoreRuntime } from "@scfloworg/core-plugin-core";
import { ACTIONS, SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, findGraph, placeActors, projectNodes, graphDirection, toggleGraphDirection } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { activeGraphViewKey } from "../plugins/scflow/src/graphViews";

async function fixture(area: string) {
  const core = createCoreRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const run = async (command: unknown) => (await core.mcl.runCommand(locator, command as never)).after as Record<string, unknown>[];
  const [type] = await run({ kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  if (!type) throw new Error("Missing actor type");
  const [actor] = await run({ kind: "create", schema: "actor", input: { display_name: { en: "Existing" }, type: type.id } });
  if (!actor) throw new Error("Missing actor");
  return { core, locator, actor, type, run };
}

test("a second graph view is empty, independent and resolves after document reload", async () => {
  const { core, locator, actor } = await fixture("multi-graph-persistence");
  const first = await ensureGraph(core.mcl, locator, "Graph", "left-to-right", "scflow:graph:1");
  await placeActors(core.mcl, locator, first, [String(actor.id)], { x: 80, y: 100 });
  const second = await ensureGraph(core.mcl, locator, "Graph", "left-to-right", "scflow:graph:2");
  expect(second).not.toBe(first);
  expect(await projectNodes(core.mcl, locator, second, "en")).toHaveLength(0);
  await toggleGraphDirection(core.mcl, locator, second);
  expect(await graphDirection(core.mcl, locator, first)).toBe("left-to-right");
  expect(await graphDirection(core.mcl, locator, second)).toBe("right-to-left");
  await core.loadDocument("doc", await core.saveDocument("doc"));
  expect(await findGraph(core.mcl, locator, "scflow:graph:2")).toBe(second);
  expect(await ensureGraph(core.mcl, locator, "Graph", "left-to-right", "scflow:graph:1")).toBe(first);
  expect(await projectNodes(core.mcl, locator, first, "en")).toHaveLength(1);
  await core.disposeDocument("doc");
});

test("the first view adopts a legacy graph without copying it to the second view", async () => {
  const { core, locator, actor } = await fixture("multi-graph-legacy");
  const legacy = await ensureGraph(core.mcl, locator);
  await placeActors(core.mcl, locator, legacy, [String(actor.id)], { x: 80, y: 100 });
  expect(await ensureGraph(core.mcl, locator, "Graph", "left-to-right", "scflow:graph:1")).toBe(legacy);
  const second = await ensureGraph(core.mcl, locator, "Graph", "left-to-right", "scflow:graph:2");
  expect(await projectNodes(core.mcl, locator, second, "en")).toHaveLength(0);
  await core.disposeDocument("doc");
});

test("graph bindings and drops use the target view; AI follows the active graph even without a selection", async () => {
  const { core, locator, actor, type, run } = await fixture("multi-graph-bindings");
  const firstKey = "scflow:graph:1";
  const secondKey = "scflow:graph:2";
  let activeKey = secondKey;
  const docs = { model: { get: () => ({ activeDocId: "doc", activeViewKey: { doc: activeKey }, documents: [{ id: "doc", views: [firstKey, secondKey].map((key) => ({ key, typeId: "scflow:graph" })) }] }), subscribe: () => () => {} } } as unknown as DocumentsApi;
  const handlers = new Map<string, (event: any) => any>();
  const events = new Map<string, (event: any) => any>();
  const pending: Promise<unknown>[] = [];
  let bindings: any;
  let selected: any;
  const ctx = {
    useApi: () => docs,
    ui: { define: (value: unknown) => { bindings = value; } },
    selection: { subscribe: () => () => {}, getAll: () => selected ?? [], prune: () => {}, set: (_scope: unknown, value: unknown) => { selected = value; } },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key },
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    on: (name: string, handler: (event: any) => any) => { events.set(name, handler); return () => {}; },
    emit: (name: string, payload: unknown) => { const handler = handlers.get(name); if (handler) pending.push(Promise.resolve(handler({ payload }))); },
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  await Promise.all(pending);
  const first = await findGraph(core.mcl, locator, firstKey);
  const second = await findGraph(core.mcl, locator, secondKey);
  if (!first || !second) throw new Error("Views did not create graph records");
  await placeActors(core.mcl, locator, first, [String(actor.id)], { x: 80, y: 100 });
  const target = { docId: "doc", context: { tabId: "second-tab", params: { docId: "doc", viewKey: secondKey } } };
  const drop = handlers.get("scflow/graph.drop");
  if (!drop) throw new Error("Missing drop handler");
  await drop({ payload: { ...target, items: [{ id: String(type.id), kind: "scflow/actor_type", source: { params: { docId: "doc" } } }], position: { x: 200, y: 300 } } });
  expect(bindings.graphNodes.graphNodes.get({ params: { docId: "doc", viewKey: firstKey } })).toHaveLength(1);
  expect(bindings.graphNodes.graphNodes.get(target.context)).toHaveLength(1);
  expect((await projectNodes(core.mcl, locator, second, "en"))[0]?.actorId).not.toBe(String(actor.id));
  const actions = withGraphFollowUp(ACTIONS, "Graph", () => "left-to-right", () => activeGraphViewKey(docs, "doc"));
  const create = actions.find((action) => action.id === "scflow/create_actor");
  if (!create) throw new Error("Missing actor action");
  await create.execute(core.mcl, locator, { name: "AI second", type: "Plant" });
  expect(await projectNodes(core.mcl, locator, first, "en")).toHaveLength(1);
  expect(await projectNodes(core.mcl, locator, second, "en")).toHaveLength(2);
  activeKey = firstKey;
  await create.execute(core.mcl, locator, { name: "AI first", type: "Plant" });
  expect(await projectNodes(core.mcl, locator, first, "en")).toHaveLength(2);
  expect(await projectNodes(core.mcl, locator, second, "en")).toHaveLength(2);
  expect(await run({ kind: "query", schema: "flow_graph" })).toHaveLength(2);
  await core.disposeDocument("doc");
});