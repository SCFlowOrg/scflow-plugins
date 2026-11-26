/**
 * Graph views of an SCFLOW model. Pure functions over an injected MclAccess +
 * locator (no kernel, no React). Register the schemas after
 * `@scfloworg/module-scflow-core`, whose schemas these reference.
 */
import type { MclAccess } from "@scfloworg/core";
import { getCommonFlowDomains } from "@scfloworg/module-scflow-core";
import { namedReferences, nameScopesOf } from "names-core";
import { executeModelAction, runRecords } from "./modelActions";
import { SCFLOW_MODULE } from "./scflowModule";
export { executeModelAction } from "./modelActions";
import { laneGroupOf } from "./laneGroups";
export { arrangeLaneGroups, arrangeGroupedLanes, nameGroupsOfGesture, reindexGroupsByPosition } from "./laneGroups";
import schemasYaml from "./module.yaml";
export { SCFLOW_MODULE } from "./scflowModule";
import { graphPaletteContext, nearestScopeLane } from "./context";
import { groupFlowLines, isVirtualEdgeId, type FlowFacts, type RouteFacts } from "./edgeGroups";
export { GROUP_PREFIX, LEG_PREFIX, groupFlowLines, groupLabel, isVirtualEdgeId, type EdgeGroupInput, type EdgeGroupResult, type FlowFacts, type FlowLineInput, type GroupView, type LegView, type RouteFacts } from "./edgeGroups";
import { actorLevels, scopesAlongFlow, DEFAULT_LANE_WIDTH, DEFAULT_LANE_HEIGHT, LANE_GAP } from "./placement";
export { convertLegacyDump, type ConvertedDocument, type ConvertibleModule, type DroppedData } from "./convert";
export { actorDescendants, graphContext, graphPaletteContext, nearestScopeLane, setGraphContext } from "./context";

export const GRAPH_SCHEMAS = schemasYaml as {
  scalar_types: Record<string, unknown>[];
  schemas: Record<string, unknown>[];
};

type Row = Record<string, unknown>;

const run = runRecords;

/** Presentation reads may precede attachment of the graph module. Retry all other failures. */
async function optionalGraphRows(mcl: MclAccess, locator: string, schema: string): Promise<Row[]> {
  try {
    return await run(mcl, locator, { kind: "query", schema });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "unknown_schema") return [];
    throw error;
  }
}

/** Relation values may come back as a key or as `{ id }`. */
export function refId(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as Row).id === "string") return (value as Row).id as string;
  return undefined;
}

function pick(map: unknown, language: string): string {
  if (typeof map === "string") return map;
  if (!map || typeof map !== "object") return "";
  const m = map as Record<string, string>;
  return m[language] || m.en || Object.values(m).find((v) => typeof v === "string" && v) || "";
}

function namesOf(map: unknown): Record<string, string> {
  if (!map || typeof map !== "object") return {};
  return Object.fromEntries(Object.entries(map as Record<string, unknown>).filter(([, v]) => typeof v === "string" && v)) as Record<string, string>;
}

/** The graph shown by default: the first flow_graph, created when none exists. */
export async function ensureGraph(mcl: MclAccess, locator: string, defaultName = "Graph", orientation: FlowDirection = "left-to-right", viewKey?: string): Promise<string> {
  const existing = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph" });
  const matching = viewKey ? existing.find((graph) => graph.view_key === viewKey) : existing[0];
  if (matching) return String(matching.id);
  // Adopt an unassigned legacy graph for the first view only; later views start empty.
  const legacy = viewKey?.endsWith(":1") ? existing.find((graph) => !graph.view_key) : undefined;
  if (legacy) {
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: legacy.id }, input: { view_key: viewKey } });
    return String(legacy.id);
  }
  const [created] = await run(mcl, locator, {
    kind: "create",
    schema: "graph.flow_graph",
    input: { name: { en: defaultName }, orientation, ...(viewKey ? { view_key: viewKey } : {}) },
  });
  if (!created) throw new Error("Graph creation returned no record");
  return String(created.id);
}

export async function findGraph(mcl: MclAccess, locator: string, viewKey?: string): Promise<string | null> {
  const existing = await optionalGraphRows(mcl, locator, "graph.flow_graph");
  const graph = viewKey
    ? existing.find((record) => record.view_key === viewKey) ?? (viewKey.endsWith(":1") ? existing.find((record) => !record.view_key) : undefined)
    : existing[0];
  return graph ? String(graph.id) : null;
}

export type FlowDirection = "left-to-right" | "right-to-left";

/** Old horizontal/vertical values remain readable, using the forward direction. */
export async function graphDirection(mcl: MclAccess, locator: string, graphId: string): Promise<FlowDirection> {
  const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
  return graph?.orientation === "right-to-left" ? "right-to-left" : "left-to-right";
}

/** Whether the lanes of a graph are columns (vertical, the default) or rows. */
export async function laneOrientationOf(mcl: MclAccess, locator: string, graphId: string): Promise<"vertical" | "horizontal"> {
  const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
  return graph?.lane_orientation === "horizontal" ? "horizontal" : "vertical";
}

export async function toggleGraphDirection(mcl: MclAccess, locator: string, graphId: string): Promise<FlowDirection> {
  const direction = await graphDirection(mcl, locator, graphId) === "left-to-right" ? "right-to-left" : "left-to-right";
  await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { orientation: direction } });
  return direction;
}

/**
 * Gives an actor the scope of a lane; `null` detaches it from its scope.
 * No-op when the actor already has that scope. A lane always has a scope:
 * a lane without one is ignored.
 */
export async function syncActorScope(
  mcl: MclAccess,
  locator: string,
  actorId: string,
  laneId: string | null,
): Promise<void> {
  const scopeId = laneId ? await scopeOfLane(mcl, locator, laneId) : null;
  if (laneId && !scopeId) return;
  const [actor] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: actorId } });
  if (!actor || (refId(actor.scope) ?? null) === scopeId) return;
  await executeModelAction(mcl, locator, "scflow/update_actor", { id: actorId, scope: scopeId });
}

/**
 * Places actors in a graph (once each); returns the ids of created nodes.
 * `laneId` forces the lane of the new nodes (`null` = no lane); when omitted,
 * each node joins the lane of its actor's scope when the graph has one.
 * Dropping into a lane also gives the actors the scope of that lane,
 * overriding the default scope of their type.
 */
export async function placeActors(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  actorIds: string[],
  position: { x: number; y: number },
  laneId?: string | null,
): Promise<string[]> {
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
  const placed = new Set(nodes.map((n) => refId(n.actor)).filter(Boolean));
  let laneOf = new Map<string, string>();
  if (laneId === undefined) {
    const [actors, lanes] = await Promise.all([
      run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
      run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    ]);
    const actorById = new Map(actors.map((a) => [String(a.id), a]));
    const laneOfScope = new Map(lanes.flatMap((lane) => {
      const scope = refId(lane.scope); return scope ? [[scope, String(lane.id)] as [string, string]] : [];
    }));
    laneOf = new Map(
      actorIds.flatMap((id) => {
        const lane = nearestScopeLane(id, actorById, laneOfScope);
        return lane ? [[id, lane] as [string, string]] : [];
      }),
    );
  }
  const created: string[] = [];
  let i = 0;
  for (const actorId of actorIds) {
    if (placed.has(actorId)) continue;
    const lane = laneId === undefined ? laneOf.get(actorId) : laneId;
    const [node] = await run(mcl, locator, {
      kind: "create",
      schema: "graph.graph_node",
      input: { graph: graphId, kind: "actor", actor: actorId, x: position.x + i * 24, y: position.y + i * 24, ...(lane ? { lane } : {}) },
    });
    if (!node) throw new Error("Actor placement returned no node");
    created.push(String(node.id));
    placed.add(actorId);
    i += 1;
  }
  if (laneId) {
    for (const actorId of actorIds) await syncActorScope(mcl, locator, actorId, laneId);
  }
  return created;
}

/**
 * Moves a node; `laneId` (when passed) also changes its lane, `null` leaves
 * every lane. Moving an actor node into a lane gives its actor the scope of
 * that lane; moving it out of every lane detaches the actor from its scope.
 */
export async function moveNode(mcl: MclAccess, locator: string, nodeId: string, position: { x: number; y: number }, laneId?: string | null) {
  const input: Row = { x: position.x, y: position.y, auto_position: false };
  if (laneId !== undefined) input.lane = laneId;
  await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: nodeId }, input });
  if (laneId !== undefined) {
    const [node] = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { id: nodeId } });
    const actorId = node?.kind === "actor" ? refId(node.actor) : undefined;
    if (actorId) await syncActorScope(mcl, locator, actorId, laneId);
  }
}

/**
 * Sets the body of a node: width/height (0 = automatic) and, as a resize from a
 * corner moves the centre, optionally its position. Presentation only; the
 * node leaves automatic placement like any explicit move.
 */
export async function resizeNode(mcl: MclAccess, locator: string, nodeId: string, box: { x?: number; y?: number; width?: number; height?: number }) {
  const input: Row = {};
  for (const key of ["x", "y", "width", "height"] as const) if (box[key] !== undefined) input[key] = box[key];
  if (box.x !== undefined || box.y !== undefined) input.auto_position = false;
  await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: nodeId }, input });
}

/** Folds or unfolds an actor node in its graph (presentation only). */
export async function setNodeCollapsed(mcl: MclAccess, locator: string, nodeId: string, collapsed: boolean) {
  await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: nodeId }, input: { collapsed } });
}

/** Removes nodes (and their edges) from the graph only; the actors stay. */
export async function removeNodes(mcl: MclAccess, locator: string, nodeIds: string[]) {
  if (nodeIds.length === 0) return;
  const ids = new Set(nodeIds);
  const [edges, nodes, held] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_edge" }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_node" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" }),
  ]);
  // A flow edge stored on a removed held-item box moves to the box's actor node
  // (endpoints are derived anyway); other touching edges are removed.
  const actorOfHeld = new Map(held.map((h) => [String(h.id), refId(h.actor)]));
  const rehome = (nodeId: string, graph: string | undefined): string | undefined => {
    const node = nodes.find((n) => String(n.id) === nodeId);
    if (node?.kind !== "item_at_actor") return undefined;
    const actor = actorOfHeld.get(refId(node.item_at_actor) ?? "");
    const target = nodes.find((n) => n.kind === "actor" && refId(n.actor) === actor && refId(n.graph) === graph && !ids.has(String(n.id)));
    return target ? String(target.id) : undefined;
  };
  const doomed: string[] = [];
  for (const e of edges) {
    const s = refId(e.source) ?? "", t = refId(e.target) ?? "";
    if (!ids.has(s) && !ids.has(t)) continue;
    if (e.kind === "flow") {
      const ns = ids.has(s) ? rehome(s, refId(e.graph)) : s, nt = ids.has(t) ? rehome(t, refId(e.graph)) : t;
      if (ns && nt) { await run(mcl, locator, { kind: "update", schema: "graph.graph_edge", filters: { id: String(e.id) }, input: { source: ns, target: nt } }); continue; }
    }
    doomed.push(String(e.id));
  }
  if (doomed.length) await run(mcl, locator, { kind: "delete", schema: "graph.graph_edge", filters: { or: doomed.map((id) => ({ id })) } });
  await run(mcl, locator, { kind: "delete", schema: "graph.graph_node", filters: { or: nodeIds.map((id) => ({ id })) } });
}

/** Separator of a derived per-item edge view id: `<template record id>~<item id>`. */
const ITEM_EDGE_SEPARATOR = "~";

/** The graph_edge record id behind an edge view id (derived per-item views share their template record). */
export function edgeRecordId(viewId: string): string {
  return viewId.split(ITEM_EDGE_SEPARATOR)[0]!;
}

/**
 * Removes edges from the graph only. A flow is removed from the graph as a
 * whole: every graph_edge of the same flow in the same graph goes too.
 */
export async function removeEdges(mcl: MclAccess, locator: string, edgeIds: string[]) {
  if (edgeIds.length === 0) return;
  const ids = new Set(edgeIds.filter((id) => !isVirtualEdgeId(id)).map(edgeRecordId));
  const all = await run(mcl, locator, { kind: "query", schema: "graph.graph_edge" });
  const flowKeys = new Set(all.filter((e) => ids.has(String(e.id)) && e.kind === "flow" && refId(e.flow)).map((e) => `${refId(e.graph)}|${refId(e.flow)}`));
  const doomed = all.filter((e) => ids.has(String(e.id)) || (e.kind === "flow" && flowKeys.has(`${refId(e.graph)}|${refId(e.flow)}`))).map((e) => String(e.id));
  if (doomed.length) await run(mcl, locator, { kind: "delete", schema: "graph.graph_edge", filters: { or: doomed.map((id) => ({ id })) } });
}

/**
 * Returns the graph_edge record of an edge view, creating the per-item
 * record (a copy of the template's look) the first time a derived item edge
 * is edited, so each item line keeps its own route.
 */
export async function materializeEdge(mcl: MclAccess, locator: string, viewId: string): Promise<string> {
  const [templateId, itemId] = viewId.split(ITEM_EDGE_SEPARATOR);
  if (!itemId) return viewId;
  const [template] = await run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { id: templateId! } });
  if (!template) return templateId!;
  const siblings = await run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: refId(template.graph)!, flow: refId(template.flow)! } });
  const existing = siblings.find((e) => refId(e.item) === itemId);
  if (existing) return String(existing.id);
  const input: Row = { graph: refId(template.graph), kind: "flow", flow: refId(template.flow), item: itemId, source: refId(template.source), target: refId(template.target) };
  for (const key of LOOK_KEYS) if (template[key] !== undefined && template[key] !== null) input[key] = template[key];
  const [created] = await run(mcl, locator, { kind: "create", schema: "graph.graph_edge", input });
  return String(created!.id);
}

