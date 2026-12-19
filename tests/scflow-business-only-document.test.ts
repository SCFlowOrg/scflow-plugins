import { expect, spyOn, test } from "bun:test";
import type { DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { findGraph, projectActorTypePalette, projectEntityPaletteSections, projectTagStylePalette } from "scflow-graph-core";
import { registerGraphViews } from "../plugins/scflow/src/graphViews";
import { createModulesRuntime } from "./helpers/runtime";

async function businessDocument() {
  const core = createModulesRuntime();
  await core.createDocument("doc", ["scflow:core"], { type: "scflow-model", title: "Business only" });
  await core.runModelAction("doc", "scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  await core.runModelAction("doc", "scflow/create_actor", { name: "Factory", type: "Plant" });
  return { core, locator: core.locatorOf("doc") };
}

test("business-only documents expose their types and entities before graph attachment", async () => {
  const { core, locator } = await businessDocument();
  expect(await findGraph(core.mcl, locator, "graph:1")).toBeNull();
  expect((await projectActorTypePalette(core.mcl, locator, "en")).map((type) => type.label)).toEqual(["Plant"]);
  const sections = await projectEntityPaletteSections(core.mcl, locator, "en");
  expect(sections.map((section) => section.title)).toEqual(["Plant"]);
  expect(sections[0]?.items.map((item) => item.label)).toEqual(["Factory"]);
  expect(await projectTagStylePalette(core.mcl, locator, "tag_node_style", "en")).toEqual([]);
  expect(await projectTagStylePalette(core.mcl, locator, "tag_edge_style", "en")).toEqual([]);
  await core.disposeDocument("doc");
});

test("opening a graph attaches its module before creating an empty independent view", async () => {
  const { core, locator } = await businessDocument();
  const begin = spyOn(core.history, "begin");
  const ctx = { i18n: { t: () => "Graph" }, on: () => () => {} } as unknown as PluginContext;
  const docs = { model: {
    get: () => ({ documents: [{ id: "doc", views: [{ key: "graph:1", typeId: "graph" }] }] }),
    subscribe: () => () => {},
  } } as unknown as DocumentsApi;
  const dispose = registerGraphViews(ctx, core as unknown as CorePluginApi, docs);
  try {
    for (let attempt = 0; attempt < 100 && !(await findGraph(core.mcl, locator, "graph:1")); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(await findGraph(core.mcl, locator, "graph:1")).toBeString();
    expect(await core.ensureModule("doc", "scflow:graph")).toEqual([]);
    expect((await core.mcl.runCommand(locator, { kind: "query", schema: "graph.graph_node" })).after).toEqual([]);
    expect((await projectEntityPaletteSections(core.mcl, locator, "en"))[0]?.items[0]?.label).toBe("Factory");
    expect(begin).not.toHaveBeenCalled();
  } finally {
    dispose();
    begin.mockRestore();
    await core.disposeDocument("doc");
  }
});

test("optional graph reads propagate transaction failures rather than treating them as missing styles", async () => {
  const { core, locator } = await businessDocument();
  const failure = Object.assign(new Error("Transaction prepared"), { code: "transaction_prepared" });
  const query = spyOn(core.mcl, "runCommand").mockRejectedValue(failure);
  try {
    await expect(projectTagStylePalette(core.mcl, locator, "tag_node_style", "en")).rejects.toBe(failure);
    await expect(findGraph(core.mcl, locator, "graph:1")).rejects.toBe(failure);
  } finally {
    query.mockRestore();
    await core.disposeDocument("doc");
  }
});