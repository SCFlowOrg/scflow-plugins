/**
 * The bodies of the actions of SCFLOW graphs, declared in module.yaml: type
 * looks, edge looks, node positions, orientation and note callouts. Their
 * parameters and the rules of their schemas are declared there, so a body only
 * reads what the current model holds. They act on the given graph, or on the
 * document's graph when omitted.
 */
import type { MclAccess } from "@scfloworg/core";
import { defineModule } from "@scfloworg/module";
import manifest from "./module.yaml";
import styleFromImage from "./skills/style-from-image.md" with { type: "text" };
import { ensureGraph, findGraph, hideNote, moveAnnotation, moveNode, resizeNode, placeActors, refId, setGraphContext, showNote, type FlowDirection } from "./index";
import { executeModelAction, runRecords as run } from "./modelActions";
import { arrangeGroupedLanes, indexInGroup, laneGroupOf } from "./laneGroups";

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

const NODE_LOOK_KEYS = ["color", "icon", "icon_variant", "shape", "label_position"];

function styleBody(schema: string): Body {
  return async (mcl, locator, params) => {
    const input = changes(params, NODE_LOOK_KEYS);
    await run(mcl, locator, { kind: "update", schema, filters: { id: params.type }, input: { graph: input } });
    return { type: params.type, ...input };
  };
}

/** The lane of a scope in a graph; `""` leaves every lane. A scope is given by its id or its exact name. */
async function laneOf(mcl: MclAccess, locator: string, graphId: string, lane: unknown): Promise<string | null | undefined> {
  if (lane === undefined) return undefined;
  if (lane === "") return null;
  const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
  const named = (row: Row) => Object.values((row.name ?? {}) as Row).includes(lane);
  const scope = scopes.find((row) => row.id === lane) ?? scopes.find(named);
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  const found = scope && lanes.find((row) => refId(row.scope) === scope.id);
  if (!found) throw new Error(`scope "${String(lane)}" has no lane in this graph`);
  return String(found.id);
}