const LOOK_KEYS = ["layout_depth", "routing", "color", "line_style", "taxi_turn", "curve_distance"];

/**
 * The graph_edge record of a group or a leg, created on its first edit (route
 * or expand state) with the look it is drawn with. Other views fall back to
 * `materializeEdge`. Writes go through the generated actions of graph_edge.
 */
export async function materializeVisualEdge(mcl: MclAccess, locator: string, graphId: string, view: GraphEdgeView): Promise<string> {
  if (view.kind !== "flow_group" && view.kind !== "route_leg") return materializeEdge(mcl, locator, view.id);
  if (view.recordId) return view.recordId;
  const input: Row = view.kind === "flow_group"
    ? { graph: graphId, kind: "flow_group", source: view.source, target: view.target, domain: view.domain ?? "" }
    : { graph: graphId, kind: "route_leg", source: view.source, target: view.target, route: view.routeId, route_stop: view.routeStopId };
  input.routing = view.routing;
  input.line_style = view.lineStyle;
  input.taxi_turn = view.taxiTurn ?? 0.5;
  input.curve_distance = view.curveDistance ?? 40;
  input.layout_depth = view.depth;
  if (view.color && !view.tagStyleId) input.color = view.color;
  for (const key of Object.keys(input)) if (input[key] === undefined) delete input[key];
  const [created] = await run(mcl, locator, { kind: "create", schema: "graph.graph_edge", input });
  return String(created!.id);
}

/**
 * Expands or collapses a group or a route in one graph: its flows are drawn
 * separately, or as the group or the legs again. A route stores the state on
 * every leg drawn in the graph, so `views` must hold the projected edges.
 */
export async function setEdgeExpanded(mcl: MclAccess, locator: string, graphId: string, view: GraphEdgeView, expanded: boolean, views: GraphEdgeView[]): Promise<void> {
  const targets = view.kind === "route_leg" ? views.filter((v) => v.kind === "route_leg" && v.routeId === view.routeId) : view.kind === "flow_group" ? [view] : [];
  const ids: string[] = [];
  for (const target of targets) ids.push(await materializeVisualEdge(mcl, locator, graphId, target));
  if (view.kind === "route_leg" && !expanded) {
    // Legs hidden by an earlier expand may have records not in `views` any more.
    const records = await run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: graphId } });
    for (const r of records) if (r.kind === "route_leg" && refId(r.route) === view.routeId && !ids.includes(String(r.id))) ids.push(String(r.id));
  }
  if (ids.length) await run(mcl, locator, { kind: "update", schema: "graph.graph_edge", filters: { or: ids.map((id) => ({ id })) }, input: { expanded } });
}

/**
 * A flow carrying an item, created by dropping the item on an edge: between the
 * actors of a grouped edge or of a flow, in their direction, or between the two
 * stops of a leg and on its route. The flow joins the graph between the nodes of
 * the edge. Returns the id of its graph edge, or null when the edge cannot take it.
 */
export async function createFlowOnEdge(mcl: MclAccess, locator: string, graphId: string, view: GraphEdgeView, itemId: string, nodes: GraphNodeView[]): Promise<string | null> {
  const actorOf = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.kind === "actor" ? node.actorId : node?.ownerActorId;
  };
  const [source, destination] = view.kind === "route_leg" && view.stopActors ? view.stopActors : [actorOf(view.source), actorOf(view.target)];
  if (!source || !destination || (view.kind !== "flow_group" && view.kind !== "route_leg" && view.kind !== "flow")) return null;
  const routeId = view.kind === "route_leg" ? view.routeId : view.kind === "flow" ? view.routeId : undefined;
  const flow = await executeModelAction<Row>(mcl, locator, "scflow/create_flow", { source, destination, item: itemId, ...(routeId ? { route: routeId } : {}) });
  const [edge] = await run(mcl, locator, { kind: "create", schema: "graph.graph_edge", input: { graph: graphId, kind: "flow", source: view.source, target: view.target, flow: String(flow.id) } });
  return String(edge!.id);
}

/** The group or leg a view stands for, or that an expanded flow belongs to. */
export function visualEdgeOf(views: GraphEdgeView[], id: string): GraphEdgeView | undefined {
  const view = views.find((v) => v.id === id);
  if (!view) return undefined;
  if (view.kind === "flow_group" || view.kind === "route_leg") return view;
  if (view.groupId) return views.find((v) => v.id === view.groupId);
  if (view.routeId) return views.find((v) => v.kind === "route_leg" && v.routeId === view.routeId);
  return undefined;
}

/**
 * Cascade removal of lanes from their graph only: the lanes, the nodes of
 * the actors of their scopes (and of nested actors), the held-item and
 * transformation nodes inside them, and every edge touching those nodes.
 * Business records (scope, actors, flows, items) stay in the model.
 */
export async function removeLanes(mcl: MclAccess, locator: string, laneIds: string[]) {
  if (laneIds.length === 0) return;
  const laneSet = new Set(laneIds);
  const lanes = (await run(mcl, locator, { kind: "query", schema: "graph.graph_lane" })).filter((l) => laneSet.has(String(l.id)));
  if (!lanes.length) return;
  const graphs = new Set(lanes.map((l) => refId(l.graph)).filter(Boolean));
  const scopes = new Set(lanes.map((l) => refId(l.scope)).filter(Boolean));
  const [actors, held, transformations, nodes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation" }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_node" }),
  ]);
  const actorSet = new Set(actors.filter((a) => scopes.has(refId(a.scope))).map((a) => String(a.id)));
  for (let grew = true; grew;) {
    grew = false;
    for (const a of actors) {
      const id = String(a.id);
      if (!actorSet.has(id) && actorSet.has(refId(a.parent_actor) ?? "")) { actorSet.add(id); grew = true; }
    }
  }
  const heldSet = new Set(held.filter((h) => actorSet.has(refId(h.actor) ?? "")).map((h) => String(h.id)));
  const trSet = new Set(transformations.filter((t) => actorSet.has(refId(t.actor) ?? "")).map((t) => String(t.id)));
  const doomed = nodes.filter((n) => graphs.has(refId(n.graph)) && (
    laneSet.has(refId(n.lane) ?? "") || actorSet.has(refId(n.actor) ?? "")
    || heldSet.has(refId(n.item_at_actor) ?? "") || trSet.has(refId(n.transformation) ?? "")
  )).map((n) => String(n.id));
  await removeNodes(mcl, locator, doomed);
  await run(mcl, locator, { kind: "delete", schema: "graph.graph_lane", filters: { or: laneIds.map((id) => ({ id })) } });
}

export interface GraphEdgeView {
  id: string;
  source: string;
  target: string;
  kind: "flow" | "containment" | "transformation_line" | "transformation" | "conversion" | "flow_group" | "route_leg";
  flowId?: string;
  /** Group or leg: the flows it stands for (a leg: every flow of its route). */
  flowIds?: string[];
  /** Group or collapsed leg: view ids of the flow lines it hides, and their flows (same order). */
  memberIds?: string[];
  memberFlowIds?: string[];
  /** Leg, or a flow drawn because its route is expanded. */
  routeId?: string;
  /** Leg: the stop that ends it. */
  routeStopId?: string;
  /** Leg: the actors of its two stops, in the order of the stops. */
  stopActors?: [string, string];
  /** A flow drawn because its group is expanded: the group's view id. */
  groupId?: string;
  /** Group: domain of its flows ("" without item). */
  domain?: string;
  /** Group or leg: its flows are drawn separately in this graph. */
  expanded?: boolean;
  /** Group or leg of an expanded group or route: kept for selection, not drawn. */
  hidden?: boolean;
  /** Group or leg: its graph_edge record, once created. */
  recordId?: string;
  /** Conversion shown by an item -> item edge inside one actor. */
  conversionId?: string;
  /** Item of a per-item flow edge (one edge per carried item with a visible box). */
  itemId?: string;
  transformationLineId?: string;
  transformationId?: string;
  routing: "taxi" | "straight" | "curved";
  label: string;
  depth: number;
  color?: string;
  lineStyle: "solid" | "dashed" | "dotted";
  bidirectional: boolean;
  taxiTurn?: number;
  curveDistance?: number;
  /** Tag style applied to a flow edge, if any. */
  tagStyleId?: string;
}

/** Actor of a flow endpoint: an actor node, or the holder of an item node. */
function flowActorOf(node: GraphNodeView | undefined): string | undefined {
  if (!node) return undefined;
  if (node.kind === "actor") return node.actorId;
  if (node.kind === "item_at_actor") return node.ownerActorId;
  return undefined;
}

/** What a gesture from `source` to `target` creates; null when refused. */
export type EdgeIntent =
  | { kind: "flow"; source: string; destination: string; item?: string }
  | { kind: "transformation_line"; role: "consumed" | "produced"; transformation: string; heldItem: string }
  | { kind: "conversion"; actor: string; fromItem: string; toItem: string };

export function classifyEdge(nodes: GraphNodeView[], source: string, target: string): EdgeIntent | null {
  if (!source || !target || source === target) return null;
  const from = nodes.find((n) => n.id === source);
  const to = nodes.find((n) => n.id === target);
  if (!from || !to) return null;
  const sameOwner = !!from.ownerActorId && from.ownerActorId === to.ownerActorId;
  if (from.kind === "item_at_actor" && to.kind === "transformation") {
    return sameOwner ? { kind: "transformation_line", role: "consumed", transformation: to.transformationId!, heldItem: from.itemAtActorId! } : null;
  }
  if (from.kind === "transformation" && to.kind === "item_at_actor") {
    return sameOwner ? { kind: "transformation_line", role: "produced", transformation: from.transformationId!, heldItem: to.itemAtActorId! } : null;
  }
  if (from.kind === "item_at_actor" && to.kind === "item_at_actor" && sameOwner) {
    if (!from.itemId || !to.itemId) return null;
    return { kind: "conversion", actor: from.ownerActorId!, fromItem: from.itemId, toItem: to.itemId };
  }
  const a = flowActorOf(from);
  const b = flowActorOf(to);
  if (!a || !b || a === b) return null;
  // A flow moves items without changing them: two different items cannot be linked.
  const items = [...new Set([from.itemId, to.itemId].filter((i): i is string => !!i))];
  if (items.length > 1) return null;
  return items[0] ? { kind: "flow", source: a, destination: b, item: items[0] } : { kind: "flow", source: a, destination: b };
}

async function edgeIntent(mcl: MclAccess, locator: string, graphId: string, source: string, target: string) {
  if (!source || !target || source === target) return null;
  return classifyEdge(await projectNodes(mcl, locator, graphId, "en"), source, target);
}

/** Read-only drop validation: no common domain means no possible flow. */
export async function getEdgeDomains(mcl: MclAccess, locator: string, graphId: string, source: string, target: string): Promise<string[]> {
  const intent = await edgeIntent(mcl, locator, graphId, source, target);
  return intent?.kind === "flow" ? getCommonFlowDomains(mcl, locator, intent) : [];
}

/**
 * The transformation type used for an implicit item -> item transformation:
 * the type of the actor's latest transformation, else the first type by name.
 */
export async function defaultTransformationType(mcl: MclAccess, locator: string, actorId: string): Promise<string | null> {
  const own = await run(mcl, locator, { kind: "query", schema: "scflow.transformation", filters: { actor: actorId } });
  const last = own.length ? refId(own[own.length - 1]!.type) : undefined;
  if (last) return last;
  const types = await run(mcl, locator, { kind: "query", schema: "scflow.transformation_type" });
  types.sort((x, y) => pick(x.name, "en").localeCompare(pick(y.name, "en")));
  return types[0] ? String(types[0].id) : null;
}

/**
 * Creates what the endpoints imply: one flow (when the actors share a domain), a
 * transformation line, or a conversion (item -> item in one actor).
 */
export async function createEdge(mcl: MclAccess, locator: string, graphId: string, source: string, target: string): Promise<string[]> {
  const views = source && target && source !== target ? await projectNodes(mcl, locator, graphId, "en") : [];
  const intent = classifyEdge(views, source, target);
  if (!intent) return [];
  if (intent.kind === "transformation_line") {
    const line = await executeModelAction(mcl, locator, "scflow/connect_transformation_line", {
      transformation: intent.transformation, role: intent.role, held_item: intent.heldItem,
    });
    const [edge] = await run(mcl, locator, {
      kind: "create", schema: "graph.graph_edge",
      input: { graph: graphId, kind: "transformation_line", source, target, transformation_line: String(line.id), routing: "straight" },
    });
    return [String(edge!.id)];
  }
  if (intent.kind === "conversion") {
    // scflow/create_conversion refuses items of different domains (nothing is created).
    const c = await executeModelAction(mcl, locator, "scflow/create_conversion", {
      actor: intent.actor, from_item: intent.fromItem, to_item: intent.toItem,
    });
    const [edge] = await run(mcl, locator, {
      kind: "create", schema: "graph.graph_edge",
      input: { graph: graphId, kind: "conversion", source, target, conversion: String(c.id), routing: "taxi" },
    });
    return [String(edge!.id)];
  }
  const common = await getCommonFlowDomains(mcl, locator, intent);
  if (common.length === 0) return [];
  // Keep the exact nodes of the gesture: an item may have several boxes in one
  // graph, and the projection anchors on the stored box while it stays visible.
  const storedSource = source, storedTarget = target;
  const item = intent.item;
  if (!item) {
    const flow = await executeModelAction<Row>(mcl, locator, "scflow/create_flow", { source: intent.source, destination: intent.destination });
    const [edge] = await run(mcl, locator, {
      kind: "create", schema: "graph.graph_edge",
      input: { graph: graphId, kind: "flow", source: storedSource, target: storedTarget, flow: String(flow.id) },
    });
    return [String(edge!.id)];
  }
  // Item gesture: one new flow carrying the item; create_flow checks domains
  // and the parent/child rule.
  const domain = (await itemDomains(mcl, locator, [item])).get(item);
  if (typeof domain !== "string" || !common.includes(domain)) return [];
  const flow = await executeModelAction<Row>(mcl, locator, "scflow/create_flow", { source: intent.source, destination: intent.destination, item });
  const [edge] = await run(mcl, locator, {
    kind: "create", schema: "graph.graph_edge",
    input: { graph: graphId, kind: "flow", source: storedSource, target: storedTarget, flow: String(flow.id) },
  });
  return [String(edge!.id)];
}

