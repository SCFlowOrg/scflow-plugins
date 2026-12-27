/**
 * The actions an AI assistant gets on a graph, through the pharmaceutical script
 * of the design (a supply chain with returns, disposal and regulatory flows), and
 * the content, reading and meaning actions around it.
 */
import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH, LANE_GAP } from "../packages/scflow-graph-core/placement";
import { expect, test } from "bun:test";
import fs from "node:fs";
import { readModuleManifest } from "@scfloworg/core";
import { SCFLOW_MODULE, ensureGraph, type GraphDescription, projectEdges, projectNodes, refId, executeModelAction } from "scflow-graph-core";
import { createScflowTestRuntime } from "./helpers/runtime";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";

type Row = Record<string, unknown>;
type Declared = { id: string; exposure?: string; kind?: string };

const manifest = readModuleManifest(fs.readFileSync("packages/scflow-graph-core/module.yaml", "utf8")) as unknown as { actions: Declared[]; skills: Array<{ id: string; uses: string[] }> };
const hidden = new Set(manifest.actions.filter((action) => action.exposure === "hidden").map((action) => action.id));

let count = 0;
async function setup() {
  const runtime = createScflowTestRuntime();
  const docId = `assistant${++count}`;
  const locator = await runtime.createDocument(docId);
  const graph = await ensureGraph(runtime.mcl, locator);
  // A new network graph shows the physical domain only: this test reads them all.
  await executeModelAction(runtime.mcl, locator, "graph/set_domains", { graph, domains: [] });
  const business = (SCFLOW_MODULE as unknown as { manifest: { actions: Declared[] } }).manifest.actions;
  runtime.registerModelActions(withGraphFollowUp(business as never));
  /** An action called as an assistant would: a hidden one is not offered to it. */
  const assistant = async <T = Row>(id: string, params: Row): Promise<T> => {
    if (hidden.has(id)) throw new Error(`${id} is not offered to an assistant`);
    return await runtime.runModelAction(docId, id, params) as T;
  };
  const ui = async <T = Row>(id: string, params: Row): Promise<T> => await runtime.runModelAction(docId, id, params) as T;
  const query = async (schema: string) => (await runtime.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Row[];
  const describe = () => assistant<GraphDescription>("graph/describe_graph", {});
  return { runtime, docId, locator, graph, assistant, ui, query, describe };
}

test("the geometry actions are hidden from assistants, and no skill uses one", () => {
  expect([...hidden].sort()).toEqual([
    "graph/ensure_graph", "graph/place_lane", "graph/place_node", "graph/place_note_annotation", "graph/rename_lane_group", "graph/set_lane_group", "graph/shape_edge",
  ]);
  // Reading a graph is a read action: an assistant runs it without approval.
  expect(manifest.actions.find((action) => action.id === "graph/describe_graph")).toMatchObject({ kind: "read" });
  expect(hidden.has("graph/describe_graph")).toBe(false);
  for (const skill of manifest.skills) expect(skill.uses.filter((id) => hidden.has(id))).toEqual([]);
});

test("the pharmaceutical script is covered by the actions an assistant gets", async () => {
  const f = await setup();
  const act = f.assistant;
  // 1. Two scopes, the authorities below; read left to right, horizontal lanes.
  await act("scflow/create_scope", { name: { fr: "Chaîne pharmaceutique" } });
  await act("scflow/create_scope", { name: { fr: "Autorités" } });
  await act("graph/set_graph_orientation", { orientation: "left-to-right" });
  await act("graph/set_lane_orientation", { lane_orientation: "horizontal" });
  await act("graph/style_scope", { scope: "Chaîne pharmaceutique", group: "G", group_index: 1 });
  await act("graph/style_scope", { scope: "Autorités", group: "G", group_index: 2 });

  // 2 and 3. Actors, their icons on their types.
  const types: Array<[string, string]> = [["Fabricant", "factory"], ["Grossiste", "truck"], ["Pharmacie", "store"], ["Destruction", "recycle"], ["Autorité", "landmark"]];
  for (const [name, icon] of types) {
    await act("scflow/create_actor_type", { name: { fr: name }, domains: ["physical", "information"] });
    await act("graph/style_actor_type", { type: name, icon });
  }
  const chain = "Chaîne pharmaceutique";
  for (const [name, type, scope] of [
    ["Laboratoire", "Fabricant", chain], ["Répartiteur", "Grossiste", chain], ["Pharmacie hospitalière", "Pharmacie", chain], ["Pharmacie de ville", "Pharmacie", chain],
    ["Destruction des déchets", "Destruction", chain], ["Imprimerie nationale", "Autorité", "Autorités"], ["ANSM", "Autorité", "Autorités"],
  ] as const) await act("scflow/create_actor", { name, type, scope });

  // 4. Items.
  for (const [name, type] of [["Médicament", "Produit"], ["Déchet pharmaceutique", "Déchet"], ["Vignette pharmaceutique", "Vignette"]] as const) {
    await act("scflow/create_item_type", { name: { fr: type }, domain: "physical" });
    await act("scflow/create_item", { name, type });
  }

  // 5. Flow types with domain, direction and look.
  for (const [name, domain, direction, color, line_style, variant] of [
    ["Livraison", "physical", "forward", "green", "solid", "block"],
    ["Retour", "physical", "reverse", "blue", "solid", "block"],
    ["Destruction", "physical", "reverse", "orange", "solid", "block"],
    ["Vignettes", "physical", "forward", "grey", "dashed", "block"],
    ["Demande de vignettes", "information", "reverse", "black", "dashed", "line"],
    ["Communication réglementaire", "information", "forward", "black", "dashed", "line"],
  ] as const) {
    await act("scflow/create_flow_type", { name: { fr: name }, domain, direction });
    await act("graph/style_flow_type", { type: name, color, line_style, variant });
  }

  // 6 to 8. Flows.
  const flow = (source: string, destination: string, type: string, item?: string, description?: string) =>
    act("scflow/create_flow", { source, destination, type, ...(item ? { item } : {}), ...(description ? { description } : {}) });
  const pharmacies = ["Pharmacie hospitalière", "Pharmacie de ville"];
  await flow("Laboratoire", "Répartiteur", "Livraison", "Médicament");
  await flow("Répartiteur", "Laboratoire", "Retour", "Médicament");
  for (const pharmacy of pharmacies) {
    await flow("Répartiteur", pharmacy, "Livraison", "Médicament");
    await flow(pharmacy, "Répartiteur", "Retour", "Médicament");
  }
  for (const source of ["Laboratoire", "Répartiteur", ...pharmacies]) await flow(source, "Destruction des déchets", "Destruction", "Déchet pharmaceutique");
  await flow("Laboratoire", "Imprimerie nationale", "Demande de vignettes");
  await flow("Imprimerie nationale", "Laboratoire", "Vignettes", "Vignette pharmaceutique");
  await flow("Laboratoire", "ANSM", "Communication réglementaire", undefined, "Chaque mois");
  await flow("Répartiteur", "ANSM", "Communication réglementaire", undefined, "Chaque jour");

  // The graph has them all, before any arrangement.
  expect((await f.describe()).nodes).toHaveLength(7);

  // 9. The disposal service above the manufacturer: both in the first column, one row apart.
  await act("graph/arrange", { cells: [
    { actor: "Destruction des déchets", column: 0, row: 0 },
    { actor: "Laboratoire", column: 0, row: 1 },
  ] });

  const shown = await f.describe();
  const cell = (actor: string) => shown.nodes.find((n) => (n.key as Row).actor === actor)?.cell as { column: number; row: number };
  expect(cell("Destruction des déchets").column).toBe(cell("Laboratoire").column);
  expect(cell("Destruction des déchets").row).toBeLessThan(cell("Laboratoire").row);
  expect(cell("Répartiteur").column).toBe(1);
  expect(cell("Pharmacie hospitalière").column).toBe(2);
  expect(cell("Pharmacie de ville").column).toBe(2);
  // The chain reads on one line, the pharmacies one above the other.
  expect(cell("Répartiteur").row).toBe(cell("Laboratoire").row);
  expect(cell("Pharmacie de ville").row).not.toBe(cell("Pharmacie hospitalière").row);

  // Each actor stays in the lane of its scope, the authorities below; no two nodes overlap.
  const [top, bottom] = [...shown.lanes].sort((a, b) => Number(a.y) - Number(b.y));
  expect([top?.scope, bottom?.scope]).toEqual([chain, "Autorités"]);
  expect(Number(top!.width)).toBe(Number(bottom!.width));
  for (const node of shown.nodes) {
    const lane = shown.lanes.find((l) => l.scope === node.lane)!;
    const { x, y } = node.position as { x: number; y: number };
    expect(x > Number(lane.x) && x < Number(lane.x) + Number(lane.width) && y > Number(lane.y) && y < Number(lane.y) + Number(lane.height)).toBe(true);
  }
  expect(new Set(shown.nodes.map((n) => JSON.stringify(n.position))).size).toBe(7);

  // A request going upstream is reverse: it gives the authority the side the delivery of the labels starts from.
  const demand = shown.edges.find((e) => (e.key as Row).flow_type === "Demande de vignettes");
  expect(demand).toMatchObject({ layout_depth: -1 });
  expect(cell("Imprimerie nationale").column).toBeLessThanOrEqual(cell("Laboratoire").column);
  // Horizontal lanes: one left edge, the default length at least, the two of the group touching.
  expect([bottom!.x, Number(bottom!.y)]).toEqual([top!.x, Number(top!.y) + Number(top!.height)]);
  expect(Number(top!.width)).toBeGreaterThanOrEqual(HORIZONTAL_LANE_LENGTH);

  // The edges carry the key shape_edge takes, the type as label and the look of the type.
  const returns = shown.edges.find((e) => (e.key as Row).flow_type === "Retour" && (e.from as Row).actor === "Répartiteur");
  expect(returns).toMatchObject({ kind: "flow_group", label: "⚠ Retour", missing_route: true, color: "blue", layout_depth: -1 });
  await f.ui("graph/shape_edge", { actor: "Laboratoire", other_actor: "Répartiteur", flow_type: "Retour", routing: "curved" });
});

test("arrange keeps the order of a column, mirrors right to left and follows the main domain", async () => {
  const f = await setup();
  await f.assistant("scflow/create_actor_type", { name: { fr: "T" }, domains: ["physical", "information"] });
  for (const name of ["A", "B", "C", "D"]) await f.assistant("scflow/create_actor", { name, type: "T" });
  await f.assistant("scflow/create_flow_type", { name: { fr: "Info" }, domain: "information" });
  await f.assistant("scflow/create_flow", { source: "A", destination: "B" });
  await f.assistant("scflow/create_flow", { source: "A", destination: "C" });
  await f.assistant("scflow/create_flow", { source: "B", destination: "D", type: "Info" });
  await f.ui("graph/place_node", { actor: "B", x: 900, y: 600 });
  await f.ui("graph/place_node", { actor: "C", x: 100, y: 100 });

  const xy = async () => {
    const nodes = await projectNodes(f.runtime.mcl, f.locator, f.graph, "en");
    return Object.fromEntries(nodes.map((n) => [n.label, [n.x, n.y]])) as Record<string, [number, number]>;
  };
  await f.assistant("graph/arrange", {});
  let at = await xy();
  expect(at.B![0]).toBe(at.C![0]);
  expect(at.C![1]).toBeLessThan(at.B![1]);
  // With a physical network, the information flow gives no column: D stands with B, whom it exchanges with.
  expect(at.D![0]).toBe(at.B![0]);

  // Only physical flows give columns: the information flow to D no longer pushes it.
  await f.assistant("graph/set_main_domain", { main_domain: "physical" });
  await f.assistant("graph/set_graph_orientation", { orientation: "right-to-left" });
  await f.assistant("graph/set_grid", { enabled: true });
  await f.assistant("graph/arrange", {});
  at = await xy();
  expect(at.D![0]).toBe(at.A![0]);
  expect(at.A![0]).toBeGreaterThan(at.B![0]);
  for (const [x, y] of Object.values(at)) expect([x % 20, y % 20].map(Math.abs)).toEqual([0, 0]);

  await expect(f.assistant("graph/arrange", { cells: [{ actor: "A" }] })).rejects.toThrow(/parameters/);
});

test("show and hide change what a graph draws and never the model", async () => {
  const f = await setup();
  await f.assistant("scflow/create_actor_type", { name: { fr: "T" }, domains: ["physical"] });
  await f.assistant("scflow/create_item_type", { name: { fr: "P" }, domain: "physical" });
  await f.assistant("scflow/create_item", { name: "Vis", type: "P" });
  await f.assistant("scflow/create_actor", { name: "A", type: "T" });
  await f.assistant("scflow/create_actor", { name: "B", type: "T" });
  await f.assistant("scflow/hold_item", { holder: "A", item: "Vis" });
  await f.assistant("scflow/create_flow", { source: "A", destination: "B" });
  const labels = async () => (await projectNodes(f.runtime.mcl, f.locator, f.graph, "en")).map((n) => n.label).sort();

  await f.assistant("graph/hide", { actors: ["A"] });
  expect(await labels()).toEqual(["B"]);
  expect(await f.query("scflow.flow")).toHaveLength(1);
  await f.assistant("graph/show", { items: [{ actor: "A", item: "Vis" }] });
  // A was given an item, so it is open and also shows the item its flow carries.
  expect(await labels()).toEqual(["A", "B", "Default item (physical)", "Vis"]);
  await expect(f.assistant("graph/fold_actor", { actor: "A" })).rejects.toThrow();
  // Showing again adds nothing; a held item the actor does not hold is not shown.
  expect(await f.assistant("graph/show", { actors: ["A", "B"] })).toMatchObject({ added: 0 });
  await expect(f.assistant("graph/show", { items: [{ actor: "B", item: "Vis" }] })).rejects.toThrow(/does not hold/);

  // A second node of a held item is named by its occurrence, and removed alone.
  const [held] = await f.query("scflow.held_item");
  // The record is written as a second drop of the item writes it.
  await f.ui("graph/create_graph_node", { graph: f.graph, kind: "held_item", held_item: held!.id, x: 10, y: 10 });
  await f.ui("graph/place_node", { actor: "A", item: "Vis", occurrence: 2, x: 77, y: 88 });
  const second = (await f.query("graph.graph_node")).filter((n) => refId(n.held_item) === held!.id)[1]!;
  expect([second.x, second.y]).toEqual([77, 88]);
  await f.ui("graph/hide", { items: [{ actor: "A", item: "Vis", occurrence: 2 }] });
  expect((await f.query("graph.graph_node")).filter((n) => refId(n.held_item) === held!.id)).toHaveLength(1);
});

test("an action creates the record it writes: the lane of a scope, the style of a tag", async () => {
  const f = await setup();
  await f.ui("scflow/create_scope", { name: { fr: "Nord" } });
  await f.ui("graph/hide", { scopes: ["Nord"] });
  expect(await f.query("graph.graph_lane")).toEqual([]);
  await f.ui("graph/place_lane", { scope: "Nord", x: 10, y: 20, width: 700 });
  expect((await f.query("graph.graph_lane"))[0]).toMatchObject({ x: 10, y: 20, width: 700 });

  await f.assistant("graph/style_tag", { tag: "critique", element: "edge", color: "red" });
  await f.assistant("graph/style_tag", { tag: "critique", element: "edge", line_style: "dotted", label: "Critique" });
  expect(await f.query("graph.tag_edge_style")).toHaveLength(1);
  expect((await f.query("graph.tag_edge_style"))[0]).toMatchObject({ tag: "critique", color: "red", line_style: "dotted" });
  await f.assistant("graph/style_tag", { tag: "critique", element: "node", icon: "flask" });
  expect((await f.query("graph.tag_node_style"))[0]).toMatchObject({ tag: "critique", icon: "flask" });
  await expect(f.assistant("graph/style_tag", { tag: "critique", element: "edge", icon: "flask" })).rejects.toThrow(/no icon/);
  await f.assistant("graph/style_tag", { tag: "critique", element: "edge", outline_color: "#1e293b" });
  expect((await f.query("graph.tag_edge_style"))[0]).toMatchObject({ outline_color: "#1e293b", line_style: "dotted" });
  await expect(f.assistant("graph/style_tag", { tag: "critique", element: "node", outline_color: "#1e293b" })).rejects.toThrow(/no outline_color/);

  await f.assistant("scflow/create_route_type", { name: { fr: "Route" }, domains: ["physical"] });
  await f.assistant("graph/style_route_type", { type: "Route", color: "teal", width: 3, outline_color: "#0f172a" });
  expect((await f.query("scflow.route_type"))[0]!.graph).toMatchObject({ color: "teal", width: 3, outline_color: "#0f172a" });

  await f.assistant("graph/set_edge_labels", { flow_labels: "none", route_labels: "schedule" });
  expect((await f.query("graph.flow_graph"))[0]).toMatchObject({ flow_labels: "none", route_labels: "schedule" });
  expect(await projectEdges(f.runtime.mcl, f.locator, f.graph, "en")).toEqual([]);
});
