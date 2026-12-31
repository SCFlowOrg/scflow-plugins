/**
 * The bodies of the actions of SCFLOW graphs, declared in module.yaml: the
 * meaning (looks of types and tags), the reading of a graph, its geometry
 * (hidden from AI assistants) and its content. Each names its target by the
 * business model and creates the record it writes when it does not exist. Their
 * parameters and the rules of their schemas are declared in module.yaml, so a
 * body only reads what the current model holds. They act on the given graph, or
 * on the document's graph when omitted.
 */
import { setTransformationNode } from "./transformations";
import { groupTagsOf } from "./tagGroups";
import type { MclAccess } from "@scfloworg/core";
import { defineModule } from "@scfloworg/module";
import manifest from "./module.yaml";
import styleFromImage from "./skills/style-from-image.md" with { type: "text" };
import {
  addScopeLanes, arrangeGraph, describeGraph, edgesOfTarget, ensureGraph, ensureNodeRecord, findGraph, hideEntities, hideNote, moveAnnotation, nodeLanes, projectEdges, setActorContent,
  graphDirection, productItemsOf, refId, resetEdges, shapeEdge, showEntities, showNote, GEOMETRY_FIELDS,
  type ArrangeCell, type ContentEntities, type EdgeTarget, type FlowDirection, type GeometryInput, type NodeTarget,
} from "./index";
import { executeModelAction, runRecords as run } from "./modelActions";
import { fillPage } from "./content";
import { arrangeGroupedLanes, indexInGroup, laneBoxes, laneGroupOf, settleLanes, writeLaneGroup } from "./laneGroups";
import { fitLanes, mirrorGraph } from "./orientation";

/** The lane of a scope in a graph, created when the graph has none. */
async function laneOfScope(mcl: MclAccess, locator: string, graphId: string, scopeId: string): Promise<string> {
  const find = async () => (await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } })).find((row) => refId(row.scope) === scopeId);
  const lane = await find();
  if (lane) return String(lane.id);
  await addScopeLanes(mcl, locator, graphId, [scopeId], { x: 0, y: 0 }, { settle: false });
  const created = await find();
  if (!created) throw new Error("the scope cannot be a lane of the graph");
  return String(created.id);
}

/** A scope given by its id or its exact name. */
async function scopeIdOf(mcl: MclAccess, locator: string, scope: unknown): Promise<string> {
  const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
  const named = (row: Row) => Object.values((row.name ?? {}) as Row).includes(scope);
  const found = scopes.find((row) => row.id === scope) ?? scopes.find(named);
  if (!found) throw new Error(`there is no scope "${String(scope)}"`);
  return String(found.id);
}

type Row = Record<string, unknown>;
type Body = (mcl: MclAccess, locator: string, params: Row) => Promise<unknown>;

/** The graph whose content is written: the graph of a product computes its own. */
async function composedGraphOf(mcl: MclAccess, locator: string, graph: unknown): Promise<string> {
  const graphId = await graphOf(mcl, locator, graph);
  if ((await productItemsOf(mcl, locator, graphId)).length) throw new Error("the content and the positions of the graph of a product are computed from the model");
  return graphId;
}

/** The graph given by the caller, or the document's graph. */
async function graphOf(mcl: MclAccess, locator: string, graph: unknown): Promise<string> {
  if (graph !== undefined) return String(graph);
  const graphId = await findGraph(mcl, locator);
  if (!graphId) throw new Error("the document has no graph yet");
  return graphId;
}

/** The defined parameters among `keys`. */
function changes(params: Row, keys: readonly string[]): Row {
  return Object.fromEntries(keys.filter((key) => params[key] !== undefined).map((key) => [key, params[key]]));
}

const SCOPE_TYPE_LOOK_KEYS = ["color", "icon"];
const NODE_LOOK_KEYS = ["color", "icon", "icon_variant", "shape", "label_position"];
const EDGE_LOOK_KEYS = ["color", "line_style", "variant", "width", "outline_color"];
const ROUTE_LOOK_KEYS = [...EDGE_LOOK_KEYS, "icon", "label_content", "route_icon"];
const TAG_LOOK_KEYS = { node: NODE_LOOK_KEYS, edge: ["color", "line_style", "outline_color"] } as const;
const CONTENT_KEYS = ["scopes", "actors", "items", "transformations"] as const;
const NODE_GEOMETRY_KEYS = ["x", "y", "width", "height", "font_size", "label_position"];