/** Flow domain of each item, through its item type. */
async function itemDomains(mcl: MclAccess, locator: string, itemIds: string[]): Promise<Map<string, unknown>> {
  const [items, types] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
  ]);
  const typeDomain = new Map(types.map((t) => [String(t.id), t.domain]));
  const wanted = new Set(itemIds);
  return new Map(items.filter((i) => wanted.has(String(i.id))).map((i) => [String(i.id), typeDomain.get(refId(i.type) ?? "")]));
}

/**
 * Derived endpoint of a flow edge at one actor: a visible node of an item the
 * flow carries inside that actor, else the actor's node, else the stored node.
 */
export function flowEndpoint(nodes: GraphNodeView[], actorId: string | undefined, carried: Set<string>, stored: string): string {
  if (!actorId) return stored;
  const storedNode = nodes.find((n) => n.id === stored);
  if (storedNode?.kind === "item_at_actor" && storedNode.ownerActorId === actorId && carried.has(storedNode.itemId ?? "")) return stored;
  const item = nodes.find((n) => n.kind === "item_at_actor" && n.ownerActorId === actorId && carried.has(n.itemId ?? ""));
  if (item) return item.id;
  const actor = nodes.find((n) => n.kind === "actor" && n.actorId === actorId);
  return actor ? actor.id : stored;
}

export async function projectEdges(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphEdgeView[]> {
  const [edges, flows, lines, transformations, nodes, tagStyleRows, conversions, items, itemTypes, routes, routeStops] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "scflow.flow" }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation" }),
    projectNodes(mcl, locator, graphId, language),
    optionalGraphRows(mcl, locator, "graph.tag_edge_style"),
    run(mcl, locator, { kind: "query", schema: "scflow.conversion" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.route" }),
    run(mcl, locator, { kind: "query", schema: "scflow.route_stop" }),
  ]);
  const conversionById = new Map(conversions.map((c) => [String(c.id), c]));
  const tagStyles = tagStyleMap(tagStyleRows);
  const flowById = new Map(flows.map((f) => [String(f.id), f]));
  const lineById = new Map(lines.map((l) => [String(l.id), l]));
  const transformationById = new Map(transformations.map((t) => [String(t.id), t]));
  const visibleNodes = new Set(nodes.map((n) => n.id));
  const carriedByFlow = new Map<string, Set<string>>();
  // A flow carries at most one item (flow.item).
  for (const f of flows) {
    const i = refId(f.item);
    if (i) carriedByFlow.set(String(f.id), new Set([i]));
  }
  const modelExists = (e: Row) =>
    e.kind === "transformation_line" ? lineById.has(refId(e.transformation_line) ?? "")
    : e.kind === "transformation" ? transformationById.has(refId(e.transformation) ?? "")
    : e.kind === "conversion" ? conversionById.has(refId(e.conversion) ?? "")
    : e.kind !== "flow" || flowById.has(refId(e.flow) ?? "");
  type Line = { record: Row; id: string; source: string; target: string; itemId?: string };
  const out: Line[] = [];
  const byFlow = new Map<string, Row[]>();
  const groupRecords: Row[] = [];
  for (const e of edges) {
    if (e.kind === "flow_group" || e.kind === "route_leg") { groupRecords.push(e); continue; }
    if (!modelExists(e)) continue;
    const flowId = e.kind === "flow" ? refId(e.flow) : undefined;
    if (flowId) (byFlow.get(flowId) ?? byFlow.set(flowId, []).get(flowId)!).push(e);
    else out.push({ record: e, id: String(e.id), source: refId(e.source) ?? "", target: refId(e.target) ?? "" });
  }
  // A hidden actor (inside a collapsed parent) falls back to its nearest visible ancestor.
  const actorRows = await run(mcl, locator, { kind: "query", schema: "scflow.actor" });
  const parentOfActor = new Map(actorRows.map((a) => [String(a.id), refId(a.parent_actor)]));
  const actorNode = (actorId: string | undefined, stored: string) => {
    const seen = new Set<string>();
    for (let a = actorId; a && !seen.has(a); a = parentOfActor.get(a)) {
      seen.add(a);
      const n = nodes.find((v) => v.kind === "actor" && v.actorId === a);
      if (n) return n.id;
    }
    return stored;
  };
  const itemNode = (actorId: string | undefined, itemId: string, stored: string) => {
    const own = (n: GraphNodeView) => n.kind === "item_at_actor" && n.ownerActorId === actorId && n.itemId === itemId;
    const storedNode = nodes.find((n) => n.id === stored);
    return storedNode && own(storedNode) ? stored : nodes.find(own)?.id;
  };
  // One edge per carried item with a visible box at either end (missing end -> actor);
  // a single actor-to-actor edge only when no carried item is visible.
  for (const [flowId, records] of byFlow) {
    const flow = flowById.get(flowId)!;
    const src = refId(flow.source), dst = refId(flow.destination);
    const generic = records.find((r) => !refId(r.item)) ?? records[0]!;
    const detailed = [...(carriedByFlow.get(flowId) ?? [])].flatMap((itemId) => {
      const record = records.find((r) => refId(r.item) === itemId);
      const base = record ?? generic;
      const s = itemNode(src, itemId, refId(base.source) ?? ""), t = itemNode(dst, itemId, refId(base.target) ?? "");
      if (!s && !t) return [];
      return [{
        record: base, itemId,
        id: record ? String(record.id) : `${base.id}${ITEM_EDGE_SEPARATOR}${itemId}`,
        source: s ?? actorNode(src, refId(base.source) ?? ""), target: t ?? actorNode(dst, refId(base.target) ?? ""),
      }];
    });
    if (detailed.length) out.push(...detailed);
    else out.push({ record: generic, id: String(generic.id), source: actorNode(src, refId(generic.source) ?? ""), target: actorNode(dst, refId(generic.target) ?? "") });
  }
  const drawable = out.filter((l) => visibleNodes.has(l.source) && visibleNodes.has(l.target) && l.source !== l.target);
  // Flows without a route between two nodes become one edge; a route becomes its legs.
  const itemById = new Map(items.map((i) => [String(i.id), i]));
  const domainOfType = new Map(itemTypes.map((t) => [String(t.id), String(t.domain ?? "")]));
  const routeIds = new Set(routes.map((m) => String(m.id)));
  const facts = new Map<string, FlowFacts>(flows.map((f) => {
    const item = itemById.get(refId(f.item) ?? "");
    const routeId = refId(f.route);
    return [String(f.id), {
      routeId: routeId && routeIds.has(routeId) ? routeId : undefined,
      domain: item ? domainOfType.get(refId(item.type) ?? "") ?? "" : "",
      bidirectional: f.bidirectional === true,
      label: item ? pick(item.name, language) : "",
    }];
  }));
  const routeFacts: RouteFacts[] = routes.map((m) => ({
    id: String(m.id),
    label: pick(m.name, language),
    bidirectional: m.bidirectional === true,
    tags: m.tags,
    stops: routeStops.filter((s) => refId(s.route) === String(m.id))
      .sort((a, b) => Number(a.sequence ?? 0) - Number(b.sequence ?? 0))
      .map((s) => ({ id: String(s.id), actorId: refId(s.actor) ?? "" })),
  }));
  const visibleActorNode = (actorId: string) => {
    const id = actorNode(actorId, "");
    return id && visibleNodes.has(id) ? id : undefined;
  };
  const flowLines = drawable.filter((l) => l.record.kind === "flow" && refId(l.record.flow));
  const grouped = groupFlowLines({
    lines: flowLines.map((l) => ({ ...l, flowId: refId(l.record.flow)! })),
    flows: facts,
    routes: routeFacts,
    records: groupRecords,
    actorNode: visibleActorNode,
  });
  const membership = new Map(grouped.lines.map((l) => [l.id, l]));
  const kept = drawable.filter((l) => !flowLines.includes(l) || membership.has(l.id));
  const routeById = new Map(routeFacts.map((m) => [m.id, m]));
  const flowsOfRoute = (routeId: string) => flows.filter((f) => refId(f.route) === routeId).map((f) => String(f.id));
  const looks = (look: Row, tags: unknown) => {
    const tagStyle = tagStyleOf(tags, tagStyles);
    const line = (tagStyle?.line_style as string) || look.line_style;
    return {
      tagStyleId: tagStyle ? String(tagStyle.id) : undefined,
      color: (typeof tagStyle?.color === "string" && tagStyle.color) || (typeof look.color === "string" && look.color) || undefined,
      lineStyle: (line === "dashed" || line === "dotted" ? line : "solid") as GraphEdgeView["lineStyle"],
      routing: (look.routing === "straight" || look.routing === "curved" ? look.routing : "taxi") as GraphEdgeView["routing"],
      taxiTurn: typeof look.taxi_turn === "number" ? Math.min(1, Math.max(0, look.taxi_turn)) : 0.5,
      curveDistance: typeof look.curve_distance === "number" ? look.curve_distance : 40,
    };
  };
  const extra: GraphEdgeView[] = [
    ...grouped.groups.map((g): GraphEdgeView => ({
      ...looks(g.look, undefined),
      id: g.id, source: g.source, target: g.target, kind: "flow_group",
      flowIds: g.flowIds, memberIds: g.memberIds, memberFlowIds: g.memberFlowIds, domain: g.domain, expanded: g.expanded, hidden: g.expanded, recordId: g.recordId,
      label: g.label, depth: g.depth, bidirectional: g.bidirectional,
    })),
    ...grouped.legs.map((l): GraphEdgeView => ({
      ...looks(l.look, routeById.get(l.routeId)?.tags),
      id: l.id, source: l.source, target: l.target, kind: "route_leg",
      routeId: l.routeId, routeStopId: l.routeStopId, stopActors: l.stopActors, memberIds: l.memberIds, memberFlowIds: l.memberFlowIds, flowIds: flowsOfRoute(l.routeId), expanded: l.expanded, hidden: l.expanded, recordId: l.recordId,
      label: l.label, depth: l.depth, bidirectional: l.bidirectional,
    })),
  ];
  return kept.map(({ record: e, id, source, target, itemId }): GraphEdgeView => {
    const flowId = refId(e.flow);
    const flow = flowId ? flowById.get(flowId) : undefined;
    const transformationId = refId(e.transformation);
    const transformation = transformationId ? transformationById.get(transformationId) : undefined;
    const conversionId = e.kind === "conversion" ? refId(e.conversion) : undefined;
    const conversion = conversionId ? conversionById.get(conversionId) : undefined;
    const transformationLineId = refId(e.transformation_line);
    const transformationLine = transformationLineId ? lineById.get(transformationLineId) : undefined;
    // A tag look wins over the per-graph edge look, field by field.
    const entity = e.kind === "conversion" ? conversion : e.kind === "transformation_line" ? transformationLine : e.kind === "transformation" ? transformation : flow;
    const tagStyle = tagStyleOf(entity?.tags, tagStyles);
    const color = (typeof tagStyle?.color === "string" && tagStyle.color) || (typeof e.color === "string" && e.color) || undefined;
    const line = (tagStyle?.line_style as string) || e.line_style;
    return {
      tagStyleId: tagStyle ? String(tagStyle.id) : undefined,
      transformationLineId,
      transformationId,
      conversionId,
      id,
      source,
      target,
      kind: (e.kind as GraphEdgeView["kind"]) ?? "flow",
      flowId,
      itemId,
      label: transformation && !flow ? pick(transformation.name, language) : "",
      depth: typeof e.layout_depth === "number" ? e.layout_depth : 1,
      routing: e.routing === "straight" || e.routing === "curved" ? e.routing : "taxi",
      color,
      lineStyle: line === "dashed" || line === "dotted" ? line : "solid",
      bidirectional: flow?.bidirectional === true,
      // Always send the schema defaults: the shell shows the bend/curve handle
      // only when it receives a concrete position.
      taxiTurn: typeof e.taxi_turn === "number" ? Math.min(1, Math.max(0, e.taxi_turn)) : 0.5,
      curveDistance: typeof e.curve_distance === "number" ? e.curve_distance : 40,
      ...(membership.get(id)?.groupId ? { groupId: membership.get(id)!.groupId } : {}),
      ...(membership.get(id)?.routeId ? { routeId: membership.get(id)!.routeId } : {}),
    };
  }).concat(extra);
}

