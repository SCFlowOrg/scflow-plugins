import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { createScflowTestRuntime } from "./helpers/runtime";
import { ensureGraph, executeModelAction, paletteShows, placeActors } from "scflow-graph-core";
import { registerGraph } from "../plugins/scflow/src/graph";
import { writeRecords } from "./helpers/records";

type Row = Record<string, any>;

/** The SCFLOW graph plugin over a runtime, with three actors A, B, C placed in one graph. */
async function setup() {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  const query = async (command: unknown) => (await writeRecords(core.mcl, locator, command)).after as Row[];
  const act = (id: string, params: Row) => executeModelAction<Row>(core.mcl, locator, id, params);
  const handlers = new Map<string, (event: any) => any>();
  let selections: any[] = [];
  let bindings: any;
  const choices: Array<{ title: string; message?: string; choices: Array<{ id: string; label: string }> }> = [];
  /** Answers of the next dialogs, in order; else "model" when offered, else "ok". */
  const answers: string[] = [];
  const ctx = {
    useApi: () => ({ model: { get: () => ({ activeDocId: "doc" }), subscribe: () => () => {} }, registerExtension: () => () => {} }),
    ui: { define: (value: unknown) => { bindings = value; }, registerPropertyForm: () => () => {} },
    selection: {
      subscribe: () => () => {}, get: () => selections[0] ?? null, getAll: () => selections, prune: () => {},
      set: (_scope: unknown, value: any) => { selections = value ? Array.isArray(value) ? value : [value] : []; },
      currentAll: { get: () => selections, subscribe: () => () => {} },
    },
    graphs: { provide: () => () => {} },
    i18n: { locale: "en", t: (key: string) => key, key: (key: string) => key },
    place: () => () => {},
    registerHandler: (name: string, handler: (event: any) => any) => handlers.set(name, handler),
    on: () => {},
    emit: () => {},
  } as unknown as PluginContext;
  registerGraph(ctx, core as never);
  const context = { tabId: "graph-tab", params: { docId: "doc" } };
  const services = { dialogs: { choose: async (o: { title: string; message?: string; choices: Array<{ id: string; label: string }> }) => { choices.push(o); return answers.shift() ?? (o.choices.some((c) => c.id === "model") ? "model" : "ok"); } } };
  const invoke = async (name: string, payload: unknown) => {
    const handler = handlers.get(name);
    if (!handler) throw new Error(`Missing ${name}`);
    await handler({ payload: { docId: "doc", context, ...payload as object }, services });
  };
  const plant = await act("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const actors: Row[] = [];
  for (const name of ["A", "B", "C"]) actors.push(await act("scflow/create_actor", { name: name, type: plant.id }));
  const graph = await ensureGraph(core.mcl, locator);
  // A new network graph shows the physical domain only: this test reads them all.
  await executeModelAction(core.mcl, locator, "graph/set_domains", { graph, domains: [] });
  const nodes = await placeActors(core.mcl, locator, graph, actors.map((a) => String(a.id)), { x: 0, y: 0 }) as [string, string, string];
  const road = await act("scflow/create_route_type", { name: "Road", domains: ["physical"] });
  const part = await act("scflow/create_item_type", { name: "Part", domain: "physical" });
  /** A flow carrying a new part from one actor to another. */
  const flow = async (from: number, to: number, name: string) => {
    const item = await act("scflow/create_item", { name: name, type: part.id });
    for (const a of actors) await act("scflow/hold_item", { holder: a.id, item: item.id });
    const created = await act("scflow/create_flow", { source: actors[from]!.id, destination: actors[to]!.id, item: item.id });
    return String(created.id);
  };
  const refresh = () => invoke("scflow/graph.refresh", {});
  const drawn = () => bindings.graphEdges.graphEdges.get(context) as Row[];
  return {
    core, locator, query, act, invoke, context, graph, actors, nodes, road, part, flow, refresh, drawn, choices, answers,
    bindings: () => bindings,
    selected: () => selections,
    highlighted: () => bindings.values.graphSelectedIds.get(context) as string[],
  };
}

/** The sections of both palettes as the panels read them, on the graph of a view. */
async function palettes(s: Awaited<ReturnType<typeof setup>>, viewKey?: string) {
  const context = viewKey ? { tabId: viewKey, params: { docId: "doc", viewKey } } : s.context;
  // A first read makes the view known, as the list of views of the document does in the application.
  s.bindings().values.typePaletteSections.get(context);
  await s.invoke("scflow/graph.refresh", { context });
  const values = s.bindings().values;
  const types = values.typePaletteSections.get(context) as Row[];
  const entities = values.entityPaletteSections.get(context) as Row[];
  return {
    types: types.map((section) => section.id),
    typesOf: (id: string) => (types.find((section) => section.id === id)!.items as Row[]).map((item) => item.label),
    entities: entities.flatMap((section) => (section.items as Row[]).map((item) => item.label)).sort(),
  };
}

test("the palettes of a network graph list everything, what is drawn marked", async () => {
  const s = await setup();
  await s.act("scflow/create_item", { name: "Bolt", type: s.part.id });
  const shown = await palettes(s);
  expect(shown.types).toEqual(["scope_types", "actor_types", "item_types:physical", "item_types:information", "item_types:financial", "item_types:service", "transformation_types", "flow_types", "route_types", "tag_node_styles", "tag_edge_styles"]);
  expect(shown.entities).toEqual(["A ✓", "B ✓", "Bolt", "C ✓"]);
});

test("the palettes of the graph of an actor keep the actors to open, offer no scope or route type, and the items of its domains", async () => {
  const s = await setup();
  const paper = await s.act("scflow/create_item_type", { name: "Paper", domain: "information" });
  await s.act("scflow/create_item", { name: "Order", type: paper.id });
  await s.act("scflow/create_item", { name: "Bolt", type: s.part.id });
  await ensureGraph(s.core.mcl, s.locator, "Inside", "left-to-right", "graph:2", String(s.actors[0]!.id));
  const shown = await palettes(s, "graph:2");
  expect(shown.types).toEqual(["item_types:physical", "transformation_types", "flow_types", "tag_node_styles", "tag_edge_styles"]);
  expect(shown.typesOf("item_types:physical")).toEqual(["Part"]);
  expect(shown.entities).toEqual(["A", "B", "Bolt", "C"]);
});

test("an entry without a domain is listed where its schema is", () => {
  const actorGraph = { kind: "actor" as const, domains: ["physical"] };
  expect(paletteShows(actorGraph, "transformation_type", undefined)).toBe(true);
  expect(paletteShows(actorGraph, "scope_type", undefined)).toBe(false);
  expect(paletteShows({ kind: "product", domains: ["physical"] }, "actor", ["physical"])).toBe(true);
  expect(paletteShows({ kind: "product", domains: ["physical"] }, "route_type", ["physical"])).toBe(false);
  expect(paletteShows(undefined, "route_type", ["service"])).toBe(true);
});