function styleBody(schema: string, keys: readonly string[] = NODE_LOOK_KEYS): Body {
  return async (mcl, locator, params) => {
    const input = changes(params, keys);
    await run(mcl, locator, { kind: "update", schema, filters: { id: params.type }, input: { graph: input } });
    return { type: params.type, ...input };
  };
}

const BODIES: Record<string, Body> = {
  style_actor_type: styleBody("scflow.actor_type"),
  style_item_type: styleBody("scflow.item_type"),
  style_transformation_type: styleBody("scflow.transformation_type"),
  style_flow_type: styleBody("scflow.flow_type", [...EDGE_LOOK_KEYS, "label_content"]),
  style_route_type: styleBody("scflow.route_type", ROUTE_LOOK_KEYS),
  style_scope_type: styleBody("scflow.scope_type", SCOPE_TYPE_LOOK_KEYS),
  async style_tag(mcl, locator, params) {
    const element = params.element as "node" | "edge";
    const allowed: readonly string[] = TAG_LOOK_KEYS[element];
    const foreign = [...NODE_LOOK_KEYS, ...EDGE_LOOK_KEYS].find((key) => params[key] !== undefined && !allowed.includes(key));
    if (foreign) throw new Error(`the ${element} look of a tag has no ${foreign}`);
    const schema = `graph.tag_${element}_style`;
    const tag = String(params.tag);
    const input = { ...changes(params, allowed), ...(params.label !== undefined ? { name: { en: params.label } } : {}) };
    const found = (await run(mcl, locator, { kind: "query", schema })).find((row) => row.tag === tag);
    if (found) await run(mcl, locator, { kind: "update", schema, filters: { id: String(found.id) }, input });
    else await run(mcl, locator, { kind: "create", schema, input: { tag, ...input } });
    return { tag, element, ...changes(params, [...allowed, "label"]) };
  },
  async style_scope(mcl, locator, params) {
    const scopeId = await scopeIdOf(mcl, locator, params.scope);
    const look = changes(params, ["color"]);
    const grouping = changes(params, ["group", "group_index"]);
    // The color is the look of the scope in every graph, a facet of the scope.
    if (Object.keys(look).length) await run(mcl, locator, { kind: "update", schema: "scflow.scope", filters: { id: scopeId }, input: { graph: look } });
    let graphId: string | undefined;
    if (Object.keys(grouping).length) {
      // The group and its order belong to the lane of the scope in one graph.
      graphId = await graphOf(mcl, locator, params.graph);
      const laneId = await laneOfScope(mcl, locator, graphId, scopeId);
      const grouped = typeof grouping.group === "string" ? await indexInGroup(mcl, locator, laneId, grouping.group, grouping.group_index as number | undefined) : undefined;
      if (grouped?.index !== undefined) grouping.group_index = grouped.index;
      await writeLaneGroup(mcl, locator, laneId, grouping);
      await arrangeGroupedLanes(mcl, locator, grouped?.joins ? [laneId] : [], [graphId]);
    }
    return { scope: params.scope, ...(graphId ? { graph: graphId } : {}), ...look, ...grouping };
  },
  async set_lane_group(mcl, locator, params) {
    const input = changes(params, ["group", "group_index"]);
    const graphId = await composedGraphOf(mcl, locator, params.graph);
    const laneId = await laneOfScope(mcl, locator, graphId, await scopeIdOf(mcl, locator, params.id));
    const grouped = typeof input.group === "string" ? await indexInGroup(mcl, locator, laneId, input.group, input.group_index as number | undefined) : undefined;
    if (grouped?.index !== undefined) input.group_index = grouped.index;
    await writeLaneGroup(mcl, locator, laneId, input);
    if (params.arrange !== false) await arrangeGroupedLanes(mcl, locator, grouped?.joins ? [laneId] : [], [graphId]);
    return { scope: params.id, graph: graphId, ...input };
  },
  async rename_lane_group(mcl, locator, params) {
    const graphId = await composedGraphOf(mcl, locator, params.graph);
    const lanes = (await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } })).filter((lane) => laneGroupOf(lane).group === params.group);
    if (!lanes.length) throw new Error(`there is no lane group "${String(params.group)}"`);
    for (const lane of lanes) await writeLaneGroup(mcl, locator, String(lane.id), { group: params.name });
    return { group: params.name, graph: graphId, scopes: lanes.map((lane) => refId(lane.scope)) };
  },
  async set_edge_labels(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const input = changes(params, ["flow_labels", "route_labels", "route_icons"]);
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input });
    return { graph: graphId, ...input };
  },
  async set_main_domain(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const main_domain = params.main_domain === "all" ? "" : params.main_domain;
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { main_domain } });
    return { graph: graphId, main_domain: params.main_domain };
  },
  async set_domains(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const domains = params.domains as string[];
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { domains } });
    return { graph: graphId, domains };
  },
  async set_tag_grouping(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const tag = String(params.tag);
    const before = await groupTagsOf(mcl, locator, graphId);
    // A tag marked again keeps its rank: the rank says which tag wins on a node with several.
    const group_tags = params.grouped ? (before.includes(tag) ? before : [...before, tag]) : before.filter((other) => other !== tag);
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { group_tags } });
    return { graph: graphId, group_tags };
  },
  async set_grid(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { grid: params.enabled } });
    return { graph: graphId, enabled: params.enabled };
  },
  async set_grid_visible(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { grid_visible: params.visible } });
    return { graph: graphId, visible: params.visible };
  },
  async arrange(mcl, locator, params) {
    const graphId = await composedGraphOf(mcl, locator, params.graph);
    const cells = (params.cells ?? []) as ArrangeCell[];
    // A cell of an actor the graph does not show yet brings it in.
    if (cells.length) await showEntities(mcl, locator, graphId, { actors: cells.map((cell) => cell.actor) });
    const { nodes } = await arrangeGraph(mcl, locator, graphId, cells);
    return { graph: graphId, arranged: nodes };
  },
  async describe_graph(mcl, locator, params) {
    return describeGraph(mcl, locator, await graphOf(mcl, locator, params.graph));
  },
  async show(mcl, locator, params) {
    const graphId = await composedGraphOf(mcl, locator, params.graph);
    const added = await showEntities(mcl, locator, graphId, changes(params, CONTENT_KEYS) as ContentEntities);
    return { graph: graphId, added: added.length };
  },
  async hide(mcl, locator, params) {
    const graphId = await composedGraphOf(mcl, locator, params.graph);
    const removed = await hideEntities(mcl, locator, graphId, changes(params, CONTENT_KEYS) as ContentEntities);
    return { graph: graphId, removed };
  },
  async add_product(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const items = await productItemsOf(mcl, locator, graphId);
    if (!items.length) throw new Error("this graph is not the graph of a product");
    const item = String(params.item);
    if (!items.includes(item)) await run(mcl, locator, { kind: "create", schema: "graph.graph_product", input: { graph: graphId, item } });
    return { graph: graphId, item };
  },
  async remove_product(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const items = await productItemsOf(mcl, locator, graphId);
    const item = String(params.item);
    if (!items.includes(item)) throw new Error("this graph does not follow this item");
    if (items.length === 1) throw new Error("the graph of a product follows at least one item");
    const rows = await run(mcl, locator, { kind: "query", schema: "graph.graph_product", filters: { graph: graphId } });
    for (const row of rows.filter((entry) => refId(entry.item) === item)) await run(mcl, locator, { kind: "delete", schema: "graph.graph_product", filters: { id: String(row.id) } });
    return { graph: graphId, item };
  },
  async set_actor_content(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const changed = await setActorContent(mcl, locator, graphId, params.actors as string[], params.shown === true);
    return { graph: graphId, shown: params.shown === true, changed };
  },
  async set_transformation_node(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    await setTransformationNode(mcl, locator, graphId, String(params.transformation), params.as_node === true);
    return { graph: graphId, transformation: params.transformation, as_node: params.as_node === true };
  },
  async place_node(mcl, locator, params) {
    const graphId = await composedGraphOf(mcl, locator, params.graph);
    const target = changes(params, ["actor", "route", "item", "occurrence", "transformation"]) as NodeTarget;
    const node = await ensureNodeRecord(mcl, locator, graphId, target);
    const input = changes(params, NODE_GEOMETRY_KEYS);
    await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(node.id) }, input });
    return { ...target, graph: graphId, ...input };
  },
  async shape_edge(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const target = changes(params, ["flow", "actor", "other_actor", "flow_type", "domain", "route", "stop", "stop_actor", "transformation_line"]) as EdgeTarget;
    const input = changes(params, GEOMETRY_FIELDS) as GeometryInput;
    if (params.reset === true && Object.keys(input).length) throw new Error("reset gives the default geometry: give no other geometry with it");
    if (params.reset !== true && !Object.keys(input).length) throw new Error("give a geometry field, or reset");
    const views = await edgesOfTarget(mcl, locator, await projectEdges(mcl, locator, graphId, "en"), target);
    if (params.reset === true) await resetEdges(mcl, locator, views);
    else {
      // An edge without a record is automatic already: no record to create for that alone.
      const onlyAuto = input.routing === "auto" && Object.keys(input).length === 1;
      for (const view of views) if (view.recordId || !onlyAuto) await shapeEdge(mcl, locator, graphId, view, input);
    }
    return { ...target, graph: graphId, edges: views.length, ...(params.reset === true ? { reset: true } : input) };
  },
  async set_graph_orientation(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const before = await graphDirection(mcl, locator, graphId);
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { orientation: params.orientation } });
    // The graph of a product is computed from the model, in its direction.
    if (before !== params.orientation && !(await productItemsOf(mcl, locator, graphId)).length) await mirrorGraph(mcl, locator, graphId);
    return { graph: graphId, orientation: params.orientation };
  },
  async set_product_view(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    if (!(await productItemsOf(mcl, locator, graphId)).length) throw new Error("only the graph of a product looks upstream or downstream");
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { product_view: params.product_view } });
    return { graph: graphId, product_view: params.product_view };
  },
  async set_product_layout(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    if (!(await productItemsOf(mcl, locator, graphId)).length) throw new Error("only the graph of a product has a bill of materials");
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { product_layout: params.product_layout } });
    return { graph: graphId, product_layout: params.product_layout };
  },
  async set_lane_orientation(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
    const changed = (graph?.lane_orientation ?? "vertical") !== params.lane_orientation;
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { lane_orientation: params.lane_orientation } });
    if (changed && params.transpose !== false) {
      for (const schema of ["graph.graph_lane", "graph.graph_node"]) {
        for (const row of await run(mcl, locator, { kind: "query", schema, filters: { graph: graphId } })) {
          await run(mcl, locator, { kind: "update", schema, filters: { id: String(row.id) }, input: { x: Number(row.y ?? 0), y: Number(row.x ?? 0), width: Number(row.height ?? 0), height: Number(row.width ?? 0) } });
        }
      }
      await fitLanes(mcl, locator, graphId);
    }
    return { graph: graphId, lane_orientation: params.lane_orientation };
  },
  async place_lane(mcl, locator, params) {
    const graphId = await composedGraphOf(mcl, locator, params.graph);
    const scopeId = await scopeIdOf(mcl, locator, params.scope);
    const lanesOfGraph = () => run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
    const box = changes(params, ["x", "y", "width", "height"]);
    let lane = (await lanesOfGraph()).find((row) => refId(row.scope) === scopeId);
    if (!lane) {
      await addScopeLanes(mcl, locator, graphId, [scopeId], { x: Number(box.x ?? 0), y: Number(box.y ?? 0) }, { settle: params.arrange !== false });
      lane = (await lanesOfGraph()).find((row) => refId(row.scope) === scopeId)!;
    }
    const laneId = String(lane.id);
    const write = (filters: Row, input: Row) => run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters, input });
    // A gesture gives the geometry of every lane and node it moved: nothing else follows.
    if (params.arrange === false) {
      await write({ id: laneId }, box);
      return { scope: params.scope, graph: graphId, ...box };
    }
    const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
    const { group } = laneGroupOf(lane);
    if (group) {
      if (box.x !== undefined || box.y !== undefined) throw new Error(`the lane is in the group "${group}": reorder it with graph/set_lane_group, or ungroup it first`);
      // The group shares one size across its lanes: the height of vertical lanes, the width of horizontal ones.
      const shared = graph?.lane_orientation === "horizontal" ? "width" : "height";
      const peers = (await lanesOfGraph()).filter((entry) => laneGroupOf(entry).group === group);
      const before = await laneBoxes(mcl, locator, graphId);
      if (box[shared] !== undefined) await write({ or: peers.map((entry) => ({ id: String(entry.id) })) }, { [shared]: box[shared] });
      const own = changes(box, shared === "width" ? ["height"] : ["width"]);
      if (Object.keys(own).length) await write({ id: laneId }, own);
      await settleLanes(mcl, locator, graphId, { before });
    } else {
      await write({ id: laneId }, box);
      const dx = box.x === undefined ? 0 : Number(box.x) - Number(lane.x ?? 0);
      const dy = box.y === undefined ? 0 : Number(box.y) - Number(lane.y ?? 0);
      if (dx || dy) {
        const { nodes, laneOf } = await nodeLanes(mcl, locator, graphId);
        for (const node of nodes.filter((entry) => laneOf.get(String(entry.id)) === laneId)) {
          await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(node.id) }, input: { x: Number(node.x ?? 0) + dx, y: Number(node.y ?? 0) + dy } });
        }
      }
    }
    return { scope: params.scope, graph: graphId, ...box };
  },
  async show_note_annotation(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    await showNote(mcl, locator, graphId, String(params.note));
    return { note: params.note, graph: graphId };
  },
  async place_note_annotation(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const id = await showNote(mcl, locator, graphId, String(params.note));
    if (params.x !== undefined || params.y !== undefined) {
      const [current] = await run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { id } });
      await moveAnnotation(mcl, locator, id, { x: Number(params.x ?? current?.x ?? 40), y: Number(params.y ?? current?.y ?? -60) });
    }
    const look = changes(params, ["width", "align"]);
    if (Object.keys(look).length) await run(mcl, locator, { kind: "update", schema: "graph.graph_annotation", filters: { id }, input: look });
    return { note: params.note, graph: graphId, ...changes(params, ["x", "y", "width", "align"]) };
  },
  async hide_note_annotation(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    await hideNote(mcl, locator, graphId, String(params.note));
    return { note: params.note, graph: graphId };
  },
  async ensure_graph(mcl, locator, params) {
    const viewKey = String(params.view_key);
    // A view just created owns no graph: one that has its key was left by a deleted view, on another page maybe.
    if (params.replace) await run(mcl, locator, { kind: "delete", schema: "graph.flow_graph", filters: { view_key: viewKey } });
    const existing = await findGraph(mcl, locator, viewKey);
    // The actor only goes to a graph that is created: an existing graph keeps the context it has.
    const actor = !existing && params.actor !== undefined ? String(params.actor) : undefined;
    const route = !existing && params.route !== undefined ? String(params.route) : undefined;
    const graph = await ensureGraph(mcl, locator, String(params.name), (params.orientation as FlowDirection | undefined) ?? "left-to-right", viewKey, actor, (params.items as string[] | undefined) ?? [], route);
    await fillPage(mcl, locator, graph, params.complete === true);
    return { graph };
  },
};

type Context = MclAccess & { locator: string };

/** The bodies of the actions of the module, by name. */
export const GRAPH_CODE = {
  skills: { style_from_image: styleFromImage },
  actions: Object.fromEntries(Object.entries(BODIES).map(([name, body]) => [name, (context: Context, params: unknown) => body(context, context.locator, params as Row)])),
};

export const GRAPH_MODULE = defineModule(manifest as never, GRAPH_CODE as never);