export interface NodeStyle {
  color: string;
  icon: string;
  iconVariant: "outline" | "silhouette";
  shape: "none" | "round-rectangle" | "rectangle" | "ellipse" | "diamond" | "hexagon";
  labelPosition: "inside" | "above" | "below";
}

export const DEFAULT_NODE_STYLE: NodeStyle = {
  color: "#3b82f6",
  icon: "",
  iconVariant: "outline",
  shape: "round-rectangle",
  labelPosition: "inside",
};

/** First tag of `tags` that has a style; the array order resolves conflicts. */
export function tagStyleOf(tags: unknown, styles: Map<string, Row>): Row | undefined {
  if (!Array.isArray(tags)) return undefined;
  for (const tag of tags) {
    const style = styles.get(String(tag));
    if (style) return style;
  }
  return undefined;
}

/** Tag styles keyed by tag; the first style of a duplicated tag wins. */
function tagStyleMap(rows: Row[]): Map<string, Row> {
  const map = new Map<string, Row>();
  for (const row of rows) {
    const tag = typeof row.tag === "string" ? row.tag : "";
    if (tag && !map.has(tag)) map.set(tag, row);
  }
  return map;
}

/** The style values of a row: under the namespace on a type or a scope, flat on a tag style. */
function styleFields(row: Row): Row {
  return row.graph && typeof row.graph === "object" ? (row.graph as Row) : row;
}

/** Flat style fields of a type row (actor, item or transformation type), with per-kind defaults. */
function toStyle(source: Row | undefined, d: NodeStyle = DEFAULT_NODE_STYLE, sparseOverride = false): NodeStyle {
  if (!source) return d;
  const row = styleFields(source);
  return {
    color: (row.color as string) || d.color,
    icon: typeof row.icon === "string" && (!sparseOverride || row.icon !== "") ? row.icon : d.icon,
    iconVariant: (row.icon_variant as NodeStyle["iconVariant"]) || d.iconVariant,
    shape: (row.shape as NodeStyle["shape"]) || d.shape,
    labelPosition: (row.label_position as NodeStyle["labelPosition"]) || d.labelPosition,
  };
}

export interface GraphNodeView {
  id: string;
  kind: "actor" | "item_at_actor" | "transformation";
  /** Actor shown by an actor node. */
  actorId?: string;
  /** Holder of an item or transformation node; parent actor of a nested actor node. */
  ownerActorId?: string;
  itemAtActorId?: string;
  /** Item held by an item_at_actor node. */
  itemId?: string;
  transformationId?: string;
  /** Actor node whose content is hidden in this graph. */
  collapsed?: boolean;
  /** Actor node with content in this graph: shows the open/close button. */
  collapsible?: boolean;
  /** Number of graph nodes hidden by a collapsed actor (all descendants). */
  hiddenCount?: number;
  /** Containing node: derived from the model owner, one level only. */
  parentId?: string;
  label: string;
  style: NodeStyle;
  /** Actor type or item type of the node (legend sections). */
  typeId?: string;
  /** Tag style applied to the node, if any. */
  tagStyleId?: string;
  x: number;
  y: number;
  /** Declared body size in graph units; absent = automatic. */
  width?: number;
  height?: number;
  laneId?: string;
}

export const ITEM_NODE_STYLE: NodeStyle = { color: "#64748b", icon: "", iconVariant: "outline", shape: "rectangle", labelPosition: "inside" };
export const TRANSFORMATION_NODE_STYLE: NodeStyle = { color: "#f59e0b", icon: "", iconVariant: "outline", shape: "ellipse", labelPosition: "inside" };
/** Palette tile of a mode or a route: they have no look of their own. */
export const ROUTE_NODE_STYLE: NodeStyle = { color: "#0ea5e9", icon: "", iconVariant: "outline", shape: "hexagon", labelPosition: "inside" };

/**
 * Nodes of a graph with labels resolved in `language`. An actor is open when
 * the graph shows a node of its content (child actor, held item,
 * transformation); its content nodes get it as `parentId`. One level only: a
 * nested actor shows no content, so nodes that would nest deeper are hidden.
 * Item and transformation nodes are hidden when their actor has no root node.
 */
export async function projectNodes(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphNodeView[]> {
  const [nodes, actors, types, held, items, transformations, itemTypes, transformationTypes, tagStyleRows] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation_type" }),
    optionalGraphRows(mcl, locator, "graph.tag_node_style"),
  ]);
  const tagStyles = tagStyleMap(tagStyleRows);
  const byId = new Map(actors.map((a) => [String(a.id), a]));
  const laneRows = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  const laneOfScope = new Map(laneRows.flatMap((lane) => {
    const scope = refId(lane.scope); return scope ? [[scope, String(lane.id)] as [string, string]] : [];
  }));
  const styleByType = new Map(types.map((t) => [String(t.id), t]));
  const heldById = new Map(held.map((h) => [String(h.id), h]));
  const itemById = new Map(items.map((i) => [String(i.id), i]));
  const transformationById = new Map(transformations.map((t) => [String(t.id), t]));
  const itemTypeById = new Map(itemTypes.map((t) => [String(t.id), t]));
  const transformationTypeById = new Map(transformationTypes.map((t) => [String(t.id), t]));
  // Core clears optional references when an actor is deleted. Hide these
  // orphan presentation records without writing during a background read,
  // so undo restores the original node and its position in every graph.
  const live = nodes.filter((n) =>
    n.kind === "item_at_actor" ? heldById.has(refId(n.item_at_actor) ?? "")
    : n.kind === "transformation" ? transformationById.has(refId(n.transformation) ?? "")
    : byId.has(refId(n.actor) ?? ""));
  const nodeOfActor = new Map<string, string>();
  for (const n of live) if ((n.kind ?? "actor") === "actor") nodeOfActor.set(refId(n.actor)!, String(n.id));
  const parentActorOf = (actorId: string) => refId(byId.get(actorId)?.parent_actor);
  const collapsedActors = new Set(live.filter((n) => (n.kind ?? "actor") === "actor" && n.collapsed === true).map((n) => refId(n.actor)!));
  /** Actor node shown inside its parent's box. */
  const nested = (actorId: string) => {
    const parent = parentActorOf(actorId);
    return !!parent && nodeOfActor.has(parent);
  };
  // Direct content of each actor in this graph (sub-actor, item and transformation nodes).
  const ownerOfNode = (n: Row): string | undefined => {
    const kind = n.kind ?? "actor";
    if (kind === "actor") return parentActorOf(refId(n.actor)!);
    const content = kind === "item_at_actor" ? heldById.get(refId(n.item_at_actor)!) : transformationById.get(refId(n.transformation)!);
    return refId(content?.actor);
  };
  const contentCount = new Map<string, number>();
  const childActors = new Map<string, string[]>();
  for (const n of live) {
    const owner = ownerOfNode(n);
    if (!owner || !nodeOfActor.has(owner)) continue;
    contentCount.set(owner, (contentCount.get(owner) ?? 0) + 1);
    if ((n.kind ?? "actor") === "actor") childActors.set(owner, [...(childActors.get(owner) ?? []), refId(n.actor)!]);
  }
  const descendants = (actorId: string, seen = new Set<string>()): number => {
    if (seen.has(actorId)) return 0;
    seen.add(actorId);
    return (contentCount.get(actorId) ?? 0) + (childActors.get(actorId) ?? []).reduce((sum, c) => sum + descendants(c, seen), 0);
  };
  const views: GraphNodeView[] = [];
  for (const n of live) {
    const kind = (n.kind as GraphNodeView["kind"]) ?? "actor";
    const base = {
      id: String(n.id), kind, x: Number(n.x ?? 0), y: Number(n.y ?? 0),
      width: Number(n.width) > 0 ? Number(n.width) : undefined, height: Number(n.height) > 0 ? Number(n.height) : undefined,
    };
    if (kind === "actor") {
      const actorId = refId(n.actor)!;
      const actor = byId.get(actorId)!;
      const owner = parentActorOf(actorId);
      let parentId: string | undefined;
      if (owner && nodeOfActor.has(owner)) {
        if (nested(owner) || collapsedActors.has(owner)) continue; // second level or collapsed parent
        parentId = nodeOfActor.get(owner);
      }
      const typeId = refId(actor.type);
      const tagStyle = tagStyleOf(actor.tags, tagStyles);
      const style = toStyle(tagStyle, toStyle(typeId ? styleByType.get(typeId) : undefined), true);
      views.push({ ...base, actorId, ownerActorId: parentId ? owner : undefined, parentId, label: pick(actor.name, language), style, typeId, tagStyleId: tagStyle ? String(tagStyle.id) : undefined, laneId: parentId ? undefined : nearestScopeLane(actorId, byId, laneOfScope), collapsed: n.collapsed === true || undefined,
        collapsible: contentCount.has(actorId) || undefined,
        hiddenCount: n.collapsed === true && contentCount.has(actorId) ? descendants(actorId) : undefined });
      continue;
    }
    const content = kind === "item_at_actor" ? heldById.get(refId(n.item_at_actor)!)! : transformationById.get(refId(n.transformation)!)!;
    const owner = refId(content.actor);
    const parentId = owner ? nodeOfActor.get(owner) : undefined;
    if (!owner || !parentId || nested(owner) || collapsedActors.has(owner)) continue;
    const item = kind === "item_at_actor" ? itemById.get(refId(content.item) ?? "") : undefined;
    const label = item ? pick(item.name, language) : kind === "item_at_actor" ? "" : pick(content.name, language);
    const tagStyle = item ? tagStyleOf(item.tags, tagStyles) : undefined;
    const typeStyle = kind === "item_at_actor"
      ? toStyle(itemTypeById.get(refId(item?.type) ?? ""), ITEM_NODE_STYLE)
      : toStyle(transformationTypeById.get(refId(content.type) ?? ""), TRANSFORMATION_NODE_STYLE);
    const style = toStyle(tagStyle, typeStyle, true);
    views.push({
      ...base, ownerActorId: owner, parentId, label,
      itemAtActorId: kind === "item_at_actor" ? String(content.id) : undefined,
      itemId: item ? String(item.id) : undefined,
      transformationId: kind === "transformation" ? String(content.id) : undefined,
      style,
      typeId: item ? refId(item.type) : undefined,
      tagStyleId: tagStyle ? String(tagStyle.id) : undefined,
    });
  }
  return views;
}

/** Creates one actor per type (named after the type, numbered if taken) and places each in the graph. */
export async function createActorsFromTypes(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  typeIds: string[],
  position: { x: number; y: number },
  laneId?: string | null,
): Promise<string[]> {
  const actorIds: string[] = [];
  for (const typeId of typeIds) {
    const [type] = await run(mcl, locator, { kind: "query", schema: "scflow.actor_type", filters: { id: typeId } });
    if (!type) continue;
    const scopeId = laneId ? await scopeOfLane(mcl, locator, laneId) : refId(type.default_scope);
    const key = scopeId ? `scope:${scopeId}` : "";
    const name = await uniqueNameOf(mcl, locator, "scflow.actor", type, "Actor", (row) => actorScopeKey(row) === key);
    // scflow-core applies the type's default_scope; placeActors overrides it
    // with the lane's scope when the drop targets a lane.
    const actor = await executeModelAction(mcl, locator, "scflow/create_actor", { name: name, type: typeId });
    actorIds.push(String(actor.id));
  }
  await placeActors(mcl, locator, graphId, actorIds, position, laneId);
  return actorIds;
}

export interface LaneStyle {
  color: string;
}

export const DEFAULT_LANE_STYLE: LaneStyle = { color: "#64748b" };

function toLaneStyle(source: Row | undefined): LaneStyle {
  if (!source) return DEFAULT_LANE_STYLE;
  const row = styleFields(source);
  return {
    color: (row.color as string) || DEFAULT_LANE_STYLE.color,
  };
}

export interface GraphLaneView {
  id: string;
  scopeId?: string;
  title: string;
  color: string;
  group?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * One lane per scope in the graph: creates the missing lanes (placed right of
 * the existing ones) and prunes the lanes whose scope is gone.
 */
export async function ensureLanes(mcl: MclAccess, locator: string, graphId: string): Promise<Row[]> {
  const [scopes, lanes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
  ]);
  const scopeIds = new Set(scopes.map((s) => String(s.id)));
  const orphans = lanes.filter((l) => !refId(l.scope) || !scopeIds.has(refId(l.scope)!));
  if (orphans.length) {
    await run(mcl, locator, { kind: "delete", schema: "graph.graph_lane", filters: { or: orphans.map((l) => ({ id: String(l.id) })) } });
  }
  const kept = lanes.filter((l) => !orphans.includes(l));
  const laned = new Set(kept.map((l) => refId(l.scope)).filter(Boolean));
  const missing = scopes.filter((s) => !laned.has(String(s.id)));
  if (!missing.length) return kept;
  const right = kept.length ? Math.max(...kept.map((l) => Number(l.x) + Number(l.width))) + LANE_GAP : 0;
  const created = await run(mcl, locator, {
    kind: "create",
    schema: "graph.graph_lane",
    input: missing.map((s, i) => ({ graph: graphId, scope: String(s.id), x: right + i * (DEFAULT_LANE_WIDTH + LANE_GAP), y: 0, width: DEFAULT_LANE_WIDTH, height: DEFAULT_LANE_HEIGHT })),
  });
  return [...kept, ...created];
}

