import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, projectNodes } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";
import { writeRecords } from "./helpers/records";

test("table-origin drop and subsequent node/edge clicks activate the target graph tab", async () => {
  const core = createScflowTestRuntime({ area: "selection-drop-regression" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const query = async (command: unknown) => (await writeRecords(core.mcl, locator, command)).after as Record<string, unknown>[];
  const [type] = await query({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
  if (!type) throw new Error("Missing type");
  const [actor] = await query({ kind: "create", schema: "scflow.actor", input: { name: "Existing", type: type.id } });
  if (!actor) throw new Error("Missing actor");
  const graph = await ensureGraph(core.mcl, locator);
  await placeActors(core.mcl, locator, graph, [String(actor.id)], { x: 20, y: 40 });
  const dump = await core.saveDocument("doc");
  await core.loadDocument("doc", dump);
  const handlers = new Map<string, (event: any) => any>();
  const emitted: Array<{ name: string; payload: any }> = [];
  let selected: any = null;
  let bindings: any;
  const ctx = {
    useApi: () => ({ model: { get: () => ({ activeDocId: "doc" }), subscribe: () => () => {} }, registerExtension: () => () => {} }),
    ui: { define: (value: unknown) => { bindings = value; } },
    selection: { currentAll: { get: () => [], subscribe: () => () => {} }, subscribe: () => () => {}, get: () => selected, getAll: () => Array.isArray(selected) ? selected : selected ? [selected] : [], prune: () => {}, set: (_scope: unknown, value: unknown) => { selected = value; } },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    on: () => {},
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
  expect(emitted.filter((entry) => entry.name === "shell/tab.activate").at(-1)).toEqual({ name: "shell/tab.activate", payload: { id: "graph-tab" } });
  const nodes = await projectNodes(core.mcl, locator, graph, "en");
  expect(nodes).toHaveLength(2);
  const created = nodes.find((node) => node.actorId !== String(actor.id));
  if (!created) throw new Error("Missing created actor node");
  const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
  expect(first(selected)).toMatchObject({ kind: "core-plugin:actor", ids: [created.actorId] });
  expect(bindings.values.graphSelectedIds.get(target.context)).toEqual([created.id]);
  for (const node of nodes) {
    await invoke("scflow/graph.select", { ...target, nodeId: node.id });
    expect(first(selected)).toMatchObject({ kind: "core-plugin:actor", ids: [node.actorId], context: { docId: "doc", schema: "scflow.actor" } });
    expect(emitted.filter((entry) => entry.name === "shell/tab.activate").at(-1)).toEqual({ name: "shell/tab.activate", payload: { id: "graph-tab" } });
    expect(bindings.values.graphSelectedIds.get(target.context)).toEqual([node.id]);
  }
  await invoke("scflow/graph.edge.select", { ...target, edgeIds: [] });
  expect(emitted.filter((entry) => entry.name === "shell/tab.activate").at(-1)).toEqual({ name: "shell/tab.activate", payload: { id: "graph-tab" } });
  await core.history.begin("doc", "delete actor");
  await query({ kind: "delete", schema: "scflow.actor", filters: { id: actor.id } });
  const deletion = await core.history.prepare("doc");
  await core.history.commit("doc");
  expect((await projectNodes(core.mcl, locator, graph, "en")).map((n) => n.actorId)).not.toContain(String(actor.id));
  if (!deletion.delta) throw new Error("Missing deletion delta");
  await core.history.begin("doc", "undo deletion");
  await core.history.revert("doc", deletion.delta);
  await core.history.commit("doc");
  expect((await projectNodes(core.mcl, locator, graph, "en")).find((n) => n.actorId === actor.id)).toMatchObject({ x: 20, y: 40 });
  await core.disposeDocument("doc");
});

test("palette selects and creates all three types in its own scope without a graph", async () => {
  const core = createScflowTestRuntime({ area: "palette-selection-regression" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  await core.createDocument("other");
  const handlers = new Map<string, (event: any) => any>();
  const selections = new Map<string, any>();
  let activeDocId = "doc";
  let onDocumentsChange = () => {};
  let bindings: any;
  const scope = "panel:scflow.type_palette";
  const ctx = {
    useApi: () => ({ model: { get: () => ({ activeDocId }), subscribe: (listener: () => void) => { onDocumentsChange = listener; return () => {}; } }, registerExtension: () => () => {} }),
    ui: { define: (value: unknown) => { bindings = value; } },
    selection: {
      currentAll: { get: () => [], subscribe: () => () => {} },
      subscribe: () => () => {},
      get: (key: string) => selections.get(key) ?? null,
      getAll: (key: string) => selections.get(key) ? [selections.get(key)] : [],
      set: (key: string, value: unknown) => { selections.set(key, value); },
      prune: (kind: string, ids: string[]) => {
        for (const [key, value] of selections) {
          if (value?.kind === kind && value.ids.some((id: string) => ids.includes(id))) selections.set(key, null);
        }
      },
    },
    graphs: { provide: () => () => {} },
    i18n: { locale: "fr", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    on: () => {},
    emit: (name: string) => { if (name === "shell/tab.activate") throw new Error("Palette must not activate a tab"); },
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const context = { selectionScope: scope, params: { docId: "doc" } };
  const invoke = async (name: string, payload: unknown) => {
    const handler = handlers.get(name);
    if (!handler) throw new Error(`Missing ${name}`);
    await handler({ payload });
  };
  for (const [sectionId, schema, binding, name] of [
    ["actor_types", "actor_type", "paletteNodes", "Acteur"],
    ["item_types", "item_type", "itemTypePaletteNodes", "Item"],
    ["transformation_types", "transformation_type", "transformationTypePaletteNodes", "Transformation"],
  ] as const) {
    await invoke("scflow/palette.add", { sectionId, context });
    const selected = selections.get(scope);
    expect(selected).toMatchObject({ kind: `core-plugin:${schema}`, context: { docId: "doc", schema } });
    const id = selected.ids[0];
    const result = await core.mcl.runCommand(locator, { kind: "query", schema: core.qualify(schema), filters: { id } } as never);
    expect((result.after as any[])[0].name).toEqual({ fr: name });
    expect(bindings.values.paletteSelectedIds.get(context)).toEqual([id]);
    selections.set(scope, null);
    await invoke("scflow/palette.select", { sectionId, id, context });
    expect(selections.get(scope)?.ids).toEqual([id]);
    await writeRecords(core.mcl, locator, { kind: "update", schema: core.qualify(schema), filters: { id }, input: { name: { fr: "Modifié" } } } as never);
    await invoke("scflow/palette.add", { sectionId, context });
    expect(bindings.values[binding].get(context).find((node: any) => node.id === id)?.label).toBe("Modifié");
    await invoke("scflow/palette.select", { sectionId, id, context });
    await writeRecords(core.mcl, locator, { kind: "delete", schema: core.qualify(schema), filters: { id } } as never);
    await invoke("scflow/palette.add", { sectionId, context });
    expect(bindings.values.paletteSelectedIds.get(context)).not.toContain(id);
  }
  expect([...selections.keys()]).toEqual([scope]);
  activeDocId = "other";
  onDocumentsChange();
  expect(selections.get(scope)).toBeNull();
  expect(bindings.values.paletteSelectedIds.get({ selectionScope: scope })).toEqual([]);
  activeDocId = "doc";
  await invoke("scflow/palette.add", { sectionId: "item_types", context });
  await core.disposeDocument("doc");
  onDocumentsChange();
  expect(selections.get(scope)).toBeNull();
  await core.disposeDocument("other");
});