const BODIES: Record<string, Body> = {
  style_actor_type: styleBody("scflow.actor_type"),
  style_item_type: styleBody("scflow.item_type"),
  style_transformation_type: styleBody("scflow.transformation_type"),
  async style_scope(mcl, locator, params) {
    const input = changes(params, ["color", "group", "group_index"]);
    const scopeId = await scopeIdOf(mcl, locator, params.scope);
    const grouped = typeof input.group === "string" ? await indexInGroup(mcl, locator, scopeId, input.group, input.group_index as number | undefined) : undefined;
    if (grouped?.index !== undefined) input.group_index = grouped.index;
    const { color, ...group } = input;
    // The group is written on the scope by its own action; the color stays in the facet of the graph module.
    if (Object.keys(group).length) await executeModelAction(mcl, locator, "scflow/update_scope", { id: scopeId, ...group });
    if (color !== undefined) await run(mcl, locator, { kind: "update", schema: "scflow.scope", filters: { id: scopeId }, input: { graph: { color } } });
    if (input.group !== undefined || input.group_index !== undefined) await arrangeGroupedLanes(mcl, locator, grouped?.joins ? [scopeId] : []);
    return { scope: params.scope, ...input };
  },
  async set_lane_group(mcl, locator, params) {
    const input = changes(params, ["group", "group_index"]);
    const scopeId = await scopeIdOf(mcl, locator, params.id);
    const grouped = typeof input.group === "string" ? await indexInGroup(mcl, locator, scopeId, input.group, input.group_index as number | undefined) : undefined;
    if (grouped?.index !== undefined) input.group_index = grouped.index;
    await executeModelAction(mcl, locator, "scflow/update_scope", { id: scopeId, ...input });
    if (params.arrange !== false) await arrangeGroupedLanes(mcl, locator, grouped?.joins ? [scopeId] : []);
    return { scope: params.id, ...input };
  },
  async rename_lane_group(mcl, locator, params) {
    const scopes = (await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).filter((scope) => laneGroupOf(scope).group === params.group);
    if (!scopes.length) throw new Error(`there is no lane group "${String(params.group)}"`);
    for (const scope of scopes) await executeModelAction(mcl, locator, "scflow/update_scope", { id: String(scope.id), group: params.name });
    return { group: params.name, scopes: scopes.map((scope) => scope.id) };
  },
  async format_edge(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const input = changes(params, ["color", "line_style", "routing", "taxi_turn", "curve_distance"]);
    const edges = (await run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: graphId } }))
      .filter((edge) => refId(edge.flow) === params.flow);
    if (edges.length === 0) throw new Error(`flow "${String(params.flow)}" is not shown in this graph`);
    await run(mcl, locator, { kind: "update", schema: "graph.graph_edge", filters: { or: edges.map((edge) => ({ id: edge.id })) }, input });
    return { flow: params.flow, graph: graphId, edges: edges.map((edge) => edge.id), ...input };
  },
  async set_graph_orientation(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { orientation: params.orientation } });
    return { graph: graphId, orientation: params.orientation };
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
    }
    return { graph: graphId, lane_orientation: params.lane_orientation };
  },
  async place_lane(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const laneId = await laneOf(mcl, locator, graphId, params.scope) as string;
    const [lane] = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { id: laneId } });
    const [scope] = await run(mcl, locator, { kind: "query", schema: "scflow.scope", filters: { id: refId(lane?.scope) } });
    const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
    const box = changes(params, ["x", "y", "width", "height"]);
    const { group } = laneGroupOf(scope);
    if (group) {
      if (box.x !== undefined || box.y !== undefined) throw new Error(`the lane is in the group "${group}": reorder it with graph/set_lane_group, or ungroup it first`);
      // The group shares one size across its lanes: the height of vertical lanes, the width of horizontal ones.
      const shared = graph?.lane_orientation === "horizontal" ? "width" : "height";
      const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
      const peers = (await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }))
        .filter((entry) => laneGroupOf(scopes.find((s) => s.id === refId(entry.scope))).group === group);
      if (box[shared] !== undefined) {
        await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { or: peers.map((entry) => ({ id: String(entry.id) })) }, input: { [shared]: box[shared] } });
      }
      const own = changes(box, shared === "width" ? ["height"] : ["width"]);
      if (Object.keys(own).length) await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: laneId }, input: own });
      await arrangeGroupedLanes(mcl, locator);
    } else {
      await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: laneId }, input: box });
      const dx = box.x === undefined ? 0 : Number(box.x) - Number(lane?.x ?? 0);
      const dy = box.y === undefined ? 0 : Number(box.y) - Number(lane?.y ?? 0);
      if (dx || dy) {
        for (const node of (await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } })).filter((entry) => refId(entry.lane) === laneId)) {
          await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(node.id) }, input: { x: Number(node.x ?? 0) + dx, y: Number(node.y ?? 0) + dy } });
        }
      }
    }
    return { lane: laneId, graph: graphId, ...box };
  },
  async move_node(mcl, locator, params) {
    const position = { x: params.x as number, y: params.y as number };
    const graphId = await graphOf(mcl, locator, params.graph);
    const laneId = await laneOf(mcl, locator, graphId, params.lane);
    const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
    let nodeId = nodes.find((node) => refId(node.actor) === params.actor)?.id as string | undefined;
    if (!nodeId) [nodeId] = await placeActors(mcl, locator, graphId, [String(params.actor)], position, laneId);
    await moveNode(mcl, locator, nodeId!, position, laneId);
    return { node: nodeId, graph: graphId, ...position, lane: laneId ?? null };
  },
  async resize_node(mcl, locator, params) {
    const box = changes(params, ["width", "height", "x", "y"]);
    await resizeNode(mcl, locator, String(params.node), box);
    return { node: params.node, ...box };
  },
  async show_note_annotation(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    const id = await showNote(mcl, locator, graphId, String(params.note));
    if (params.x !== undefined || params.y !== undefined) {
      const [current] = await run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { id } });
      await moveAnnotation(mcl, locator, id, { x: Number(params.x ?? current?.x ?? 40), y: Number(params.y ?? current?.y ?? -60) });
    }
    const look = changes(params, ["width", "align"]);
    if (Object.keys(look).length) await run(mcl, locator, { kind: "update", schema: "graph.graph_annotation", filters: { id }, input: look });
    return { annotation: id, graph: graphId };
  },
  async hide_note_annotation(mcl, locator, params) {
    const graphId = await graphOf(mcl, locator, params.graph);
    await hideNote(mcl, locator, graphId, String(params.note));
    return { note: params.note, graph: graphId };
  },
  async ensure_graph(mcl, locator, params) {
    const viewKey = String(params.view_key);
    const existing = await findGraph(mcl, locator, viewKey);
    const graph = await ensureGraph(mcl, locator, String(params.name), (params.orientation as FlowDirection | undefined) ?? "left-to-right", viewKey);
    if (!existing && params.context_actor) await setGraphContext(mcl, locator, graph, String(params.context_actor), false);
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
