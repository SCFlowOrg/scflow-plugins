import { expect, test } from "bun:test";
import { documentStateProvider } from "../plugins/core-plugin/src/traceState";
import { createModulesRuntime } from "./helpers/runtime";

const TYPE = "scflow-model";

/** A provider over a runtime whose `documents` plugin only closes and loads. */
function setup() {
  const runtime = createModulesRuntime();
  const documents: { id: string; typeId: string; title: string }[] = [];
  // The kernel runs one handler at a time, in the order of the events.
  let queue: Promise<unknown> = Promise.resolve();
  const ctx = {
    emit(event: string, payload: { id?: string; docId?: string; title?: string; typeId?: string; data?: unknown }) {
      if (event === "documents/document.close") {
        documents.splice(documents.findIndex((d) => d.id === payload.docId), 1);
        queue = queue.then(() => runtime.disposeDocument(payload.docId!));
      } else {
        documents.push({ id: payload.id!, typeId: payload.typeId!, title: payload.title! });
        queue = queue.then(() => runtime.loadDocument(payload.id!, payload.data, { type: TYPE, title: "" }));
      }
    },
  };
  const provider = documentStateProvider(ctx as never, runtime, () => ({ documents, activeDocId: documents[0]?.id ?? null }));
  const create = async (id: string) => {
    await runtime.createDocument(id, ["scflow:graph"], { type: TYPE, title: id });
    documents.push({ id, typeId: TYPE, title: id });
  };
  const run = (action: string, params: Record<string, unknown>) => runtime.runModelAction("a", action, params) as Promise<Record<string, string>>;
  const restore = async (state: unknown) => {
    await provider.restore!(state as never);
    await queue;
  };
  return { runtime, documents, provider, create, run, restore };
}

async function model(run: ReturnType<typeof setup>["run"]) {
  await run("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  await run("scflow/create_actor", { name: "A", type: "Plant" });
  await run("scflow/create_actor", { name: "B", type: "Plant" });
  await run("scflow/create_flow", { source: "A", destination: "B" });
}

test("the same content gives the same state, with no version and no date", async () => {
  const { provider, create, run } = setup();
  await create("a");
  await model(run);
  const first = await provider.capture();
  expect(JSON.stringify(await provider.capture())).toBe(JSON.stringify(first));
  expect(JSON.stringify(first)).not.toMatch(/created_at|data_minor_version/);
});

test("restore puts back the documents, ids included, after a change and after a close", async () => {
  const { runtime, documents, provider, create, run, restore } = setup();
  await create("a");
  await model(run);
  await run("graph/ensure_graph", { view_key: "v1", name: "g", complete: true });
  const start = await provider.capture();

  await run("scflow/create_actor", { name: "C", type: "Plant" });
  await restore(start);
  expect(await provider.capture()).toEqual(start);
  expect(runtime.openingReport("a").violations).toEqual([]);
  expect(runtime.isReadOnly("a")).toBe(false);

  await runtime.disposeDocument("a");
  documents.length = 0;
  await restore(start);
  expect(await provider.capture()).toEqual(start);
});

test("a graph record is kept by what it draws, not by its id", async () => {
  const { provider, create, run, restore } = setup();
  await create("a");
  await model(run);
  const { graph } = await run("graph/ensure_graph", { view_key: "v1", name: "g", complete: true });
  await run("graph/place_node", { graph, actor: "A", x: 10, y: 20 });
  const start = (await provider.capture()) as { documents: { a: { instances: Record<string, Record<string, object>> } } };
  const nodes = Object.entries(start.documents.a.instances["graph.graph_node"]!);
  expect(nodes).toHaveLength(1);
  expect(nodes[0]![1]).not.toHaveProperty("id");
  await restore(start);
  expect(await provider.capture()).toEqual(start as never);
});
