import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { DETAIL_ICONS, registerDetailGraphs, registerDetailIcons } from "../plugins/scflow/src/graphViews";

function fixture() {
  const listeners = new Map<string, (event: any) => void>();
  const events: { name: string; payload: any }[] = [];
  const tabs = [{ id: "source-tab", groupId: "source-group", params: { viewKey: "graph:1" } }];
  const ctx = {
    views: { capture: () => ({ tabs }) },
    on: (name: string, listener: (event: any) => void) => listeners.set(name, listener),
    // As the shell does, opening a view puts its tab in the group of the source at once.
    emit: (name: string, payload: any) => {
      events.push({ name, payload });
      if (name === "documents/view.open" && !tabs.some((tab) => tab.params.viewKey === payload.key)) tabs.push({ id: payload.key, groupId: "source-group", params: { viewKey: payload.key } });
    },
  } as unknown as PluginContext;
  const detail = registerDetailGraphs(ctx);
  return { detail, events, tabs, listeners };
}

test("new actor detail opens below its source as soon as the document view is created", () => {
  const { detail, events, tabs, listeners } = fixture();
  detail.open("doc", "actor-1", "source-tab");
  expect(events[0]).toEqual({ name: "documents/view.create", payload: { docId: "doc", typeId: "graph", params: { contextActor: "actor-1" } } });
  expect(events.some((event) => event.name === "shell/tab.split")).toBe(false);
  tabs.push({ id: "detail-tab", groupId: "source-group", params: { viewKey: "graph:2" } });
  listeners.get("documents/view.created")?.({ payload: { docId: "doc", key: "graph:2", typeId: "graph" } });
  expect(events.find((event) => event.name === "shell/tab.split")?.payload).toEqual({ tabId: "detail-tab", groupId: "source-group", direction: "bottom" });
  detail.dispose();
});

test("a detail already in a tab stays where it is", () => {
  const { detail, events, tabs } = fixture();
  tabs.push({ id: "detail-tab", groupId: "other-group", params: { viewKey: "graph:2" } });
  detail.open("doc", "actor-1", "source-tab", "graph:2");
  expect(events).toEqual([{ name: "documents/view.open", payload: { docId: "doc", key: "graph:2" } }]);
  detail.dispose();
});

test("a closed actor detail is opened again below the source without creating a view", () => {
  const { detail, events } = fixture();
  detail.open("doc", "actor-1", "source-tab", "graph:2");
  expect(events.some((event) => event.name === "documents/view.create")).toBe(false);
  expect(events.find((event) => event.name === "shell/tab.split")?.payload).toEqual({ tabId: "graph:2", groupId: "source-group", direction: "bottom" });
  detail.dispose();
});

/** Opens the closed view `key`, whose tab the shell puts in the group of the source. */
function openInZone(f: ReturnType<typeof fixture>, key: string) {
  f.detail.open("doc", key, "source-tab", key);
}

/** Lets the zone be remembered, once the shell has placed the tab. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test("the next detail takes the place of the one in the zone, unless the user moved it away", async () => {
  const f = fixture();
  openInZone(f, "graph:2");
  // The split gave the first detail its own group.
  f.tabs[1]!.groupId = "zone";
  await settle();
  f.events.length = 0;
  openInZone(f, "graph:3");
  expect(f.events.filter((event) => event.name.startsWith("shell/"))).toEqual([
    { name: "shell/tab.move", payload: { tabId: "graph:3", groupId: "zone" } },
    { name: "shell/tab.close", payload: { id: "graph:2" } },
  ]);
  f.tabs.splice(1, 2, { id: "graph:3", groupId: "zone", params: { viewKey: "graph:3" } });
  await settle();
  f.tabs[1]!.groupId = "elsewhere";
  f.events.length = 0;
  openInZone(f, "graph:4");
  expect(f.events.filter((event) => event.name.startsWith("shell/")).map((event) => event.name)).toEqual(["shell/tab.split"]);
  f.detail.dispose();
});

test("a detail graph sends the icon of its kind once, and again for a new view or a reopened document", async () => {
  const { events, listeners } = fixture();
  const ctx = {
    on: (name: string, listener: (event: any) => void) => listeners.set(name, listener),
    emit: (name: string, payload: any) => events.push({ name, payload }),
  } as unknown as PluginContext;
  const mark = registerDetailIcons(ctx);
  const sent = async (kind: "actor" | "item" | "route") => {
    events.length = 0;
    mark("doc", "graph:2", kind);
    await settle();
    return events.slice();
  };
  const event = (kind: "actor" | "item" | "route") => ({ name: "documents/view.setIcon", payload: { docId: "doc", key: "graph:2", icon: DETAIL_ICONS[kind] } });
  expect(await sent("actor")).toEqual([event("actor")]);
  expect(await sent("actor")).toEqual([]);
  expect(await sent("route")).toEqual([event("route")]);
  listeners.get("documents/view.created")?.({ payload: { docId: "doc", key: "graph:2" } });
  expect(await sent("route")).toEqual([event("route")]);
  listeners.get("documents/closed")?.({ payload: { docId: "doc" } });
  expect(await sent("route")).toEqual([event("route")]);
});