/** The lanes of a graph whose scope exists; drawing them writes nothing. */
async function liveLanes(mcl: MclAccess, locator: string, graphId: string): Promise<Row[]> {
  const [scopes, lanes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
  ]);
  const scopeIds = new Set(scopes.map((s) => String(s.id)));
  return lanes.filter((l) => refId(l.scope) && scopeIds.has(refId(l.scope)!));
}

/** Deletes the lanes of a graph whose scope is gone; returns the kept lanes. A gesture calls it, never a view. */
export async function pruneLanes(mcl: MclAccess, locator: string, graphId: string): Promise<Row[]> {
  const kept = await liveLanes(mcl, locator, graphId);
  const all = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  const orphans = all.filter((l) => !kept.some((k) => k.id === l.id));
  if (orphans.length) {
    await run(mcl, locator, { kind: "delete", schema: "graph.graph_lane", filters: { or: orphans.map((l) => ({ id: String(l.id) })) } });
  }
  return kept;
}

/**
 * Adds a lane for each dropped scope not yet in the graph (arranged horizontally from
 * `position`), then puts the lane-less nodes of that scope's actors into it.
 * Returns the ids of the created lanes.
 */
export async function addScopeLanes(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  scopeIds: string[],
  position: { x: number; y: number },
): Promise<string[]> {
  const lanes = await pruneLanes(mcl, locator, graphId);
  const laned = new Set(lanes.map((l) => refId(l.scope)).filter(Boolean));
  const scopes = new Set((await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).map((s) => String(s.id)));
  const missing = [...new Set(scopeIds)].filter((id) => scopes.has(id) && !laned.has(id));
  if (!missing.length) return [];
  const created = await run(mcl, locator, {
    kind: "create",
    schema: "graph.graph_lane",
    input: missing.map((scope, i) => ({ graph: graphId, scope, x: position.x + i * (DEFAULT_LANE_WIDTH + LANE_GAP), y: position.y, width: DEFAULT_LANE_WIDTH, height: DEFAULT_LANE_HEIGHT })),
  });
  const [actors, nodes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
  ]);
  const actorById = new Map(actors.map((a) => [String(a.id), a]));
  const allLaneOfScope = new Map([...lanes, ...created].flatMap((lane) => {
    const scope = refId(lane.scope); return scope ? [[scope, String(lane.id)] as [string, string]] : [];
  }));
  for (const n of nodes) {
    const lane = nearestScopeLane(refId(n.actor) ?? "", actorById, allLaneOfScope);
    if (lane) await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(n.id) }, input: { lane } });
  }
  return created.map((l) => String(l.id));
}

/** Lanes of a graph (only the scopes dropped into it), titled and styled from their scope. */
export async function projectLanes(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphLaneView[]> {
  const lanes = await liveLanes(mcl, locator, graphId);
  const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
  const byId = new Map(scopes.map((s) => [String(s.id), s]));
  return lanes.map((l) => {
    const scopeId = refId(l.scope);
    const scope = scopeId ? byId.get(scopeId) : undefined;
    const style = toLaneStyle(scope);
    return {
      id: String(l.id),
      scopeId,
      title: pick(l.label, language) || (scope ? pick(scope.name, language) : ""),
      color: style.color,
      group: laneGroupOf(scope).group || undefined,
      x: Number(l.x ?? 0),
      y: Number(l.y ?? 0),
      width: Number(l.width ?? DEFAULT_LANE_WIDTH),
      height: Number(l.height ?? 200),
    };
  });
}

export interface LaneGeometry {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Persists lane geometries coming from the shell's lane move/resize layouts. */
export async function applyLaneGeometries(mcl: MclAccess, locator: string, lanes: LaneGeometry[]) {
  for (const l of lanes) {
    await run(mcl, locator, {
      kind: "update",
      schema: "graph.graph_lane",
      filters: { id: l.id },
      input: { x: l.x, y: l.y, width: l.width, height: l.height },
    });
  }
}

/** Writes the group of a lane's scope (shared by every lane of that scope). */
export async function setLaneGroup(mcl: MclAccess, locator: string, laneId: string, groupId: string | null) {
  const [lane] = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { id: laneId } });
  const scopeId = refId(lane?.scope);
  if (!scopeId) return;
  // The group has its own action; the lane geometry is the gesture's, so it is not arranged.
  await executeModelAction(mcl, locator, "graph/set_lane_group", { id: scopeId, group: groupId ?? "", arrange: false });
}

export interface PaletteNodeView {
  id: string;
  label: string;
  style: NodeStyle;
  /** Multilingual display name (`{ [language]: text }`), for the palette catalog. */
  names: Record<string, string>;
  /** Flow domains of the type; undefined = not filtered by domain. */
  domains?: string[];
  x: number;
  y: number;
}

/**
 * Palette domain filter: a type with domains shows when one of them is
 * checked; a type without domains (transformations, scopes) always shows.
 */
export function filterPaletteByDomains<T extends { domains?: string[] }>(nodes: T[], checked: readonly string[]): T[] {
  const active = new Set(checked);
  return nodes.filter((n) => !n.domains || n.domains.some((d) => active.has(d)));
}

/** Actor types laid out on a fixed grid (not persisted), sorted by label. */
export async function projectActorTypePalette(
  mcl: MclAccess,
  locator: string,
  language: string,
  grid: { columns: number; cell: number } = { columns: 2, cell: 110 },
): Promise<PaletteNodeView[]> {
  const types = await run(mcl, locator, { kind: "query", schema: "scflow.actor_type" });
  return types
    .map((t) => ({ id: String(t.id), label: pick(t.name, language) || String(t.name ?? t.id), names: namesOf(t.name), domains: Array.isArray(t.domains) ? (t.domains as string[]) : [], style: toStyle(t) }))
    .sort((a, b) => a.label.localeCompare(b.label, language))
    .map((t, i) => ({ ...t, x: (i % grid.columns) * grid.cell, y: Math.floor(i / grid.columns) * grid.cell }));
}

/** Scopes as palette tiles (lane colour), sorted by label; never domain-filtered. */
export async function projectScopePalette(mcl: MclAccess, locator: string, language: string): Promise<PaletteNodeView[]> {
  const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
  return scopes
    .map((s) => ({
      id: String(s.id),
      label: pick(s.name, language) || "",
      names: namesOf(s.name),
      style: { ...DEFAULT_NODE_STYLE, color: toLaneStyle(s).color, shape: "rectangle" } as NodeStyle,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, language))
    .map((s) => ({ ...s, x: 0, y: 0 }));
}

/** Scope id of a graph lane (lane header click → scope selection). */
export async function scopeOfLane(mcl: MclAccess, locator: string, laneId: string): Promise<string | undefined> {
  const [lane] = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { id: laneId } });
  return refId(lane?.scope);
}

/** Ids of scopes, actors, flows and held items before a batch edit (e.g. an AI script). */
export interface ModelSnapshot {
  scopes: Set<string>;
  actors: Set<string>;
  flows: Set<string>;
  heldItems: Set<string>;
  conversions: Set<string>;
  transformations: Set<string>;
}

export async function snapshotModel(mcl: MclAccess, locator: string): Promise<ModelSnapshot> {
  const ids = async (schema: string) => new Set((await run(mcl, locator, { kind: "query", schema: `scflow.${schema}` })).map((r) => String(r.id)));
  return { scopes: await ids("scope"), actors: await ids("actor"), flows: await ids("flow"), heldItems: await ids("item_at_actor"), conversions: await ids("conversion"), transformations: await ids("transformation") };
}

/**
 * Actors created since `before` without a scope get the default_scope of their
 * type (what scflow-core's createActor does), so script-created actors follow
 * the same rule. Returns the ids of the updated actors.
 */
export async function applyDefaultScopes(mcl: MclAccess, locator: string, before: ModelSnapshot): Promise<string[]> {
  const fresh = (await run(mcl, locator, { kind: "query", schema: "scflow.actor" })).filter((a) => !before.actors.has(String(a.id)) && !refId(a.scope));
  if (!fresh.length) return [];
  const types = new Map((await run(mcl, locator, { kind: "query", schema: "scflow.actor_type" })).map((t) => [String(t.id), refId(t.default_scope)]));
  const updated: string[] = [];
  for (const a of fresh) {
    const scope = types.get(refId(a.type) ?? "");
    if (!scope) continue;
    await executeModelAction(mcl, locator, "scflow/update_actor", { id: String(a.id), scope });
    updated.push(String(a.id));
  }
  return updated;
}

/**
 * Shows newly created entities in the active graph. Actor bands follow the
 * complete visible flow topology and graph direction, including incremental
 * actions. Only automatically placed actors are rearranged; explicit moves opt
 * out. Lanes grow and move right as necessary; items remain inside actors.
 */
