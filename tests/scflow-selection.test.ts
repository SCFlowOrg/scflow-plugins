import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createCoreRuntime } from "@scfloworg/core-plugin-core";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, projectNodes } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";

test("table-origin drop and subsequent node/edge clicks activate the target graph tab", async () => {
  const core = createCoreRuntime({ area: "selection-drop-regression" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const query = async (command: unknown) => (await core.mcl.runCommand(locator, command as never)).after as Record<string, unknown>[];
  const [type] = await query({ kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  if (!type) throw new Error("Missing type");
  const [actor] = await query({ kind: "create", schema: "actor", input: { display_name: { en: "Existing" }, type: type.id } });
  if (!actor) throw new Error("Missing actor");
  const graph = await ensureGraph(core.mcl, locator);
  await placeActors(core.mcl, locator, graph, [String(actor.id)], { x: 10, y: 20 });
  const dump = await core.saveDocument("doc");
  await core.loadDocument("doc", dump);
  const handlers = new Map<string, (event: any) => any>();
  const emitted: Array<{ name: string; payload: any }> = [];
  let selected: any = null;
  let bindings: any;
  const ctx = {
    useApi: () => ({ model: { get: () => ({ activeDocId: "doc" }), subscribe: () => () => {} } }),
    ui: { define: (value: unknown) => { bindings = value; } },
    selection: { subscribe: () => () => {}, get: () => selected, set: (_scope: unknown, value: unknown) => { selected = value; } },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key },
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    emit: (name: string, payload: unknown) => emitted.push({ name, payload }),
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const target = { docId: "doc", tabId: "source-table", context: { tabId: "graph-tab", params: { docId: "doc" } } };
  const invoke = async (name: string, payload: unknown) => {
    const handler = handlers.get(name);
    if (!handler) throw new Error(`Missing ${name}`);
    await handler({ payload });
  };
  await invoke("scflow/graph.drop", { ...target, items: [{ id: String(type.id), kind: "scflow/actor_type", source: { tabId: "source-table", params: { docId: "doc" } } }], operation: "drop", position: { x: 50, y: 60 } });
  expect(emitted.at(-1)).toEqual({ name: "shell/tab.activate", payload: { id: "graph-tab" } });
  const nodes = await projectNodes(core.mcl, locator, graph, "en");
  expect(nodes).toHaveLength(2);
  for (const node of nodes) {
    await invoke("scflow/graph.select", { ...target, nodeId: node.id });
    expect(selected).toMatchObject({ kind: "core-plugin:actor", ids: [node.actorId], context: { docId: "doc", schema: "actor" } });
    expect(emitted.at(-1)).toEqual({ name: "shell/tab.activate", payload: { id: "graph-tab" } });
    expect(bindings.values.graphSelectedIds.get(target.context)).toEqual([node.id]);
  }
  await invoke("scflow/graph.edge.select", { ...target, edgeIds: [] });
  expect(emitted.at(-1)).toEqual({ name: "shell/tab.activate", payload: { id: "graph-tab" } });
  await core.history.begin("doc", "delete actor");
  await query({ kind: "delete", schema: "actor", filters: { id: actor.id } });
  const deletion = await core.history.prepare("doc");
  await core.history.commit("doc");
  expect((await projectNodes(core.mcl, locator, graph, "en")).map((n) => n.actorId)).not.toContain(String(actor.id));
  if (!deletion.delta) throw new Error("Missing deletion delta");
  await core.history.begin("doc", "undo deletion");
  await core.history.revert("doc", deletion.delta);
  await core.history.commit("doc");
  expect((await projectNodes(core.mcl, locator, graph, "en")).find((n) => n.actorId === actor.id)).toMatchObject({ x: 10, y: 20 });
  await core.disposeDocument("doc");
});