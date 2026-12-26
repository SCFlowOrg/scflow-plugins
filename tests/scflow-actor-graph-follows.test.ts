import { expect, test } from "bun:test";
import type { DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, projectNodes } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";
import { writeRecords } from "./helpers/records";

const pause = () => new Promise((resolve) => setTimeout(resolve, 200));

test("a graph of an actor that draws something gets what the actor comes to hold", async () => {
  const core = createScflowTestRuntime({ area: "actor-graph-follows" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const create = async (schema: string, input: Record<string, unknown>) =>
    ((await writeRecords(core.mcl, locator, { kind: "create", schema, input })).after as Record<string, unknown>[])[0]!;
  const type = await create("scflow.actor_type", { name: { en: "Plant" }, domains: ["physical"] });
  const actor = await create("scflow.actor", { name: "Plant", type: type.id });
  const graph = await ensureGraph(core.mcl, locator, "Plant", "left-to-right", "graph:2", String(actor.id));
  const itemType = await create("scflow.item_type", { name: { en: "Good" }, domain: "physical" });
  const hold = async (name: string) => {
    const item = await create("scflow.item", { name, type: itemType.id });
    return (await core.runOutsideHistory("doc", "scflow/hold_item", { holder: actor.id, item: item.id })) as Record<string, unknown>;
  };

  const views = [{ key: "graph:2", typeId: "graph" }];
  const docs = { model: { get: () => ({ activeDocId: "doc", documents: [{ id: "doc", views }] }), subscribe: () => () => {} }, registerExtension: () => () => {} } as unknown as DocumentsApi;
  const ctx = {
    useApi: () => docs,
    ui: { define: () => {} },
    selection: { currentAll: { get: () => [], subscribe: () => () => {} }, subscribe: () => () => {}, getAll: () => [], prune: () => {}, set: () => {} },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    on: () => () => {},
    registerHandler: () => () => {},
    emit: () => {},
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const labels = async () => (await projectNodes(core.mcl, locator, graph, "en")).map((node) => node.label);

  await hold("Part");
  await pause();
  expect(await labels()).toContain("Part");
  const second = await hold("Product");
  await pause();
  expect(await labels()).toContain("Product");
  // What leaves the model leaves the graph, and is not put back.
  await core.runOutsideHistory("doc", "scflow/release_held_item", { id: second.id });
  await pause();
  expect(await labels()).not.toContain("Product");
  expect(await labels()).toContain("Part");
  await core.disposeDocument("doc");
});