export async function addCreatedToGraph(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  before: ModelSnapshot,
  grid = { cell: 120, padding: 50 },
): Promise<{ nodes: string[]; edges: string[] }> {
  const allActors = await run(mcl, locator, { kind: "query", schema: "scflow.actor" });
  const context = await graphPaletteContext(mcl, locator, graphId);
  const actors = allActors.filter((a) => !before.actors.has(String(a.id)) && (!context || context.actors.has(String(a.id))));
  const allFlows = await run(mcl, locator, { kind: "query", schema: "scflow.flow" });
  const flows = allFlows.filter((f) => !before.flows.has(String(f.id)));
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
  let lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  const placed = new Set(nodes.map((n) => refId(n.actor)).filter(Boolean));
  // Existing actors at either end of a new flow join this graph too, so a
  // second graph (e.g. information flows) shows the flow between them.
  const endpointIds = new Set(flows.flatMap((f) => [refId(f.source), refId(f.destination)]).filter((id): id is string => !!id));
  const endpoints = allActors.filter((a) => endpointIds.has(String(a.id)) && before.actors.has(String(a.id)) && (!context || context.actors.has(String(a.id))));
  const fresh = [...actors, ...endpoints].filter((a) => !placed.has(String(a.id)));
  const endpointScopes = new Set(endpoints.filter((a) => !placed.has(String(a.id))).map((a) => refId(a.scope)).filter((id): id is string => !!id));
  const allScopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
  const wanted = allScopes.filter((s) => (!before.scopes.has(String(s.id)) || endpointScopes.has(String(s.id))) && (!context || context.scopes.has(String(s.id))));
  // New lanes follow the flow between their scopes: upstream first, which is on the side the graph flows from.
  const direction = await graphDirection(mcl, locator, graphId);
  const scopeOfActor = (id: string | undefined): string | undefined => {
    for (let seen = new Set<string>(); id && !seen.has(id); id = refId(allActors.find((a) => String(a.id) === id)?.parent_actor)) {
      seen.add(id);
      const scope = refId(allActors.find((a) => String(a.id) === id)?.scope);
      if (scope) return scope;
    }
    return undefined;
  };
  const scopeLinks = allFlows.flatMap((f) => {
    const source = scopeOfActor(refId(f.source)), target = scopeOfActor(refId(f.destination));
    return source && target && source !== target ? [{ source, target }] : [];
  });
  const wantedIds = new Set(wanted.map((s) => String(s.id)));
  const alongFlow = scopesAlongFlow(allScopes.map((s) => String(s.id)), scopeLinks).filter((id) => wantedIds.has(id));
  if (direction === "right-to-left") alongFlow.reverse();
  const scopes = alongFlow.map((id) => wanted.find((s) => String(s.id) === id)!);
  const laneY = lanes.length ? Math.min(...lanes.map((l) => Number(l.y))) : 0;
  let nextLaneX = Math.max(0, ...lanes.map((l) => Number(l.x) + Number(l.width) + LANE_GAP), ...nodes.map((n) => Number(n.x) + grid.cell + grid.padding));
  for (const scope of scopes) {
    const scopeId = String(scope.id);
    if (lanes.some((l) => refId(l.scope) === scopeId)) continue;
    await addScopeLanes(mcl, locator, graphId, [scopeId], { x: nextLaneX, y: laneY });
    nextLaneX += DEFAULT_LANE_WIDTH + LANE_GAP;
  }
  if (scopes.length) lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  const actorById = new Map(allActors.map((a) => [String(a.id), a]));
  const laneIds = new Map(lanes.flatMap((lane) => {
    const scope = refId(lane.scope); return scope ? [[scope, String(lane.id)] as [string, string]] : [];
  }));
  const bottom = lanes.length ? Math.max(...lanes.map((l) => Number(l.y) + Number(l.height))) : null;
  let freeY = bottom !== null ? bottom + grid.padding : 0;
  const columnX = nodes.length ? Math.max(...nodes.map((n) => Number(n.x))) + grid.cell : grid.padding;
  const inputs = fresh.map((a) => {
    const lane = nearestScopeLane(String(a.id), actorById, laneIds);
    const y = freeY;
    freeY += grid.cell;
    return { graph: graphId, kind: "actor", actor: String(a.id), x: columnX, y, ...(lane ? { lane } : {}), auto_position: true };
  });
  const createdNodes = inputs.length ? await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: inputs }) : [];
  const currentNodes = [...nodes, ...createdNodes];
  // Translating an actor also translates its displayed content, preserving offsets.
  const translateNode = async (node: Row, x: number, y: number) => {
    const dx = x - Number(node.x), dy = y - Number(node.y);
    if (!dx && !dy) return;
    const actorId = refId(node.actor);
    const views = actorId ? await projectNodes(mcl, locator, graphId, "en") : [];
    const descendants = new Set<string>([String(node.id)]);
    for (let changed = true; changed;) {
      changed = false;
      for (const view of views) if (view.parentId && descendants.has(view.parentId) && !descendants.has(view.id)) { descendants.add(view.id); changed = true; }
    }
    for (const member of currentNodes.filter((n) => descendants.has(String(n.id)))) {
      member.x = Number(member.x) + dx; member.y = Number(member.y) + dy;
      await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: member.id }, input: { x: member.x, y: member.y } });
    }
  };
  for (const lane of lanes) {
    const members = currentNodes.filter((n) => n.kind === "actor" && refId(n.lane) === String(lane.id));
    const ids = members.flatMap((n) => { const id = refId(n.actor); return id ? [id] : []; });
    const levels = actorLevels(ids, allFlows.map((f) => ({ source: refId(f.source) ?? "", target: refId(f.destination) ?? "" })));
    const maxLevel = Math.max(0, ...levels.values());
    const width = Math.max(Number(lane.width), DEFAULT_LANE_WIDTH, grid.padding * 2 + (maxLevel + 1) * grid.cell);
    const occupied = members.filter((n) => !n.auto_position).map((n) => ({ x: Number(n.x), y: Number(n.y) }));
    const counts = new Map<number, number>();
    for (const node of members.filter((n) => n.auto_position)) {
      const level = levels.get(refId(node.actor) ?? "") ?? 0;
      const x = Number(lane.x) + (direction === "right-to-left" ? width - grid.padding - grid.cell - level * grid.cell : grid.padding + level * grid.cell);
      let row = counts.get(level) ?? 0;
      let y = Number(lane.y) + grid.padding + row * grid.cell;
      while (occupied.some((p) => Math.abs(p.x - x) < grid.cell && Math.abs(p.y - y) < grid.cell)) { row++; y = Number(lane.y) + grid.padding + row * grid.cell; }
      counts.set(level, row + 1);
      occupied.push({ x, y });
      await translateNode(node, x, y);
    }
    lane.width = Math.max(width, ...members.map((n) => Number(n.x) - Number(lane.x) + grid.cell + grid.padding));
    lane.height = Math.max(Number(lane.height), DEFAULT_LANE_HEIGHT, ...members.map((n) => Number(n.y) - Number(lane.y) + grid.cell + grid.padding));
    await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: lane.id }, input: { width: lane.width, height: lane.height } });
  }
  // Keep existing gaps where possible; only shift lanes that would overlap.
  const sorted = [...lanes].sort((a, b) => Number(a.x) - Number(b.x));
  for (let i = 0; i < sorted.length; i++) {
    const lane = sorted[i];
    if (!lane) continue;
    let x = Number(lane.x);
    for (const previous of sorted.slice(0, i)) {
      const overlapY = Number(lane.y) < Number(previous.y) + Number(previous.height) && Number(previous.y) < Number(lane.y) + Number(lane.height);
      if (overlapY && x < Number(previous.x) + Number(previous.width) + LANE_GAP) x = Number(previous.x) + Number(previous.width) + LANE_GAP;
    }
    const dx = x - Number(lane.x);
    if (!dx) continue;
    lane.x = x;
    await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: lane.id }, input: { x } });
    const moving = new Set(currentNodes.filter((n) => refId(n.lane) === String(lane.id)).map((n) => String(n.id)));
    const views = await projectNodes(mcl, locator, graphId, "en");
    for (let changed = true; changed;) {
      changed = false;
      for (const view of views) if (view.parentId && moving.has(view.parentId) && !moving.has(view.id)) { moving.add(view.id); changed = true; }
    }
    for (const node of currentNodes.filter((n) => moving.has(String(n.id)))) {
      node.x = Number(node.x) + dx;
      await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: node.id }, input: { x: node.x } });
    }
  }
  // Actors outside every lane are placed by the levels of their flows, as in a lane, below the lanes.
  const loose = currentNodes.filter((n) => n.kind === "actor" && !refId(n.lane));
  const looseAuto = loose.filter((n) => n.auto_position);
  if (looseAuto.length) {
    const fresh = new Set(createdNodes.map((n) => String(n.id)));
    const settled = looseAuto.filter((n) => !fresh.has(String(n.id)));
    const belowLanes = lanes.length ? Math.max(...lanes.map((l) => Number(l.y) + Number(l.height))) + grid.padding : grid.padding;
    const originX = settled.length ? Math.min(...settled.map((n) => Number(n.x))) : grid.padding;
    const originY = Math.max(belowLanes, settled.length ? Math.min(...settled.map((n) => Number(n.y))) : 0);
    // Nodes moved by hand count in the levels and pull their successors away from them.
    const actorOf = (n: Row) => refId(n.actor) ?? "";
    const levels = actorLevels(loose.map(actorOf).filter(Boolean), allFlows.map((f) => ({ source: refId(f.source) ?? "", target: refId(f.destination) ?? "" })));
    const levelOf = (n: Row) => levels.get(actorOf(n)) ?? 0;
    const maxLevel = Math.max(0, ...looseAuto.map(levelOf));
    const occupied = loose.filter((n) => !n.auto_position).map((n) => ({ x: Number(n.x), y: Number(n.y) }));
    const known = new Map<string, number>(loose.filter((n) => !n.auto_position).map((n) => [actorOf(n), Number(n.x)]));
    const leftToRight = direction !== "right-to-left";
    const counts = new Map<number, number>();
    for (const node of [...looseAuto].sort((a, b) => levelOf(a) - levelOf(b))) {
      const level = levelOf(node);
      let x = originX + (leftToRight ? level : maxLevel - level) * grid.cell;
      for (const f of allFlows) {
        const from = refId(f.source) ?? "";
        if (refId(f.destination) !== actorOf(node) || !known.has(from) || (levels.get(from) ?? 0) >= level) continue;
        const at = known.get(from)!;
        x = leftToRight ? Math.max(x, at + grid.cell) : Math.min(x, at - grid.cell);
      }
      let row = counts.get(level) ?? 0;
      let y = originY + row * grid.cell;
      while (occupied.some((p) => Math.abs(p.x - x) < grid.cell && Math.abs(p.y - y) < grid.cell)) { row++; y = originY + row * grid.cell; }
      counts.set(level, row + 1);
      occupied.push({ x, y });
      known.set(actorOf(node), x);
      await translateNode(node, x, y);
    }
  }
  const nodeOf = new Map<string, string>();
  for (const n of [...nodes, ...createdNodes]) if (n.kind === "actor" && refId(n.actor)) nodeOf.set(refId(n.actor)!, String(n.id));
  const edged = new Set((await run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: graphId } })).map((e) => refId(e.flow)));
  const edgeInputs = flows.flatMap((f) => {
    const source = nodeOf.get(refId(f.source) ?? "");
    const target = nodeOf.get(refId(f.destination) ?? "");
    return source && target && !edged.has(String(f.id)) ? [{ graph: graphId, kind: "flow", source, target, flow: String(f.id) }] : [];
  });
  const edges = edgeInputs.length ? await run(mcl, locator, { kind: "create", schema: "graph.graph_edge", input: edgeInputs }) : [];
  const heldItems = (await run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" })).filter((h) => !before.heldItems.has(String(h.id)));
  const contentNodes: string[] = [];
  if (heldItems.length) {
    const views = await projectNodes(mcl, locator, graphId, "en");
    const containers = new Map(views.filter((n) => n.kind === "actor" && !n.parentId).map((n) => [n.actorId, n]));
    const occupied = new Map<string, number>();
    for (const view of views) {
      if (view.parentId) occupied.set(view.parentId, (occupied.get(view.parentId) ?? 0) + 1);
    }
    const shown = new Set(nodes.map((n) => refId(n.item_at_actor)));
    // A holding created only because a new flow carries the item to or from a
    // leaf actor stays hidden: the flow edge reaches the actor itself. Actors
    // with child actors show it, as do explicit holdings.
    const hasChildren = new Set(allActors.map((a) => refId(a.parent_actor)).filter(Boolean));
    const flowInduced = new Set(flows.flatMap((f) => {
      const item = refId(f.item);
      return item ? [`${refId(f.source)}|${item}`, `${refId(f.destination)}|${item}`] : [];
    }));
    for (const held of heldItems) {
      const id = String(held.id);
      const owner = refId(held.actor) ?? "";
      if (!hasChildren.has(owner) && flowInduced.has(`${owner}|${refId(held.item)}`)) continue;
      const container = containers.get(owner);
      if (!container || shown.has(id)) continue;
      const offset = occupied.get(container.id) ?? 0;
      contentNodes.push(...await placeContent(mcl, locator, graphId, "item_at_actor", [id], {
        x: container.x + grid.padding + offset * grid.cell,
        y: container.y + grid.padding,
      }));
      occupied.set(container.id, offset + 1);
      shown.add(id);
    }
  }
  // New transformations are shown inside their actor, as held items are.
  const newTransformations = (await run(mcl, locator, { kind: "query", schema: "scflow.transformation" })).filter((t) => !before.transformations?.has(String(t.id)));
  if (newTransformations.length) {
    const views = await projectNodes(mcl, locator, graphId, "en");
    const containers = new Map(views.filter((n) => n.kind === "actor" && !n.parentId).map((n) => [n.actorId, n]));
    const occupied = new Map<string, number>();
    for (const view of views) if (view.parentId) occupied.set(view.parentId, (occupied.get(view.parentId) ?? 0) + 1);
    for (const transformation of newTransformations) {
      const container = containers.get(refId(transformation.actor) ?? "");
      if (!container) continue;
      const offset = occupied.get(container.id) ?? 0;
      const placedNodes = await placeContent(mcl, locator, graphId, "transformation", [String(transformation.id)], {
        x: container.x + grid.padding + offset * grid.cell,
        y: container.y + grid.padding,
      });
      if (placedNodes.length) occupied.set(container.id, offset + 1);
      contentNodes.push(...placedNodes);
    }
  }
  // New conversions: draw them between the item boxes of their actor, placing missing boxes.
  const conversions = (await run(mcl, locator, { kind: "query", schema: "scflow.conversion" })).filter((c) => !before.conversions?.has(String(c.id)));
  const conversionEdges: string[] = [];
  if (conversions.length) {
    const held = await run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" });
    const drawn = new Set((await run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: graphId } })).map((e) => refId(e.conversion)).filter(Boolean));
    const heldOf = (actor: string, item: string) => held.find((h) => refId(h.actor) === actor && refId(h.item) === item);
    for (const c of conversions) {
      if (drawn.has(String(c.id))) continue;
      const actor = refId(c.actor);
      const ends: string[] = [];
      for (const item of [refId(c.from_item), refId(c.to_item)]) {
        const h = actor && item ? heldOf(actor, item) : undefined;
        if (!h) break;
        const views = await projectNodes(mcl, locator, graphId, "en");
        const node = views.find((v) => v.kind === "item_at_actor" && v.itemAtActorId === String(h.id));
        const container = views.find((v) => v.kind === "actor" && v.actorId === actor && !v.parentId);
        if (!node && container) {
          const offset = views.filter((v) => v.parentId === container.id).length;
          const [id] = await placeContent(mcl, locator, graphId, "item_at_actor", [String(h.id)], {
            x: container.x + grid.padding + offset * grid.cell,
            y: container.y + grid.padding,
          });
          if (id) { contentNodes.push(id); ends.push(id); continue; }
        }
        if (node) ends.push(node.id);
      }
      if (ends.length !== 2) continue;
      const [e] = await run(mcl, locator, { kind: "create", schema: "graph.graph_edge", input: { graph: graphId, kind: "conversion", source: ends[0], target: ends[1], conversion: String(c.id), routing: "taxi" } });
      if (e) conversionEdges.push(String(e.id));
    }
  }
  return { nodes: [...createdNodes.map((n) => String(n.id)), ...contentNodes], edges: [...edges.map((e) => String(e.id)), ...conversionEdges] };
}

// ---- containers: drops onto an actor create its content --------------------

export interface Container {
  nodeId: string;
  actorId: string;
}

/**
 * The actor that receives a drop on `targetNodeId`: the node's actor, the
 * holder of an item/transformation node, and the parent of a nested actor
 * (one level of nesting per graph). Null when nothing is under the drop.
 */
export async function resolveContainer(mcl: MclAccess, locator: string, graphId: string, targetNodeId?: string | null): Promise<Container | null> {
  if (!targetNodeId) return null;
  const nodes = await projectNodes(mcl, locator, graphId, "en");
  let node = nodes.find((n) => n.id === targetNodeId);
  if (node?.parentId) node = nodes.find((n) => n.id === node!.parentId);
  return node?.kind === "actor" && node.actorId ? { nodeId: node.id, actorId: node.actorId } : null;
}

async function ancestorsOf(mcl: MclAccess, locator: string, actorId: string): Promise<Set<string>> {
  const actors = await run(mcl, locator, { kind: "query", schema: "scflow.actor" });
  const parent = new Map(actors.map((a) => [String(a.id), refId(a.parent_actor)]));
  const seen = new Set<string>();
  for (let id: string | undefined = actorId; id && !seen.has(id); id = parent.get(id)) seen.add(id);
  return seen;
}

/** Makes actors children of `parentActorId` (null: top level); refuses cycles. Returns the changed ids. */
export async function setParentActor(mcl: MclAccess, locator: string, actorIds: string[], parentActorId: string | null): Promise<string[]> {
  const ancestors = parentActorId ? await ancestorsOf(mcl, locator, parentActorId) : new Set<string>();
  const changed: string[] = [];
  for (const id of actorIds) {
    if (ancestors.has(id)) continue;
    await executeModelAction(mcl, locator, "scflow/update_actor", { id: id, parent_actor: parentActorId });
    changed.push(id);
  }
  return changed;
}

