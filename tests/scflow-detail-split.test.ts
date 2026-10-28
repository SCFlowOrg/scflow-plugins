import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { registerDetailGraphs } from "../plugins/scflow/src/graphViews";

function fixture() {
  const handlers = new Map<string, (event: any) => void>();
  const listeners = new Map<string, (event: any) => void>();
  const events: { name: string; payload: any }[] = [];
  const tabs = [{ id: "source-tab", groupId: "source-group", params: { viewKey: "graph:1" } }];
  const ctx = {
    views: { capture: () => ({ tabs }) },
    registerHandler: (name: string, handler: (event: any) => void) => handlers.set(name, handler),
    on: (name: string, listener: (event: any) => void) => listeners.set(name, listener),
    emit: (name: string, payload: any) => events.push({ name, payload }),
  } as unknown as PluginContext;
  const detail = registerDetailGraphs(ctx);
  const drain = async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    for (const event of events.slice()) handlers.get(event.name)?.({ payload: event.payload });
  };
  return { detail, events, tabs, listeners, drain };
}

test("new actor detail opens below its source after the document view is created", async () => {
  const { detail, events, tabs, listeners, drain } = fixture();
  detail.open("doc", "actor-1", "source-tab");
  expect(events[0]).toEqual({ name: "documents/view.create", payload: { docId: "doc", typeId: "graph", params: { contextActor: "actor-1" } } });
  expect(events.some((event) => event.name === "shell/tab.split")).toBe(false);
  tabs.push({ id: "detail-tab", groupId: "source-group", params: { viewKey: "graph:2" } });
  listeners.get("documents/view.created")?.({ payload: { docId: "doc", key: "graph:2", typeId: "graph" } });
  await drain();
  expect(events.find((event) => event.name === "shell/tab.split")?.payload).toEqual({ tabId: "detail-tab", groupId: "source-group", direction: "bottom" });
  detail.dispose();
});

test("existing actor detail is reused and split below the source without creating a view", async () => {
  const { detail, events, tabs, drain } = fixture();
  tabs.push({ id: "detail-tab", groupId: "other-group", params: { viewKey: "graph:2" } });
  detail.open("doc", "actor-1", "source-tab", "graph:2");
  await drain();
  expect(events.some((event) => event.name === "documents/view.create")).toBe(false);
  expect(events[0]).toEqual({ name: "documents/view.open", payload: { docId: "doc", key: "graph:2" } });
  expect(events.find((event) => event.name === "shell/tab.split")?.payload).toEqual({ tabId: "detail-tab", groupId: "source-group", direction: "bottom" });
  detail.dispose();
});