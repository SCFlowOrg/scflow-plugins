import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, projectNodes } from "scflow-graph-core";
import type { DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import { registerGraph } from "../plugins/scflow/src/graph";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createScflowTestRuntime, createTestDocument } from "./helpers/runtime";

async function workshop() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await ensureGraph(mcl, locator, "Graph", "left-to-right");
  const inside: string[] = [];
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never, "Graph", () => "left-to-right", () => undefined, (_, actorId) => void inside.push(actorId)));
  const user = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const assistant = (id: string, params: Record<string, unknown>) => runtime.runStep(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];
  await user("scflow/create_actor_type", { name: "Station", domains: ["physical"] });
  await user("scflow/create_item_type", { name: "Good", domain: "physical" });
  for (const name of ["Raw", "Part"]) await user("scflow/create_item", { name, type: "Good" });
  await user("scflow/create_transformation_type", { name: "Make" });
  const process = { holder: "Lathe", transformation_type: "Make", name: "Machining", consumed_items: ["Raw"], produced_items: ["Part"] };
  const labels = async () => (await projectNodes(mcl, locator, graph, "en")).filter((node) => node.kind !== "junction").map((node) => node.label).sort();
  const lathe = async () => String((await query("scflow.actor"))[0]!.id);
  return { runtime, docId, user, assistant, process, labels, lathe, inside };
}

test("an assistant leaves the actor it gives a transformation closed, and says its inside is to be shown", async () => {
  const { assistant, process, labels, lathe, inside } = await workshop();
  await assistant("scflow/create_actor", { type: "Station", name: "Lathe" });
  expect(inside).toEqual([]);
  await assistant("scflow/define_process", process);
  expect(await labels()).toEqual(["Lathe"]);
  expect(inside).toEqual([await lathe()]);
});

test("the same change made by the user opens the actor", async () => {
  const { user, process, labels, inside } = await workshop();
  await user("scflow/create_actor", { type: "Station", name: "Lathe" });
  await user("scflow/define_process", process);
  expect(await labels()).toContain("Raw");
  expect(inside).toEqual([]);
});

test("an assistant leaves open an actor the user opened", async () => {
  const { user, assistant, process, labels } = await workshop();
  await user("scflow/create_actor", { type: "Station", name: "Lathe" });
  await user("scflow/define_process", process);
  await assistant("scflow/hold_item", { holder: "Lathe", item: "Raw", name: "Buffer" });
  expect(await labels()).toContain("Raw (Buffer)");
});

test("a batch of the assistant tells once, when it is prepared", async () => {
  const { runtime, docId, assistant, process, labels, lathe, inside } = await workshop();
  await runtime.history.begin(docId, "batch");
  await assistant("scflow/create_actor", { type: "Station", name: "Lathe" });
  await assistant("scflow/define_process", process);
  expect(inside).toEqual([]);
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  expect(await labels()).toEqual(["Lathe"]);
  expect(inside).toEqual([await lathe()]);
});

/** The handlers of the graph, with a network graph `graph:1` and, when given, another view in use. */
async function following(activeKey: string) {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("follow");
  const run = (id: string, params: Record<string, unknown>) => core.runModelAction("follow", id, params);
  await run("scflow/create_actor_type", { name: "Station", domains: ["physical"] });
  await run("scflow/create_actor", { type: "Station", name: "Lathe" });
  await ensureGraph(core.mcl, locator, "Graph", "left-to-right", "graph:1");
  const actorId = String(((await core.mcl.runCommand(locator, { kind: "query", schema: "scflow.actor" } as never)).after as { id: string }[])[0]!.id);
  const views = [{ key: "graph:1", typeId: "graph" }, { key: "graph:2", typeId: "graph", params: { contextActor: actorId } }];
  const docs = { model: { get: () => ({ activeDocId: "follow", activeViewKey: { follow: activeKey }, documents: [{ id: "follow", views }] }), subscribe: () => () => {} }, registerExtension: () => () => {} } as unknown as DocumentsApi;
  const tabs = views.map((view) => ({ id: `tab-${view.key}`, groupId: "group", params: { viewKey: view.key } }));
  const handlers = new Map<string, (event: any) => any>();
  const listeners: { name: string; listener: (event: any) => void }[] = [];
  const emitted: { name: string; payload: any }[] = [];
  const ctx = {
    useApi: () => docs,
    views: { capture: () => ({ tabs }) },
    ui: { define: () => {} },
    selection: { currentAll: { get: () => [], subscribe: () => () => {} }, subscribe: () => () => {}, getAll: () => [], prune: () => {}, set: () => {} },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    on: (name: string, listener: (event: any) => void) => listeners.push({ name, listener }),
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    emit: (name: string, payload: any) => emitted.push({ name, payload }),
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const follow = () => handlers.get("scflow/graph.follow")!({ payload: { docId: "follow", actorId } });
  const created = () => listeners.filter((entry) => entry.name === "documents/view.created")
    .forEach(({ listener }) => listener({ payload: { docId: "follow", key: "graph:3", typeId: "graph" } }));
  // Only what opens a tab: the graph of graph:2 is named and given its icon in the background, at any time.
  const views_ = () => emitted.filter((event) => ["documents/view.create", "documents/view.open"].includes(event.name));
  return { follow, created, emitted: views_, actorId };
}

test("the graph of the actor opens, then the network graph is taken again", async () => {
  const { follow, created, emitted, actorId } = await following("graph:1");
  await follow();
  expect(emitted()).toEqual([{ name: "documents/view.create", payload: { docId: "follow", typeId: "graph", params: { contextActor: actorId } } }]);
  created();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(emitted().at(-1)).toEqual({ name: "documents/view.open", payload: { docId: "follow", key: "graph:1" } });
});

test("nothing opens when the user works on the graph of an actor", async () => {
  const { follow, emitted } = await following("graph:2");
  await follow();
  expect(emitted()).toEqual([]);
});