/**
 * The name of an actor's sibling group (its `name_scope`): the first of its
 * parent actor and its scope that is set, so two actors of one parent, or of
 * one scope when they have no parent, cannot share a name.
 */
function actorScopeKey(row: { parent_actor?: unknown; scope?: unknown }): string {
  const parent = refId(row.parent_actor);
  if (parent) return `parent:${parent}`;
  const scope = refId(row.scope);
  return scope ? `scope:${scope}` : "";
}

/**
 * The type's name for a new entity, suffixed " 2", " 3"... while a sibling of
 * that schema already has it. `sameScope` keeps the rows that share the name
 * scope of the new entity (every row by default): names are unique among them,
 * and the same name under another parent is fine.
 */
async function uniqueNameOf(mcl: MclAccess, locator: string, schema: string, type: Row | undefined, fallback: string, sameScope: (row: Row) => boolean = () => true): Promise<string> {
  const base = pick(type?.name, "en") || fallback;
  const taken = new Set<string>();
  for (const row of await run(mcl, locator, { kind: "query", schema })) {
    if (sameScope(row) && typeof row.name === "string") taken.add(row.name.trim());
  }
  let n = 1;
  while (taken.has(n === 1 ? base : `${base} ${n}`)) n++;
  return n === 1 ? base : `${base} ${n}`;
}

/** Drop of actor types on an actor: new child actors, shown in its box. */
export async function createChildActorsFromTypes(mcl: MclAccess, locator: string, graphId: string, typeIds: string[], container: Container, position: { x: number; y: number }, placement?: { laneId?: string | null }): Promise<string[]> {
  const actorIds: string[] = [];
  for (const typeId of typeIds) {
    const [type] = await run(mcl, locator, { kind: "query", schema: "scflow.actor_type", filters: { id: typeId } });
    if (!type) continue;
    const actor = await executeModelAction(mcl, locator, "scflow/create_actor", { name: await uniqueNameOf(mcl, locator, "scflow.actor", type, "Actor", (row) => refId(row.parent_actor) === container.actorId), type: typeId, parent_actor: container.actorId });
    actorIds.push(String(actor.id));
  }
  await placeActors(mcl, locator, graphId, actorIds, position, placement ? placement.laneId : null);
  return actorIds;
}

/** Drop of existing actors on an actor: they become its children and are shown in its box. */
export async function adoptActors(mcl: MclAccess, locator: string, graphId: string, actorIds: string[], container: Container, position: { x: number; y: number }): Promise<string[]> {
  const changed = await setParentActor(mcl, locator, actorIds.filter((id) => id !== container.actorId), container.actorId);
  await placeActors(mcl, locator, graphId, changed, position, null);
  return changed;
}

/**
 * Shows content nodes in an actor box. Held items may be shown several times
 * (`repeat`: each drop adds a node for the same item_at_actor, e.g. an input
 * and an output instance); otherwise already shown ids are skipped.
 */
async function placeContent(mcl: MclAccess, locator: string, graphId: string, kind: "item_at_actor" | "transformation", ids: string[], position: { x: number; y: number }, repeat = false): Promise<string[]> {
  const nodes = repeat ? [] : await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
  const placed = new Set(nodes.map((n) => refId(n[kind])).filter(Boolean));
  const inputs = ids.filter((id) => !placed.has(id)).map((id, i) => ({ graph: graphId, kind, [kind]: id, x: position.x + i * 24, y: position.y + i * 24 }));
  if (!inputs.length) return [];
  return (await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: inputs })).map((n) => String(n.id));
}

/**
 * Drop of items and item types on an actor: each item is held there (an
 * item type first creates an item named after it) and shown in its box.
 * Returns the item_at_actor ids.
 */
export async function addItemsToActor(mcl: MclAccess, locator: string, graphId: string, input: { itemIds?: string[]; itemTypeIds?: string[] }, container: Container, position: { x: number; y: number }): Promise<string[]> {
  const itemIds = [...(input.itemIds ?? [])];
  for (const typeId of input.itemTypeIds ?? []) {
    const [type] = await run(mcl, locator, { kind: "query", schema: "scflow.item_type", filters: { id: typeId } });
    if (!type) continue;
    const item = await executeModelAction(mcl, locator, "scflow/create_item", { name: await uniqueNameOf(mcl, locator, "scflow.item", type, "Item"), type: typeId });
    itemIds.push(String(item.id));
  }
  const heldIds: string[] = [];
  for (const itemId of itemIds) {
    const held = await executeModelAction(mcl, locator, "scflow/hold_item", { actor: container.actorId, item: itemId });
    heldIds.push(String(held.id));
  }
  await placeContent(mcl, locator, graphId, "item_at_actor", heldIds, position, true);
  return heldIds;
}

/** Drop of transformation types on an actor: one transformation each, named after the type, shown in its box. */
export async function addTransformationsFromTypes(mcl: MclAccess, locator: string, graphId: string, typeIds: string[], container: Container, position: { x: number; y: number }): Promise<string[]> {
  const ids: string[] = [];
  for (const typeId of typeIds) {
    const [type] = await run(mcl, locator, { kind: "query", schema: "scflow.transformation_type", filters: { id: typeId } });
    if (!type) continue;
    const t = await executeModelAction(mcl, locator, "scflow/create_transformation", { name: await uniqueNameOf(mcl, locator, "scflow.transformation", type, "Transformation", (row) => refId(row.actor) === container.actorId), type: typeId, actor: container.actorId });
    ids.push(String(t.id));
  }
  await placeContent(mcl, locator, graphId, "transformation", ids, position);
  return ids;
}

/**
 * Shift-drag of an actor node into or out of a box: changes the parent actor
 * (null = top level). Item and transformation nodes stay with their actor.
 */
export async function reparentNode(mcl: MclAccess, locator: string, graphId: string, nodeId: string, parentNodeId: string | null): Promise<boolean> {
  const nodes = await projectNodes(mcl, locator, graphId, "en");
  const node = nodes.find((n) => n.id === nodeId);
  if (node?.kind !== "actor" || !node.actorId) return false;
  const container = parentNodeId ? await resolveContainer(mcl, locator, graphId, parentNodeId) : null;
  if (parentNodeId && !container) return false;
  const target = container?.actorId ?? null;
  if ((node.ownerActorId ?? null) === target && node.parentId === container?.nodeId) return false;
  return (await setParentActor(mcl, locator, [node.actorId], target)).length > 0;
}

export interface TypePaletteSectionLabels {
  actor: string;
  item: string;
  transformation: string;
}

const PALETTE_HEADER_STYLE: NodeStyle = {
  color: "transparent",
  icon: "",
  iconVariant: "outline",
  shape: "none",
  labelPosition: "inside",
};

/**
 * All type palettes merged in one list: a non-draggable header per section,
 * then the types on a fixed grid. Node ids carry their schema
 * (`actor_type/<id>`) so a single transfer kind can export every section.
 * Empty sections are skipped.
 */
export async function projectMergedTypePalette(
  mcl: MclAccess,
  locator: string,
  language: string,
  labels: TypePaletteSectionLabels,
  grid: { columns: number; cell: number; header: number } = { columns: 2, cell: 110, header: 36 },
): Promise<PaletteNodeView[]> {
  const sections: Array<{ schema: "actor_type" | "item_type" | "transformation_type"; label: string }> = [
    { schema: "actor_type", label: labels.actor },
    { schema: "item_type", label: labels.item },
    { schema: "transformation_type", label: labels.transformation },
  ];
  const nodes: PaletteNodeView[] = [];
  let y = 0;
  for (const section of sections) {
    const defaults =
      section.schema === "item_type" ? ITEM_NODE_STYLE : section.schema === "transformation_type" ? TRANSFORMATION_NODE_STYLE : DEFAULT_NODE_STYLE;
    const types = await run(mcl, locator, { kind: "query", schema: `scflow.${section.schema}` });
    const sorted = types
      .map((t) => ({ id: `${section.schema}/${String(t.id)}`, label: pick(t.name, language) || String(t.name ?? t.id), names: namesOf(t.name), style: toStyle(t, defaults) }))
      .sort((a, b) => a.label.localeCompare(b.label, language));
    if (!sorted.length) continue;
    nodes.push({ id: `header/${section.schema}`, label: section.label, names: {}, style: PALETTE_HEADER_STYLE, x: 0, y });
    y += grid.header;
    sorted.forEach((t, i) => nodes.push({ ...t, x: (i % grid.columns) * grid.cell, y: y + Math.floor(i / grid.columns) * grid.cell }));
    y += Math.ceil(sorted.length / grid.columns) * grid.cell;
  }
  return nodes;
}

export interface EntityPaletteSectionView {
  /** Section id: `<type schema>/<type id>`, stable across refreshes. */
  id: string;
  /** Entity schema of the items: "actor", "item" or "route". */
  schema: "actor" | "item" | "route";
  /** Type name in the requested language, shown as the section title. */
  title: string;
  items: PaletteNodeView[];
}

/**
 * Entities grouped in one section per type: item types first, then actor
 * types, sections and their items sorted by label. Look = type look
 * overridden by the first styled tag; domains come from the type so the
 * shared domain filter applies. Never filtered by graph presence: an item can
 * be held by several actors. Types without entities keep their section.
 */
export async function projectEntityPaletteSections(mcl: MclAccess, locator: string, language: string): Promise<EntityPaletteSectionView[]> {
  // A tile shows the reference of its entity: the qualified name when two share the short one.
  const references = await namedReferences(mcl, locator, nameScopesOf([SCFLOW_MODULE as never]));
  const [actors, items, actorTypes, itemTypes, tagRows, routes, modes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
    optionalGraphRows(mcl, locator, "graph.tag_node_style"),
    run(mcl, locator, { kind: "query", schema: "scflow.route" }),
    run(mcl, locator, { kind: "query", schema: "scflow.mode" }),
  ]);
  const tagStyles = tagStyleMap(tagRows);
  const group = (schema: "actor" | "item" | "route", typeSchema: string, rows: Row[], types: Row[], defaults: NodeStyle): EntityPaletteSectionView[] => {
    const typeById = new Map(types.map((t) => [String(t.id), t]));
    const itemsByType = new Map<string, PaletteNodeView[]>();
    for (const r of rows) {
      const typeId = refId(schema === "route" ? r.mode : r.type) ?? "";
      const type = typeById.get(typeId);
      const domains = schema === "actor"
        ? (Array.isArray(type?.domains) ? (type!.domains as string[]) : [])
        : (type?.domain ? [String(type.domain)] : []);
      const node: PaletteNodeView = {
        id: String(r.id),
        label: references.get(String(r.id))?.reference ?? pick(r.name, language),
        names: namesOf(r.name),
        domains,
        style: toStyle(tagStyleOf(r.tags, tagStyles), toStyle(type, defaults), true),
        x: 0,
        y: 0,
      };
      const list = itemsByType.get(typeId);
      if (list) list.push(node);
      else itemsByType.set(typeId, [node]);
    }
    return types
      .map((t) => {
        const typeId = String(t.id);
        return {
          id: `${typeSchema}/${typeId}`,
          schema,
          title: pick(t.name, language) || String(t.name ?? typeId),
          items: (itemsByType.get(typeId) ?? []).sort((a, b) => a.label.localeCompare(b.label, language)),
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title, language));
  };
  return [
    ...group("item", "item_type", items, itemTypes, ITEM_NODE_STYLE),
    ...group("actor", "actor_type", actors, actorTypes, DEFAULT_NODE_STYLE),
    ...group("route", "mode", routes, modes, ROUTE_NODE_STYLE),
  ];
}

/** Item or transformation types on a fixed grid, sorted by label. */
export async function projectTypePalette(
  mcl: MclAccess,
  locator: string,
  schema: "item_type" | "transformation_type" | "mode",
  language: string,
  grid: { columns: number; cell: number } = { columns: 2, cell: 110 },
): Promise<PaletteNodeView[]> {
  const defaults = schema === "item_type" ? ITEM_NODE_STYLE : schema === "mode" ? ROUTE_NODE_STYLE : TRANSFORMATION_NODE_STYLE;
  const types = await run(mcl, locator, { kind: "query", schema: `scflow.${schema}` });
  return types
    .map((t) => ({ id: String(t.id), label: pick(t.name, language) || String(t.id), names: namesOf(t.name), domains: schema !== "transformation_type" ? (t.domain ? [String(t.domain)] : []) : undefined, style: toStyle(t, defaults) }))
    .sort((a, b) => a.label.localeCompare(b.label, language))
    .map((t, i) => ({ ...t, x: (i % grid.columns) * grid.cell, y: Math.floor(i / grid.columns) * grid.cell }));
}

const PALETTE_TYPE_NAMES: Record<"actor_type" | "item_type" | "transformation_type" | "scope" | "mode", Record<string, string>> = {
  mode: { en: "Mode", fr: "Mode" },
  actor_type: { en: "Actor", fr: "Acteur" },
  item_type: { en: "Item", fr: "Item" },
  transformation_type: { en: "Transformation", fr: "Transformation" },
  scope: { en: "Scope", fr: "Scope" },
};

/**
 * Create a type from the palette "+" button, named after its kind in the
 * current language ("Actor", then "Actor 2", ... when the name is taken).
 * Actor and item types need a flow domain: "physical" until the user changes it.
 */
export async function createTypeFromPalette(
  mcl: MclAccess,
  locator: string,
  schema: "actor_type" | "item_type" | "transformation_type" | "scope" | "mode",
  language: string,
  /** Domain of a new item or mode; "physical" when omitted. */
  domain = "physical",
): Promise<string> {
  // Domain actions require a non-empty name; the palette selects it for editing.
  const base = PALETTE_TYPE_NAMES[schema][language] ?? PALETTE_TYPE_NAMES[schema].en!;
  const taken = new Set((await run(mcl, locator, { kind: "query", schema: `scflow.${schema}` })).map((t) => pick(t.name, language)));
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base} ${i}`;
  const created = await executeModelAction(mcl, locator, `scflow/create_${schema}`, {
    name: { [language]: name }, ...(schema === "item_type" || schema === "mode" ? { domain } : {}),
  });
  return String(created.id);
}

export type TagStyleSchema = "tag_node_style" | "tag_edge_style";

/**
 * Tag styles as palette tiles, sorted by label (legend label, else tag).
 * Node styles show their own look over the default; flow styles show a
 * plain tile in their colour. Never domain-filtered.
 */
export async function projectTagStylePalette(mcl: MclAccess, locator: string, schema: TagStyleSchema, language: string): Promise<PaletteNodeView[]> {
  const rows = await optionalGraphRows(mcl, locator, `graph.${schema}`);
  const set = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return rows
    .map((r) => {
      const style: NodeStyle = schema === "tag_node_style"
        ? {
          color: set(r.color) ?? DEFAULT_NODE_STYLE.color,
          icon: set(r.icon) ?? "tag",
          iconVariant: (set(r.icon_variant) as NodeStyle["iconVariant"]) ?? DEFAULT_NODE_STYLE.iconVariant,
          shape: (set(r.shape) as NodeStyle["shape"]) ?? "round-rectangle",
          labelPosition: DEFAULT_NODE_STYLE.labelPosition,
        }
        : { ...DEFAULT_NODE_STYLE, color: set(r.color) ?? "#64748b", icon: "tag", shape: "none" };
      return { id: String(r.id), label: pick(r.name, language) || String(r.tag ?? ""), names: namesOf(r.name), style };
    })
    .sort((a, b) => a.label.localeCompare(b.label, language))
    .map((t) => ({ ...t, x: 0, y: 0 }));
}

/** Create a tag style from the palette "+": a unique placeholder tag, then edited in Properties. */
export async function createTagStyleFromPalette(mcl: MclAccess, locator: string, schema: TagStyleSchema, language: string): Promise<string> {
  const existing = new Set((await run(mcl, locator, { kind: "query", schema: `graph.${schema}` })).map((r) => String(r.tag ?? "")));
  let tag = "new-tag";
  for (let i = 2; existing.has(tag); i++) tag = `new-tag-${i}`;
  const [created] = await run(mcl, locator, { kind: "create", schema: `graph.${schema}`, input: { tag, name: { [language]: tag } } });
  return String(created!.id);
}

/** Deletes tag styles (presentation only, no business cascade). */
export async function deleteTagStyles(mcl: MclAccess, locator: string, schema: TagStyleSchema, ids: string[]): Promise<void> {
  if (ids.length) await run(mcl, locator, { kind: "delete", schema: `graph.${schema}`, filters: { or: ids.map((id) => ({ id })) } });
}

// ---- notes shown in a graph ------------------------------------------------

export type AnnotationTarget = { type: "node" | "edge" | "lane"; id: string };

export interface GraphAnnotationView {
  id: string;
  noteId: string;
  text: string;
  target: AnnotationTarget;
  offset: { x: number; y: number };
  width: number;
  align: "left" | "center" | "right";
}

/**
 * Graph element showing an entity: the node of an actor, held item or
 * transformation, the flow or conversion edge of a flow or conversion, the lane
 * of a scope. Null when the graph does not show it.
 */
export async function graphTargetOf(mcl: MclAccess, locator: string, graphId: string, entityId: string): Promise<AnnotationTarget | null> {
  const nodes = await projectNodes(mcl, locator, graphId, "en");
  const node = nodes.find((n) => (n.kind === "actor" && n.actorId === entityId) || n.itemAtActorId === entityId || n.transformationId === entityId);
  if (node) return { type: "node", id: node.id };
  const edges = await projectEdges(mcl, locator, graphId, "en");
  const edge = edges.find((e) => (e.kind === "flow" && e.flowId === entityId) || (e.kind === "conversion" && e.conversionId === entityId));
  if (edge) return { type: "edge", id: edge.id };
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  const lane = lanes.find((l) => refId(l.scope) === entityId);
  return lane ? { type: "lane", id: String(lane.id) } : null;
}

/** Annotations of a graph; those whose note or target is gone are hidden, nothing is written. */
export async function projectAnnotations(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphAnnotationView[]> {
  const [annotations, notes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "scflow.note" }),
  ]);
  if (annotations.length === 0) return [];
  const noteById = new Map(notes.map((n) => [String(n.id), n]));
  const views: GraphAnnotationView[] = [];
  for (const a of annotations) {
    const noteId = refId(a.note);
    const note = noteId ? noteById.get(noteId) : undefined;
    const entity = note ? refId(note.annotated) : undefined;
    if (!noteId || !note || !entity) continue;
    const target = await graphTargetOf(mcl, locator, graphId, entity);
    if (!target) continue;
    views.push({
      id: String(a.id), noteId, text: pick(note.content, language), target,
      offset: { x: Number(a.x ?? 40), y: Number(a.y ?? -60) }, width: Number(a.width ?? 220),
      align: a.align === "center" || a.align === "right" ? a.align : "left",
    });
  }
  return views;
}

/** Ids of the notes displayed in a graph. */
export async function shownNotes(mcl: MclAccess, locator: string, graphId: string): Promise<Set<string>> {
  const rows = await run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { graph: graphId } });
  return new Set(rows.map((r) => refId(r.note)).filter((id): id is string => !!id));
}

/** Notes displayed in a graph with their text alignment. */
export async function shownNoteAligns(mcl: MclAccess, locator: string, graphId: string): Promise<Map<string, "left" | "center" | "right">> {
  const rows = await run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { graph: graphId } });
  return new Map(rows.flatMap((r) => {
    const note = refId(r.note);
    return note ? [[note, r.align === "center" || r.align === "right" ? r.align : "left"] as [string, "left" | "center" | "right"]] : [];
  }));
}

/** Sets the text alignment of the callout of a note in a graph. */
export async function alignNote(mcl: MclAccess, locator: string, graphId: string, noteId: string, align: "left" | "center" | "right"): Promise<void> {
  const rows = await run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { graph: graphId } });
  const row = rows.find((r) => refId(r.note) === noteId);
  if (row) await setAnnotationAlign(mcl, locator, String(row.id), align);
}

/** Displays a note in a graph (once); returns the annotation id. */
export async function showNote(mcl: MclAccess, locator: string, graphId: string, noteId: string): Promise<string> {
  const rows = await run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { graph: graphId } });
  const existing = rows.find((r) => refId(r.note) === noteId);
  if (existing) return String(existing.id);
  const [created] = await run(mcl, locator, { kind: "create", schema: "graph.graph_annotation", input: { graph: graphId, note: noteId } });
  return String(created!.id);
}

/** Removes a note from a graph; the note stays. */
export async function hideNote(mcl: MclAccess, locator: string, graphId: string, noteId: string): Promise<void> {
  const rows = await run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { graph: graphId } });
  const ids = rows.filter((r) => refId(r.note) === noteId).map((r) => String(r.id));
  if (ids.length) await run(mcl, locator, { kind: "delete", schema: "graph.graph_annotation", filters: { or: ids.map((id) => ({ id })) } });
}

export async function setAnnotationAlign(mcl: MclAccess, locator: string, annotationId: string, align: "left" | "center" | "right"): Promise<void> {
  await run(mcl, locator, { kind: "update", schema: "graph.graph_annotation", filters: { id: annotationId }, input: { align } });
}

export async function moveAnnotation(mcl: MclAccess, locator: string, annotationId: string, offset: { x: number; y: number }): Promise<void> {
  await run(mcl, locator, { kind: "update", schema: "graph.graph_annotation", filters: { id: annotationId }, input: { x: offset.x, y: offset.y } });
}

export { GRAPH_CODE, GRAPH_MODULE } from "./actions";

export interface GraphLegendItemView {
  id: string;
  label: string;
  kind: "node" | "edge";
  shape?: NodeStyle["shape"];
  icon?: { name: string; variant: NodeStyle["iconVariant"] };
  color?: string;
  lineStyle?: GraphEdgeView["lineStyle"];
}

export interface GraphLegendSectionView {
  id: string;
  title: string;
  items: GraphLegendItemView[];
}

/**
 * Legend of a graph: one section per actor type or item type with at least
 * one tag-styled node in the graph (named after the type, e.g. "Customer"),
 * then separate edge sections for flows, conversions and transformation lines.
 * Sections appear only when a shown entity has a tag style. Each item is one
 * tag style with the resolved look of a node or edge using it.
 */
export function buildLegend(
  nodes: GraphNodeView[],
  edges: GraphEdgeView[],
  typeNames: Map<string, string>,
  tagStyles: Map<string, Row>,
  language: string,
  flowsTitle = "Flows",
  conversionsTitle = "Conversions",
  transformationLinesTitle = "Transformation lines",
): GraphLegendSectionView[] {
  const labelOf = (style: Row | undefined) => style ? pick(style.name, language) || String(style.tag ?? "") : "";
  const sections = new Map<string, GraphLegendSectionView>();
  for (const node of nodes) {
    if (!node.tagStyleId || !node.typeId) continue;
    let section = sections.get(node.typeId);
    if (!section) sections.set(node.typeId, section = { id: `type:${node.typeId}`, title: typeNames.get(node.typeId) || node.typeId, items: [] });
    const id = `${node.typeId}:${node.tagStyleId}`;
    if (section.items.some((i) => i.id === id)) continue;
    section.items.push({ id, label: labelOf(tagStyles.get(node.tagStyleId)), kind: "node", shape: node.style.shape, icon: node.style.icon ? { name: node.style.icon, variant: node.style.iconVariant } : undefined, color: node.style.color });
  }
  const result = [...sections.values()].sort((a, b) => a.title.localeCompare(b.title));
  for (const [kind, sectionId, title] of [
    ["flow", "flows", flowsTitle],
    ["conversion", "conversions", conversionsTitle],
    ["transformation_line", "transformation_lines", transformationLinesTitle],
  ] as const) {
    const items: GraphLegendItemView[] = [];
    for (const edge of edges) {
      if (edge.kind !== kind || !edge.tagStyleId) continue;
      const id = `${kind}:${edge.tagStyleId}`;
      if (items.some((item) => item.id === id)) continue;
      items.push({ id, label: labelOf(tagStyles.get(edge.tagStyleId)), kind: "edge", color: edge.color, lineStyle: edge.lineStyle });
    }
    if (items.length) result.push({ id: sectionId, title, items });
  }
  for (const section of result) section.items.sort((a, b) => a.label.localeCompare(b.label));
  return result;
}

/** Legend sections of a graph from its projected nodes and edges. */
export async function projectLegend(
  mcl: MclAccess,
  locator: string,
  nodes: GraphNodeView[],
  edges: GraphEdgeView[],
  language: string,
  flowsTitle?: string,
  conversionsTitle?: string,
  transformationLinesTitle?: string,
): Promise<GraphLegendSectionView[]> {
  if (!nodes.some((n) => n.tagStyleId) && !edges.some((e) => e.tagStyleId)) return [];
  const [actorTypes, itemTypes, nodeStyles, edgeStyles] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
    optionalGraphRows(mcl, locator, "graph.tag_node_style"),
    optionalGraphRows(mcl, locator, "graph.tag_edge_style"),
  ]);
  const typeNames = new Map([...actorTypes, ...itemTypes].map((t) => [String(t.id), pick(t.name, language)]));
  const styles = new Map([...nodeStyles, ...edgeStyles].map((s) => [String(s.id), s]));
  return buildLegend(nodes, edges, typeNames, styles, language, flowsTitle, conversionsTitle, transformationLinesTitle);
}

/** Save the taxi bend of one graph edge (per graph), clamped to 0..1. */
export async function setEdgeTaxiTurn(mcl: MclAccess, locator: string, edgeId: string, taxiTurn: number): Promise<void> {
  if (!Number.isFinite(taxiTurn)) return;
  const value = Math.min(1, Math.max(0, taxiTurn));
  await run(mcl, locator, { kind: "update", schema: "graph.graph_edge", filters: { id: edgeId }, input: { taxi_turn: value } });
}

/** Save the signed bend (graph px) of one curved graph edge (per graph). */
export async function setEdgeCurveDistance(mcl: MclAccess, locator: string, edgeId: string, curveDistance: number): Promise<void> {
  if (!Number.isFinite(curveDistance)) return;
  await run(mcl, locator, { kind: "update", schema: "graph.graph_edge", filters: { id: edgeId }, input: { curve_distance: curveDistance } });
}
export { addRouteStops, createRouteFromGroup, createRouteThroughActors, edgeFlowRows, inspectRoute, routeName, setFlowsRoute, type EdgeFlowRow } from "./routes";
export { targetsFromGraph, targetsFromSelection, impactLines, inspectDelete, deleteTargets, type DeleteTarget, type DeleteSchema, type GraphDeleteImpact } from "./delete";
