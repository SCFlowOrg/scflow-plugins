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
import { applyLaneMoves, laneGroupOf, settleLanes, type LaneBox } from "./laneGroups";
export { arrangeLaneGroups, settleLaneGeometry, arrangeGroupedLanes, nameGroupsOfGesture, reindexGroupsByPosition, type LaneBox } from "./laneGroups";
import schemasYaml from "./module.yaml";
export { SCFLOW_MODULE } from "./scflowModule";
import { graphPaletteContext, nearestScopeLane, nodeLanes } from "./context";
import { conversionViewId, flowViewId, lineViewId } from "./edgeGroups";
export { conversionViewId, flowViewId, groupFlows, groupViewId, legViewId, lineViewId, namesLabel, type DrawnFlow, type EdgeGrouping, type FlowGroup, type GroupKey, type RouteFacts, type RouteLeg } from "./edgeGroups";
import { projectEdges, typeLook, type EdgeLineStyle, type GraphEdgeView } from "./edges";
export { defaultRoutings, type DefaultRouting, type RoutingEdge, type RoutingNode } from "./routing";
export { projectEdges, ensureEdgeRecord, shapeEdge, resetEdges, recordOfView, geometryOf, typeLook, GEOMETRY_FIELDS, type EdgeGeometry, type EdgeLineStyle, type EdgeLook, type EdgeRouting, type GeometryInput, type GraphEdgeKind, type GraphEdgeView } from "./edges";
export { layoutDepth, type DepthInput, type FlowTypeDirection, type LayoutCorrection } from "./depth";
import { graphGridOf, snapPoint, snapSize } from "./grid";
import { baseScopeOf, containerOf, interiorOf, isLaneScope, laneScopeOfActor } from "./hierarchy";
export { graphGridOf, snapPoint, NO_GRID, type GraphGridView } from "./grid";
import { actorLevels, forwardLinks, scopesAlongFlow, DEFAULT_LANE_WIDTH, DEFAULT_LANE_HEIGHT, HORIZONTAL_LANE_LENGTH, LANE_GAP } from "./placement";
import { layoutDepth, type FlowTypeDirection } from "./depth";
import { actorLinks } from "./arrange";
import { containerGrid, containerSlot, LANE_HEADER, NODE_GAP, NODE_SIZE } from "./containerLayout";
import { orderStacks } from "./stackOrder";
import { layoutContainer, type ContainerLayout, type ContainerNode } from "./containerFlow";
export { arrangeGraph, actorLinks, type ArrangeCell } from "./arrange";
export { showEntities, hideEntities, ensureNodeRecord, type ContentEntities, type HeldTarget } from "./content";
export { nodeTargetOf, contentOfNodes, edgeTargetOf, edgesOfTarget, type NodeTarget, type EdgeTarget } from "./targets";
export { describeGraph, type GraphDescription } from "./describe";
export { convertLegacyDump, type ConvertedDocument, type ConvertibleModule, type DroppedData } from "./convert";
export { containerOf, interiorOf, isLaneScope, ownerOfScope } from "./hierarchy";
export { actorDescendants, graphContext, graphPaletteContext, nearestScopeLane, nodeLanes, setGraphContext } from "./context";

export const GRAPH_SCHEMAS = schemasYaml as {
  scalar_types: Record<string, unknown>[];
  schemas: Record<string, unknown>[];
};

type Row = Record<string, unknown>;

const run = runRecords;

/** Presentation reads may precede attachment of the graph module. Retry all other failures. */
export async function optionalGraphRows(mcl: MclAccess, locator: string, schema: string): Promise<Row[]> {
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

export function pick(map: unknown, language: string): string {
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
    // A new graph has its grid on; the graphs already there keep theirs.
    input: { name: { en: defaultName }, orientation, grid: true, ...(viewKey ? { view_key: viewKey } : {}) },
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
  await executeModelAction(mcl, locator, "graph/set_graph_orientation", { graph: graphId, orientation: direction });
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
  const laneScope = laneId ? await scopeOfLane(mcl, locator, laneId) : null;
  if (laneId && !laneScope) return;
  const [actor] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: actorId } });
  if (!actor) return;
  // Leaving a lane puts the actor in the level of that lane (the global scope or an interior); it never leaves its level.
  const scopes = new Map((await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).map((s) => [String(s.id), s]));
  const scopeId = laneScope ?? (isLaneScope(scopes.get(refId(actor.scope) ?? "")) ? baseScopeOf(refId(actor.scope), scopes) : undefined);
  if (!scopeId || refId(actor.scope) === scopeId) return;
  await executeModelAction(mcl, locator, "scflow/update_actor", { id: actorId, scope: scopeId });
}

/**
 * Places actors in a graph (once each); returns the ids of created nodes. A
 * node is drawn in the lane of its actor's scope. Dropping into a lane
 * (`laneId`) gives the actors the scope of that lane, overriding the default
 * scope of their type.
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
  const grid = await graphGridOf(mcl, locator, graphId);
  const created: string[] = [];
  let i = 0;
  for (const actorId of actorIds) {
    if (placed.has(actorId)) continue;
    const [node] = await run(mcl, locator, {
      kind: "create",
      schema: "graph.graph_node",
      input: { graph: graphId, kind: "actor", actor: actorId, ...snapPoint({ x: position.x + i * 24, y: position.y + i * 24 }, grid) },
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

/** Folds or unfolds an actor node in its graph (presentation only). */
export async function setNodeCollapsed(mcl: MclAccess, locator: string, nodeId: string, collapsed: boolean) {
  await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: nodeId }, input: { collapsed } });
}

/** Removes nodes from a graph only; the actors stay. The geometry of their edges is kept. */
export async function removeNodes(mcl: MclAccess, locator: string, graphId: string, nodeIds: string[]) {
  if (nodeIds.length === 0) return;
  await run(mcl, locator, { kind: "delete", schema: "graph.graph_node", filters: { graph: graphId, or: nodeIds.map((id) => ({ id })) } });
}

/**
 * Cascade removal of lanes from their graph only: the lanes, and the nodes of
 * the actors of their scopes (and of nested actors) with the held-item and
 * transformation nodes inside them. Business records (scope, actors, flows,
 * items) stay in the model.
 */
export async function removeLanes(mcl: MclAccess, locator: string, laneIds: string[]) {
  if (laneIds.length === 0) return;
  const laneSet = new Set(laneIds);
  const lanes = (await run(mcl, locator, { kind: "query", schema: "graph.graph_lane" })).filter((l) => laneSet.has(String(l.id)));
  if (!lanes.length) return;
  const [actors, scopeRows, held, transformations] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation" }),
  ]);
  const containers = containerOf(actors, scopeRows);
  for (const graphId of new Set(lanes.map((l) => refId(l.graph) ?? "").filter(Boolean))) {
    const own = lanes.filter((l) => refId(l.graph) === graphId);
    const scopes = new Set(own.map((l) => refId(l.scope)).filter(Boolean));
    const actorSet = new Set(actors.filter((a) => scopes.has(refId(a.scope))).map((a) => String(a.id)));
    for (let grew = true; grew;) {
      grew = false;
      for (const a of actors) {
        const id = String(a.id);
        if (!actorSet.has(id) && actorSet.has(containers.get(id) ?? "")) { actorSet.add(id); grew = true; }
      }
    }
    const heldSet = new Set(held.filter((h) => actorSet.has(refId(h.actor) ?? "")).map((h) => String(h.id)));
    const trSet = new Set(transformations.filter((t) => actorSet.has(refId(t.actor) ?? "")).map((t) => String(t.id)));
    const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
    const doomed = nodes.filter((n) => actorSet.has(refId(n.actor) ?? "")
      || heldSet.has(refId(n.item_at_actor) ?? "") || trSet.has(refId(n.transformation) ?? "")).map((n) => String(n.id));
    await removeNodes(mcl, locator, graphId, doomed);
    await run(mcl, locator, { kind: "delete", schema: "graph.graph_lane", filters: { or: own.map((l) => ({ id: String(l.id) })) } });
  }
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

/** Actor of a flow endpoint: an actor node, or the holder of an item node. */
function flowActorOf(node: GraphNodeView | undefined): string | undefined {
  if (!node) return undefined;
  if (node.kind === "actor") return node.actorId;
  if (node.kind === "item_at_actor") return node.ownerActorId;
  return undefined;
}

/** What a gesture from `source` to `target` creates; null when refused. */
export type EdgeIntent =
  | { kind: "flow"; source: string; destination: string; item?: string; fromHeld?: string; toHeld?: string }
  | { kind: "transformation_line"; role: "consumed" | "produced"; transformation: string; heldItem: string }
  | { kind: "conversion"; actor: string; fromHeld: string; toHeld: string };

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
    // Two held items: the same item is fine under two names, the same held item twice is not.
    if (!from.itemAtActorId || !to.itemAtActorId || from.itemAtActorId === to.itemAtActorId) return null;
    return { kind: "conversion", actor: from.ownerActorId!, fromHeld: from.itemAtActorId, toHeld: to.itemAtActorId };
  }
  const a = flowActorOf(from);
  const b = flowActorOf(to);
  if (!a || !b || a === b) return null;
  // A flow moves items without changing them: two different items cannot be linked.
  const items = [...new Set([from.itemId, to.itemId].filter((i): i is string => !!i))];
  if (items.length > 1) return null;
  const held = from.kind === "item_at_actor" && to.kind === "item_at_actor" && from.itemAtActorId && to.itemAtActorId
    ? { fromHeld: from.itemAtActorId, toHeld: to.itemAtActorId } : {};
  return items[0] ? { kind: "flow", source: a, destination: b, item: items[0], ...held } : { kind: "flow", source: a, destination: b };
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
 * Creates what the endpoints of a gesture imply: one flow (when the actors share
 * a domain), a transformation line, or a conversion (item -> item in one actor).
 * No edge record: edges are drawn from the model. Returns the view id of what
 * was created; a flow is named `flow~<id>`, drawn by its own line, a group or a leg.
 */
export async function createEdge(mcl: MclAccess, locator: string, graphId: string, source: string, target: string): Promise<string[]> {
  const intent = await edgeIntent(mcl, locator, graphId, source, target);
  if (!intent) return [];
  if (intent.kind === "transformation_line") {
    const line = await executeModelAction(mcl, locator, "scflow/connect_transformation_line", {
      transformation: intent.transformation, role: intent.role, held_item: intent.heldItem,
    });
    return [lineViewId(String(line.id))];
  }
  if (intent.kind === "conversion") {
    // scflow/create_conversion refuses items of different domains (nothing is created).
    const conversion = await executeModelAction(mcl, locator, "scflow/create_conversion", {
      from_held_item: intent.fromHeld, to_held_item: intent.toHeld,
    });
    return [conversionViewId(String(conversion.id))];
  }
  const common = await getCommonFlowDomains(mcl, locator, intent);
  if (common.length === 0) return [];
  if (intent.item) {
    // Item gesture: one new flow carrying the item; create_flow checks domains and the parent/child rule.
    const domain = (await itemDomains(mcl, locator, [intent.item])).get(intent.item);
    if (typeof domain !== "string" || !common.includes(domain)) return [];
  }
  // A flow always carries an item: the one of the gesture, else one the actors share and no flow carries yet.
  const item = intent.item ?? await itemForFlow(mcl, locator, intent.source, intent.destination, common);
  if (!item) return [];
  // Two flows cannot link the same two held items off a route: the gesture is refused when one does.
  if (await flowExists(mcl, locator, intent, item)) return [];
  const flow = await executeModelAction<Row>(mcl, locator, "scflow/create_flow", intent.fromHeld && intent.toHeld
    ? { from_held_item: intent.fromHeld, to_held_item: intent.toHeld }
    : { source: intent.source, destination: intent.destination, item });
  return [flowViewId(String(flow.id))];
}

/** Whether a flow off any route already links the held items a gesture would link, with no name. */
async function flowExists(mcl: MclAccess, locator: string, intent: Extract<EdgeIntent, { kind: "flow" }>, item: string): Promise<boolean> {
  const [flows, held] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.flow" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" }),
  ]);
  const heldOf = (actor: string) => held.find((h) => refId(h.actor) === actor && refId(h.item) === item && !h.name)?.id;
  const [from, to] = intent.fromHeld && intent.toHeld ? [intent.fromHeld, intent.toHeld] : [heldOf(intent.source), heldOf(intent.destination)];
  return !!from && !!to && flows.some((f) => refId(f.from_held_item) === from && refId(f.to_held_item) === to && !refId(f.route));
}

/**
 * The item a flow between two actors carries when the gesture names none: an item both hold, else one either holds,
 * else the first one by name, among those whose domain the flow can have and that no flow between them carries yet.
 * Undefined when there is none.
 */
async function itemForFlow(mcl: MclAccess, locator: string, source: string, destination: string, domains: string[]): Promise<string | undefined> {
  const [items, types, held, flows] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.flow" }),
  ]);
  const carried = new Set(flows.filter((f) => f.source === source && f.destination === destination && !refId(f.route)).map((f) => refId(f.item)));
  const typeDomain = new Map(types.map((t) => [String(t.id), t.domain]));
  const holders = (itemId: string) => new Set(held.filter((h) => refId(h.item) === itemId).map((h) => refId(h.actor)));
  const rank = (item: Row) => { const who = holders(String(item.id)); return (who.has(source) && who.has(destination)) ? 0 : (who.has(source) || who.has(destination)) ? 1 : 2; };
  return items
    .filter((item) => domains.includes(String(typeDomain.get(refId(item.type) ?? ""))) && !carried.has(String(item.id)))
    .sort((x, y) => rank(x) - rank(y) || pick(x.name, "en").localeCompare(pick(y.name, "en")))[0]?.id as string | undefined;
}

/**
 * A flow carrying an item, created by dropping the item on an edge: between the
 * actors of a grouped edge or of a flow, in their direction, or between the two
 * stops of a leg and on its route. A typed group gives its flow type when the
 * item is of its domain. Returns the view id of the flow, or null when the edge
 * cannot take it.
 */
export async function createFlowOnEdge(mcl: MclAccess, locator: string, view: GraphEdgeView, itemId: string, nodes: GraphNodeView[]): Promise<string | null> {
  const actorOf = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.kind === "actor" ? node.actorId : node?.ownerActorId;
  };
  const [source, destination] = view.kind === "route_leg" && view.stopActors ? view.stopActors : [actorOf(view.source), actorOf(view.target)];
  if (!source || !destination || (view.kind !== "flow_group" && view.kind !== "route_leg" && view.kind !== "flow")) return null;
  const routeId = view.kind === "route_leg" ? view.routeId : undefined;
  const typed = view.kind !== "route_leg" && view.flowTypeId && (await itemDomains(mcl, locator, [itemId])).get(itemId) === view.domain;
  const flow = await executeModelAction<Row>(mcl, locator, "scflow/create_flow", {
    source, destination, item: itemId, ...(routeId ? { route: routeId } : {}), ...(typed ? { type: view.flowTypeId } : {}),
  });
  return flowViewId(String(flow.id));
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
export function tagStyleMap(rows: Row[]): Map<string, Row> {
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
  /** Label size set on this node; the graph default when absent. */
  fontSize?: number;
  id: string;
  kind: "actor" | "item_at_actor" | "transformation";
  /** Actor shown by an actor node. */
  actorId?: string;
  /** Holder of an item or transformation node; container actor of a nested actor node. */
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
/** Palette tile of a route type or a route without a look of their own. */
export const FLOW_TYPE_NODE_STYLE: NodeStyle = { color: "#64748b", icon: "", iconVariant: "outline", shape: "round-rectangle", labelPosition: "inside" };
export const ROUTE_NODE_STYLE: NodeStyle = { color: "#0ea5e9", icon: "", iconVariant: "outline", shape: "hexagon", labelPosition: "inside" };

/**
 * Nodes of a graph with labels resolved in `language`. An actor is open when
 * the graph shows a node of its content (child actor, held item,
 * transformation); its content nodes get it as `parentId`. One level only: a
 * nested actor shows no content, so nodes that would nest deeper are hidden.
 * Item and transformation nodes are hidden when their actor has no root node.
 */
export async function projectNodes(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphNodeView[]> {
  const [nodes, actors, scopeRows, types, held, items, transformations, itemTypes, transformationTypes, tagStyleRows] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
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
  const scopeById = new Map(scopeRows.map((s) => [String(s.id), s]));
  const containers = containerOf(actors, scopeRows);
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
  const parentActorOf = (actorId: string) => containers.get(actorId);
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
      width: Number(n.width) > 0 ? Number(n.width) : undefined, height: Number(n.height) > 0 ? Number(n.height) : undefined, fontSize: Number(n.font_size) > 0 ? Number(n.font_size) : undefined,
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
      views.push({ ...base, actorId, ownerActorId: parentId ? owner : undefined, parentId, label: pick(actor.name, language), style, typeId, tagStyleId: tagStyle ? String(tagStyle.id) : undefined, laneId: parentId ? undefined : nearestScopeLane(actorId, byId, laneOfScope, scopeById), collapsed: n.collapsed === true || undefined,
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
      typeId: item ? refId(item.type) : kind === "transformation" ? refId(content.type) : undefined,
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
    const scopeId = laneId ? await scopeOfLane(mcl, locator, laneId) : undefined;
    const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
    // Names are unique in a level: the global one, or the interior of an actor, lanes included.
    const level = (scopeId ? scopes.find((s) => s.id === scopeId) : scopes.find((s) => !refId(s.parent_scope) && !refId(s.owner_actor)))?.level;
    const levelOf = new Map(scopes.map((s) => [String(s.id), refId(s.level)]));
    const name = await uniqueNameOf(mcl, locator, "scflow.actor", type, "Actor", (row) => levelOf.get(refId(row.scope) ?? "") === refId(level));
    // The scope defaults to the global scope; a drop on a lane gives its scope.
    const actor = await executeModelAction(mcl, locator, "scflow/create_actor", { name: name, type: typeId, ...(scopeId ? { scope: scopeId } : {}) });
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
  const scopeIds = new Set(scopes.filter(isLaneScope).map((s) => String(s.id)));
  const orphans = lanes.filter((l) => !refId(l.scope) || !scopeIds.has(refId(l.scope)!));
  if (orphans.length) {
    await run(mcl, locator, { kind: "delete", schema: "graph.graph_lane", filters: { or: orphans.map((l) => ({ id: String(l.id) })) } });
  }
  const kept = lanes.filter((l) => !orphans.includes(l));
  const laned = new Set(kept.map((l) => refId(l.scope)).filter(Boolean));
  const missing = scopes.filter((s) => isLaneScope(s) && !laned.has(String(s.id)));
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
  const scopeIds = new Set(scopes.filter(isLaneScope).map((s) => String(s.id)));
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
 * Adds a lane for each dropped scope not yet in the graph, from `position`: side
 * by side, or, in a graph with horizontal lanes, stacked with the left edge and
 * the length of the lanes already there. The lanes are then settled, so that the
 * lanes of a group touch, unless `settle` is false because the caller writes the
 * geometry itself. The nodes of the actors of a scope are drawn in its lane.
 * Returns the ids of the created lanes.
 */
export async function addScopeLanes(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  scopeIds: string[],
  position: { x: number; y: number },
  { settle = true, sizeOf }: { settle?: boolean; sizeOf?: (scope: string) => { width: number; height: number } | undefined } = {},
): Promise<string[]> {
  const lanes = await pruneLanes(mcl, locator, graphId);
  const laned = new Set(lanes.map((l) => refId(l.scope)).filter(Boolean));
  const scopes = new Set((await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).filter(isLaneScope).map((s) => String(s.id)));
  const missing = [...new Set(scopeIds)].filter((id) => scopes.has(id) && !laned.has(id));
  if (!missing.length) return [];
  const horizontal = await laneOrientationOf(mcl, locator, graphId) === "horizontal";
  const left = lanes.length ? Math.min(...lanes.map((l) => Number(l.x))) : position.x;
  const length = Math.max(HORIZONTAL_LANE_LENGTH, ...lanes.map((l) => Number(l.x) + Number(l.width) - left));
  // A lane takes the size asked for its scope, else the default one; the next one follows it with the gap.
  let cursor = 0;
  const boxes = missing.map((scope): LaneBox => {
    const { width, height } = sizeOf?.(scope) ?? { width: DEFAULT_LANE_WIDTH, height: DEFAULT_LANE_HEIGHT };
    const box = horizontal ? { x: left, y: position.y + cursor, width: length, height } : { x: position.x + cursor, y: position.y, width, height };
    cursor += (horizontal ? height : width) + LANE_GAP;
    return box;
  });
  const boxOf = (i: number): LaneBox => boxes[i]!;
  const before = new Map(lanes.map((l) => [String(l.id), { x: Number(l.x), y: Number(l.y), width: Number(l.width), height: Number(l.height) }]));
  const created = await run(mcl, locator, {
    kind: "create",
    schema: "graph.graph_lane",
    input: missing.map((scope, i) => ({ graph: graphId, scope, ...boxOf(i) })),
  });
  if (settle) await settleLanes(mcl, locator, graphId, { before, joined: missing });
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

/** Persists lane geometries coming from the shell's lane move/resize layouts, each by `graph/place_lane`. */
export async function applyLaneGeometries(mcl: MclAccess, locator: string, lanes: LaneGeometry[]) {
  if (!lanes.length) return;
  const records = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane" });
  for (const lane of lanes) {
    const record = records.find((entry) => entry.id === lane.id);
    const scope = refId(record?.scope), graph = refId(record?.graph);
    if (!scope || !graph) continue;
    await executeModelAction(mcl, locator, "graph/place_lane", { graph, scope, x: lane.x, y: lane.y, width: lane.width, height: lane.height, arrange: false });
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
  const scopes = (await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).filter(isLaneScope);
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
  /** The lane group of each scope and its position there, to tell the scopes that changed. */
  laneGroups?: Map<string, { group: string; index: number }>;
}

export async function snapshotModel(mcl: MclAccess, locator: string): Promise<ModelSnapshot> {
  const ids = async (schema: string) => new Set((await run(mcl, locator, { kind: "query", schema: `scflow.${schema}` })).map((r) => String(r.id)));
  const laneGroups = new Map((await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).map((scope) => [String(scope.id), laneGroupOf(scope)]));
  return { laneGroups, scopes: await ids("scope"), actors: await ids("actor"), flows: await ids("flow"), heldItems: await ids("item_at_actor"), conversions: await ids("conversion"), transformations: await ids("transformation") };
}

/**
 * The scopes there before whose lane group or position in it changed, and, among
 * them, those that joined a group.
 */
export function regroupedSince(before: ModelSnapshot, after: ModelSnapshot): { changed: string[]; joined: string[] } {
  const changed: string[] = [], joined: string[] = [];
  for (const [id, was] of before.laneGroups ?? []) {
    const is = after.laneGroups?.get(id);
    if (!is || (is.group === was.group && (!is.group || is.index === was.index))) continue;
    changed.push(id);
    if (is.group && is.group !== was.group) joined.push(id);
  }
  return { changed, joined };
}

/**
 * Shows newly created entities in the active graph, with the existing actors at
 * the ends of the new flows.
 */
export async function addCreatedToGraph(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  before: ModelSnapshot,
): Promise<{ nodes: string[] }> {
  const query = (schema: string) => run(mcl, locator, { kind: "query", schema: `scflow.${schema}` });
  const allActors = await query("actor");
  const context = await graphPaletteContext(mcl, locator, graphId);
  const actors = allActors.filter((a) => !before.actors.has(String(a.id)) && (!context || context.actors.has(String(a.id))));
  const flows = (await query("flow")).filter((f) => !before.flows.has(String(f.id)));
  // Existing actors at either end of a new flow join this graph too, so a
  // second graph (e.g. information flows) shows the flow between them.
  const endpointIds = new Set(flows.flatMap((f) => [refId(f.source), refId(f.destination)]).filter((id): id is string => !!id));
  const endpoints = allActors.filter((a) => endpointIds.has(String(a.id)) && before.actors.has(String(a.id)) && (!context || context.actors.has(String(a.id))));
  const newScopes = (await query("scope")).filter((s) => isLaneScope(s) && !before.scopes.has(String(s.id)) && (!context || context.scopes.has(String(s.id))));
  const nodes = await placeInGraph(mcl, locator, graphId, {
    actors: [...actors, ...endpoints].map((a) => String(a.id)),
    joined: endpoints.map((a) => String(a.id)),
    scopes: newScopes.map((s) => String(s.id)),
    held: (await query("item_at_actor")).filter((h) => !before.heldItems.has(String(h.id))),
    transformations: (await query("transformation")).filter((t) => !before.transformations?.has(String(t.id))),
    conversions: (await query("conversion")).filter((c) => !before.conversions?.has(String(c.id))),
    flows,
  });
  return { nodes };
}

/** What a placement adds to a graph. */
export interface Placement {
  /** Ids of the actors to show; those already in the graph keep their place. */
  actors?: string[];
  /** Actors among them that bring the lane of their scope with them; every actor when absent. */
  joined?: string[];
  /** Scopes that get a lane. */
  scopes?: string[];
  /** Held items, transformations and conversions to draw inside their actor. */
  held?: Row[];
  transformations?: Row[];
  conversions?: Row[];
  /** New flows: a holding that only they induced stays hidden. */
  flows?: Row[];
}

/**
 * Adds nodes to a graph and places them: the actors of one call are placed
 * together, by the levels their edges give and the graph direction. A node
 * already in the graph keeps its place, whoever set it, and the new ones avoid
 * it. A lane that receives actors grows as necessary and pushes, with their
 * content, the lanes it would then cover: to the right, or down when the lanes
 * are horizontal. Items remain inside actors. Returns the ids of the new nodes.
 */
export async function placeInGraph(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  added: Placement,
  grid = { padding: NODE_GAP },
): Promise<string[]> {
  const snapGrid = await graphGridOf(mcl, locator, graphId);
  const allActors = await run(mcl, locator, { kind: "query", schema: "scflow.actor" });
  const context = await graphPaletteContext(mcl, locator, graphId);
  const flows = added.flows ?? [];
  const allFlows = await run(mcl, locator, { kind: "query", schema: "scflow.flow" });
  let nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
  let lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  const horizontal = await laneOrientationOf(mcl, locator, graphId) === "horizontal";
  // A node is placed by its centre. A lane keeps its margin around the nodes, below its header.
  const stepX = NODE_SIZE.width + NODE_GAP, stepY = NODE_SIZE.height + NODE_GAP;
  const marginLeft = grid.padding + (horizontal ? LANE_HEADER : 0);
  const marginTop = grid.padding + (horizontal ? 0 : LANE_HEADER);
  const placed = new Set(nodes.map((n) => refId(n.actor)).filter(Boolean));
  const wantedActors = new Set(added.actors ?? []);
  const joined = new Set(added.joined ?? added.actors ?? []);
  const fresh = allActors.filter((a) => wantedActors.has(String(a.id)) && !placed.has(String(a.id)));
  const allScopeRows = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
  const scopeById = new Map(allScopeRows.map((s) => [String(s.id), s]));
  const allScopes = allScopeRows.filter(isLaneScope);
  const actorsById = new Map(allActors.map((a) => [String(a.id), a]));
  const containers = containerOf(allActors, allScopeRows);
  const joinedScopes = new Set(fresh.filter((a) => joined.has(String(a.id))).map((a) => laneScopeOfActor(String(a.id), actorsById, scopeById)).filter((id): id is string => !!id));
  const listed = new Set(added.scopes ?? []);
  const wanted = allScopes.filter((s) => (listed.has(String(s.id)) || joinedScopes.has(String(s.id))) && (!context || context.scopes.has(String(s.id))));
  // New lanes follow the flow between their scopes: upstream first, which is on the side the graph flows from.
  const direction = await graphDirection(mcl, locator, graphId);
  const scopeOfActor = (id: string | undefined): string | undefined => laneScopeOfActor(id, actorsById, scopeById);
  const depthOf = await flowDepths(mcl, locator, graphId);
  const scopeLinks = allFlows.flatMap((f) => {
    const source = scopeOfActor(refId(f.source)), target = scopeOfActor(refId(f.destination));
    return source && target && source !== target ? [{ source, target, depth: depthOf(f) }] : [];
  });
  const wantedIds = new Set(wanted.map((s) => String(s.id)));
  const alongFlow = scopesAlongFlow(allScopes.map((s) => String(s.id)), scopeLinks).filter((id) => wantedIds.has(id));
  if (direction === "right-to-left") alongFlow.reverse();
  const scopes = alongFlow.map((id) => wanted.find((s) => String(s.id) === id)!);
  const unlaned = scopes.map((s) => String(s.id)).filter((id) => !lanes.some((l) => refId(l.scope) === id));
  if (unlaned.length) {
    // New lanes go after the lanes and the nodes already there: to their right, or below when they are horizontal.
    const along = horizontal ? "y" : "x";
    const end = Math.max(0, ...lanes.map((l) => Number(l[along]) + Number(horizontal ? l.height : l.width) + LANE_GAP), ...nodes.map((n) => Number(n[along]) + (horizontal ? NODE_SIZE.height : NODE_SIZE.width) / 2 + grid.padding));
    const across = lanes.length ? Math.min(...lanes.map((l) => Number(horizontal ? l.x : l.y))) : 0;
    // A lane that receives actors starts as small as one node and its margins, and grows around what it holds.
    const receiving = new Set(fresh.map((a) => scopeOfActor(String(a.id))).filter((id): id is string => !!id));
    const tight = { width: snapSize(marginLeft + NODE_SIZE.width + grid.padding, snapGrid), height: snapSize(marginTop + NODE_SIZE.height + grid.padding, snapGrid) };
    await addScopeLanes(mcl, locator, graphId, unlaned, horizontal ? { x: across, y: end } : { x: end, y: across }, { sizeOf: (scope) => (receiving.has(scope) ? tight : undefined) });
    // A lane joining a group may have moved lanes already there, and their nodes with them.
    lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
    nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
  }
  const actorById = actorsById;
  const laneIds = new Map(lanes.flatMap((lane) => {
    const scope = refId(lane.scope); return scope ? [[scope, String(lane.id)] as [string, string]] : [];
  }));
  /** The lane the actor of a node is drawn in when it is outside every container. */
  const laneOfNode = (node: Row) => nearestScopeLane(refId(node.actor) ?? "", actorById, laneIds, scopeById);
  const bottom = lanes.length ? Math.max(...lanes.map((l) => Number(l.y) + Number(l.height))) : null;
  let freeY = bottom !== null ? bottom + grid.padding : 0;
  const columnX = nodes.length ? Math.max(...nodes.map((n) => Number(n.x))) + stepX : grid.padding;
  const inputs = fresh.map((a) => {
    const y = freeY;
    freeY += stepY;
    return { graph: graphId, kind: "actor", actor: String(a.id), ...snapPoint({ x: columnX, y }, snapGrid) };
  });
  const createdNodes = inputs.length ? await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: inputs }) : [];
  const currentNodes = [...nodes, ...createdNodes];
  const freshIds = new Set(createdNodes.map((n) => String(n.id)));
  const actorOf = (n: Row) => refId(n.actor) ?? "";
  // A child actor with a node is held by the node of its parent: a container, sized on what it holds.
  const nodeOfActor = new Map(currentNodes.filter((n) => n.kind === "actor").map((n) => [actorOf(n), n]));
  const parentOfActor = (actorId: string) => {
    const parent = containers.get(actorId);
    return parent && nodeOfActor.has(parent) ? parent : undefined;
  };
  const isChild = (n: Row) => n.kind === "actor" && !!parentOfActor(actorOf(n));
  const rootActor = (actorId: string) => parentOfActor(actorId) ?? actorId;
  type Content = { kind: "actor"; nodeId: string } | { kind: "item_at_actor" | "transformation"; id: string };
  const contentPlan = new Map<string, Content[]>();
  const existingCount = new Map<string, number>();
  const holds = (owner: string) => (existingCount.get(owner) ?? 0) + (contentPlan.get(owner)?.length ?? 0);
  /** What a container created by this call holds, by the flow: the key of each node in the plan, and where it goes. */
  const containerLayouts = new Map<string, ContainerLayout>();
  const keyOf = (entry: Content) => (entry.kind === "actor" ? `a:${entry.nodeId}` : `${entry.kind === "transformation" ? "t" : "i"}:${entry.id}`);
  if (createdNodes.length || (added.held ?? []).length || (added.transformations ?? []).length) {
    const [heldRows, transformationRows] = await Promise.all([
      run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" }),
      run(mcl, locator, { kind: "query", schema: "scflow.transformation" }),
    ]);
    const heldOwner = new Map(heldRows.map((h) => [String(h.id), refId(h.actor) ?? ""]));
    const transformationOwner = new Map(transformationRows.map((t) => [String(t.id), refId(t.actor) ?? ""]));
    const counted = (owner: string | undefined) => owner && existingCount.set(owner, (existingCount.get(owner) ?? 0) + 1);
    for (const node of nodes) {
      if (node.kind === "actor") counted(parentOfActor(actorOf(node)));
      else if (node.kind === "item_at_actor") counted(heldOwner.get(refId(node.item_at_actor) ?? ""));
      else if (node.kind === "transformation") counted(transformationOwner.get(refId(node.transformation) ?? ""));
    }
    const planned = (owner: string, entry: Content) => contentPlan.set(owner, [...(contentPlan.get(owner) ?? []), entry]);
    for (const node of createdNodes) if (isChild(node)) planned(parentOfActor(actorOf(node))!, { kind: "actor", nodeId: String(node.id) });
    const container = (owner: string) => { const node = nodeOfActor.get(owner); return !!node && !isChild(node); };
    const shown = new Set(nodes.map((n) => refId(n.item_at_actor)));
    // A holding created only because a new flow carries the item to or from a leaf actor stays hidden: the flow
    // edge reaches the actor itself. Actors with child actors show it, as do explicit holdings.
    const hasChildren = new Set([...containers.values()].filter(Boolean));
    const flowInduced = new Set(flows.flatMap((f) => {
      const item = refId(f.item);
      return item ? [`${refId(f.source)}|${item}`, `${refId(f.destination)}|${item}`] : [];
    }));
    for (const held of added.held ?? []) {
      const id = String(held.id);
      const owner = refId(held.actor) ?? "";
      if (!hasChildren.has(owner) && flowInduced.has(`${owner}|${refId(held.item)}`)) continue;
      if (!container(owner) || shown.has(id)) continue;
      planned(owner, { kind: "item_at_actor", id });
      shown.add(id);
    }
    // New transformations are shown inside their actor, as held items are.
    const drawn = new Set(nodes.map((n) => refId(n.transformation)));
    for (const transformation of added.transformations ?? []) {
      const owner = refId(transformation.actor) ?? "";
      if (!drawn.has(String(transformation.id)) && container(owner)) planned(owner, { kind: "transformation", id: String(transformation.id) });
    }
  }
  if (contentPlan.size) {
    const [conversions, lines] = await Promise.all([
      run(mcl, locator, { kind: "query", schema: "scflow.conversion" }),
      run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" }),
    ]);
    const heldItem = new Map((await run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" })).map((h) => [String(h.id), refId(h.item) ?? ""]));
    for (const [owner, plan] of contentPlan) {
      const rootNode = nodeOfActor.get(owner);
      if (!rootNode || !freshIds.has(String(rootNode.id)) || (existingCount.get(owner) ?? 0) > 0) continue;
      const keyOfItem = new Map(plan.flatMap((entry) => (entry.kind === "item_at_actor" ? [[heldItem.get(entry.id) ?? "", keyOf(entry)] as const] : [])));
      const keyOfHeld = new Map(plan.flatMap((entry) => (entry.kind === "item_at_actor" ? [[entry.id, keyOf(entry)] as const] : [])));
      const keyOfTransformation = new Map(plan.flatMap((entry) => (entry.kind === "transformation" ? [[entry.id, keyOf(entry)] as const] : [])));
      const keyOfChild = new Map(plan.flatMap((entry) => {
        const node = entry.kind === "actor" ? currentNodes.find((n) => String(n.id) === entry.nodeId) : undefined;
        return node ? [[actorOf(node), keyOf(entry)] as const] : [];
      }));
      const inbound = new Set<string>(), outbound = new Set<string>(), internal: Array<{ source: string; target: string }> = [];
      for (const flow of allFlows) {
        const [from, to] = [refId(flow.source) ?? "", refId(flow.destination) ?? ""];
        const item = refId(flow.item);
        // A flow to or from the container carries its item in or out; one of a child actor is internal when both ends are inside.
        if (to === owner && item && keyOfItem.has(item)) inbound.add(keyOfItem.get(item)!);
        if (from === owner && item && keyOfItem.has(item)) outbound.add(keyOfItem.get(item)!);
        const [a, b] = [keyOfChild.get(from), keyOfChild.get(to)];
        if (a && b) internal.push({ source: a, target: b });
        else if (b && from !== owner) inbound.add(b);
        else if (a && to !== owner) outbound.add(a);
      }
      for (const conversion of conversions) {
        if (refId(conversion.actor) !== owner) continue;
        const [a, b] = [keyOfHeld.get(refId(conversion.from_held_item) ?? ""), keyOfHeld.get(refId(conversion.to_held_item) ?? "")];
        if (a && b) internal.push({ source: a, target: b });
      }
      for (const line of lines) {
        const [item, transformation] = [keyOfHeld.get(refId(line.held_item) ?? ""), keyOfTransformation.get(refId(line.transformation) ?? "")];
        if (item && transformation) internal.push(line.role === "produced" ? { source: transformation, target: item } : { source: item, target: transformation });
      }
      const nodes: ContainerNode[] = plan.map((entry) => ({ id: keyOf(entry), inbound: inbound.has(keyOf(entry)), outbound: outbound.has(keyOf(entry)) }));
      containerLayouts.set(owner, layoutContainer(nodes, internal, direction === "right-to-left"));
    }
  }
  /** The room a root actor takes in the levels: one step for a leaf, its container otherwise. */
  const unitOf = (actorId: string) => {
    const count = holds(actorId);
    const flowLayout = containerLayouts.get(actorId);
    if (flowLayout) return { width: flowLayout.width, height: flowLayout.height, span: flowLayout.width + NODE_GAP, rowStep: flowLayout.height + NODE_GAP };
    if (!count) return { width: NODE_SIZE.width, height: NODE_SIZE.height, span: stepX, rowStep: stepY };
    const size = containerGrid(count);
    return { width: size.width, height: size.height, span: size.width + NODE_GAP, rowStep: size.height + NODE_GAP };
  };
  /** The width each level takes along the levels: the widest of its actors. */
  const levelSpans = (roots: Row[], levels: Map<string, number>) => {
    const spans = Array.from({ length: Math.max(0, ...roots.map((n) => levels.get(actorOf(n)) ?? 0)) + 1 }, () => stepX);
    for (const n of roots) { const level = levels.get(actorOf(n)) ?? 0; spans[level] = Math.max(spans[level]!, unitOf(actorOf(n)).span); }
    return spans;
  };
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  // The levels come from the edges as they are drawn, with the depth the layout gives them. A child counts as its container.
  const drawnLinks = (createdNodes.length ? await actorLinks(mcl, locator, graphId) : [])
    .map((link) => ({ ...link, source: rootActor(link.source), target: rootActor(link.target) }))
    .filter((link) => link.source !== link.target);
  /** The same links, pointing the way they push. */
  const links = forwardLinks(drawnLinks);
  const leftToRight = direction !== "right-to-left";
  const { laneOf: drawnLanes } = await nodeLanes(mcl, locator, graphId);
  const drawnLane = (node: Row) => drawnLanes.get(String(node.id));
  // The order of the new nodes in their stack (the nodes of a level in a lane), to limit the crossings of the edges.
  // A stack that already holds a node is left as it is: what is there keeps its place.
  const stackRank = new Map<string, number>();
  {
    const stacks = new Map<string, string[]>();
    const stackLevel = new Map<string, number>();
    const held = new Set<string>();
    for (const region of [...lanes.map((l) => String(l.id)), ""]) {
      const members = currentNodes.filter((n) => n.kind === "actor" && !isChild(n) && (region ? drawnLane(n) === region : !laneOfNode(n)));
      if (!members.some((n) => freshIds.has(String(n.id)))) continue;
      const levels = actorLevels(members.map(actorOf).filter(Boolean), drawnLinks);
      for (const n of members) {
        const level = levels.get(actorOf(n)) ?? 0, key = `${region}|${level}`;
        if (!freshIds.has(String(n.id))) { held.add(key); continue; }
        stacks.set(key, [...(stacks.get(key) ?? []), actorOf(n)]);
        stackLevel.set(actorOf(n), level);
      }
    }
    for (const key of held) stacks.delete(key);
    for (const ids of orderStacks(stacks, stackLevel, links).values()) ids.forEach((id, index) => stackRank.set(id, index));
  }
  /**
   * Places the new nodes of one region (a lane, or outside every lane) by their levels, beyond the upstream
   * actors of the region, and below whatever is in the way. Only the new nodes are written.
   */
  const placeFresh = async (members: Row[], obstacles: Row[], levels: Map<string, number>, xOfLevel: (level: number, width: number) => number, originY: number, minX = -Infinity) => {
    const levelOf = (n: Row) => levels.get(actorOf(n)) ?? 0;
    const known = new Map<string, number>(members.filter((n) => !freshIds.has(String(n.id))).map((n) => [actorOf(n), Number(n.x)]));
    const occupied = obstacles.map((n) => ({ x: Number(n.x), y: Number(n.y) }));
    const used = new Map<number, number>();
    const added = members.filter((n) => freshIds.has(String(n.id))).sort((a, b) => levelOf(a) - levelOf(b) || (stackRank.get(actorOf(a)) ?? 0) - (stackRank.get(actorOf(b)) ?? 0));
    // The stacks of a region take the height of the tallest, and spread their nodes over it.
    const piles = new Map<number, Row[]>();
    for (const node of added) piles.set(levelOf(node), [...(piles.get(levelOf(node)) ?? []), node]);
    const heightOf = (nodes: Row[]) => nodes.reduce((total, node) => total + unitOf(actorOf(node)).rowStep, 0);
    const tallest = Math.max(0, ...[...piles.values()].map(heightOf));
    const slack = (level: number) => Math.round((tallest - heightOf(piles.get(level) ?? [])) / ((piles.get(level)?.length ?? 0) + 1));
    for (const node of added) {
      const level = levelOf(node);
      if (!used.has(level)) used.set(level, slack(level));
      const unit = unitOf(actorOf(node));
      let x = xOfLevel(level, unit.width);
      for (const { source, target } of links) {
        const at = known.get(source);
        if (target !== actorOf(node) || at === undefined || (levels.get(source) ?? 0) >= level) continue;
        x = leftToRight ? Math.max(x, at + unitOf(source).span) : Math.min(x, at - unit.span);
      }
      x = Math.max(x, minX);
      let offset = used.get(level) ?? 0;
      // The room is looked for where the node will be: on the grid, as the nodes already there are.
      const spot = () => snapPoint({ x, y: originY + offset }, snapGrid);
      let at = spot();
      while (occupied.some((p) => Math.abs(p.x - at.x) < stepX && Math.abs(p.y - at.y) < stepY)) { offset += stepY; at = spot(); }
      used.set(level, offset + unit.rowStep + slack(level));
      occupied.push(at);
      known.set(actorOf(node), at.x);
      node.x = at.x;
      node.y = at.y;
      await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: node.id }, input: at });
    }
  };
  const contentNodes: string[] = [];
  const contentDone = new Set<string>();
  /** The centres of what this call placed in containers already in the graph, and the lowest edge reached in each lane. */
  const addedCentres: Array<{ x: number; y: number }> = [];
  const reached = new Map<string, number>();
  /**
   * The first free case of a container already in the graph, from its top left corner, row by row: clear of every
   * node there (its neighbours stay where they are) and inside the width of its lane. Nothing moves, so the
   * container grows downward.
   */
  const freeCase = (root: Row, columns: number, ignored: Set<string>) => {
    const lane = lanes.find((l) => String(l.id) === drawnLane(root));
    const others = [...currentNodes.filter((n) => n.id !== root.id && !ignored.has(String(n.id))).map((n) => ({ x: Number(n.x), y: Number(n.y) })), ...addedCentres];
    const left = lane ? Number(lane.x) + grid.padding + NODE_SIZE.width / 2 : -Infinity;
    const right = lane ? Number(lane.x) + Number(lane.width) - grid.padding - NODE_SIZE.width / 2 : Infinity;
    for (let row = 0; row < 200; row++) {
      for (let column = 0; column < columns; column++) {
        const at = snapPoint({ x: Number(root.x) + NODE_GAP + column * stepX, y: Number(root.y) + NODE_GAP + row * stepY }, snapGrid);
        if (at.x < left || at.x > right) continue;
        if (!others.some((p) => Math.abs(p.x - at.x) < stepX && Math.abs(p.y - at.y) < stepY)) return at;
      }
    }
    return undefined;
  };
  /** Places what the containers receive in this call inside them, before the lanes are fitted around it. */
  const placeContentOf = async (roots: Row[]) => {
    for (const root of roots) {
      const owner = actorOf(root);
      const plan = contentPlan.get(owner);
      if (!plan || contentDone.has(owner)) continue;
      contentDone.add(owner);
      const first = existingCount.get(owner) ?? 0;
      const columns = containerGrid(first + plan.length).columns;
      const exact = freshIds.has(String(root.id));
      const ignored = new Set(plan.flatMap((entry) => (entry.kind === "actor" ? [entry.nodeId] : [])));
      for (const [i, entry] of plan.entries()) {
        const slot = containerLayouts.get(owner)?.positions.get(keyOf(entry)) ?? containerSlot(first + i, first + plan.length);
        const at = (exact ? undefined : freeCase(root, columns, ignored)) ?? snapPoint({ x: Number(root.x) + slot.x, y: Number(root.y) + slot.y }, snapGrid);
        if (!exact) {
          addedCentres.push(at);
          const laneId = drawnLane(root);
          if (laneId) reached.set(laneId, Math.max(reached.get(laneId) ?? -Infinity, at.y + NODE_SIZE.height / 2 + grid.padding));
        }
        if (entry.kind === "actor") await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: entry.nodeId }, input: at });
        else contentNodes.push(...await placeContent(mcl, locator, graphId, entry.kind, [entry.id], at, true));
      }
    }
  };
  // The lanes as they were, to tell which ones this call enlarges or shifts.
  const lanesBefore = new Map(lanes.map((l) => [String(l.id), { x: Number(l.x), y: Number(l.y), width: Number(l.width), height: Number(l.height) }]));
  let changedLanes = false;
  for (const lane of lanes) {
    const members = currentNodes.filter((n) => n.kind === "actor" && !isChild(n) && drawnLane(n) === String(lane.id));
    const fresh = members.filter((n) => freshIds.has(String(n.id)));
    if (!fresh.length) continue;
    const levels = actorLevels(members.map(actorOf).filter(Boolean), drawnLinks);
    const maxLevel = Math.max(0, ...fresh.map((n) => levels.get(actorOf(n)) ?? 0));
    const spans = levelSpans(members, levels);
    const before = (level: number) => sum(spans.slice(0, level));
    const width = Math.max(Number(lane.width), marginLeft + grid.padding + sum(spans.slice(0, maxLevel + 1)) - NODE_GAP);
    // The content of the other lanes is no obstacle: it moves away with its lane.
    const obstacles = nodes.filter((n) => [undefined, String(lane.id)].includes(drawnLane(n)));
    if (leftToRight) {
      // The levels run from the left edge, which stays; the lane grows to the right.
      await placeFresh(members, obstacles, levels, (level) => Number(lane.x) + marginLeft + NODE_SIZE.width / 2 + before(level), Number(lane.y) + marginTop + NODE_SIZE.height / 2, Number(lane.x) + marginLeft + NODE_SIZE.width / 2);
      await placeContentOf(members);
      lane.width = snapSize(Math.max(width, ...members.map((n) => Number(n.x) - NODE_SIZE.width / 2 - Number(lane.x) + unitOf(actorOf(n)).width + grid.padding)), snapGrid);
    } else {
      // The levels run from the right edge, which stays; the lane grows to the left, and the nodes already there keep their place.
      const right = Number(lane.x) + Number(lane.width);
      await placeFresh(members, obstacles, levels, (level, nodeWidth) => right - grid.padding - nodeWidth + NODE_SIZE.width / 2 - before(level), Number(lane.y) + marginTop + NODE_SIZE.height / 2);
      await placeContentOf(members);
      const reach = Math.min(right - width, ...members.map((n) => Number(n.x) - NODE_SIZE.width / 2 - marginLeft));
      const left = Math.min(Number(lane.x), snapGrid.enabled ? Math.floor(reach / snapGrid.cellSize) * snapGrid.cellSize : reach);
      const grown = Number(lane.x) - left;
      if (grown > 0 && !horizontal) {
        // The vertical lanes on its left go left as far, with their nodes: the gaps and the groups stay as they were.
        const before = lanesBefore.get(String(lane.id))!;
        const pushed = lanes.filter((other) => other !== lane && Number(other.x) < before.x);
        await applyLaneMoves(mcl, locator, graphId, pushed.map((other) => {
          other.x = Number(other.x) - grown;
          return { id: String(other.id), x: Number(other.x), y: Number(other.y), width: Number(other.width), height: Number(other.height), dx: -grown, dy: 0 };
        }));
        // The later lanes of this call are placed from where their nodes now are.
        const moved = new Set(pushed.map((other) => String(other.id)));
        for (const node of currentNodes) if (moved.has(drawnLane(node) ?? "")) node.x = Number(node.x) - grown;
      }
      lane.x = left;
      lane.width = right - left;
    }
    lane.height = snapSize(Math.max(Number(lane.height), ...members.map((n) => Number(n.y) - NODE_SIZE.height / 2 - Number(lane.y) + unitOf(actorOf(n)).height + grid.padding)), snapGrid);
    const was = lanesBefore.get(String(lane.id))!;
    if (lane.x === was.x && lane.width === was.width && lane.height === was.height) continue;
    changedLanes = true;
    await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: lane.id }, input: { x: lane.x, width: lane.width, height: lane.height } });
  }
  // What a container already in a lane received is placed under it, and its lane grows to hold it.
  await placeContentOf(currentNodes.filter((n) => n.kind === "actor" && !isChild(n) && drawnLane(n)));
  for (const [laneId, bottom] of reached) {
    const lane = lanes.find((l) => String(l.id) === laneId);
    const height = lane ? snapSize(bottom - Number(lane.y), snapGrid) : 0;
    if (!lane || height <= Number(lane.height)) continue;
    lane.height = height;
    changedLanes = true;
    await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: lane.id }, input: { height } });
  }
  if (changedLanes) {
    // Keeps the groups touching and shifts the lanes a grown one would newly cover, with their nodes.
    await settleLanes(mcl, locator, graphId, { before: lanesBefore });
    lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
    const moved = new Map((await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } })).map((n) => [String(n.id), n]));
    for (const node of currentNodes) Object.assign(node, { x: moved.get(String(node.id))?.x, y: moved.get(String(node.id))?.y });
  }
  // Actors outside every lane are placed by the levels of their flows, as in a lane, below the lanes.
  const loose = currentNodes.filter((n) => n.kind === "actor" && !isChild(n) && !laneOfNode(n));
  const looseFresh = loose.filter((n) => freshIds.has(String(n.id)));
  if (looseFresh.length) {
    const settled = loose.filter((n) => !freshIds.has(String(n.id)));
    const belowLanes = (lanes.length ? Math.max(...lanes.map((l) => Number(l.y) + Number(l.height))) + grid.padding : grid.padding) + NODE_SIZE.height / 2;
    const originX = settled.length ? Math.min(...settled.map((n) => Number(n.x))) : grid.padding + NODE_SIZE.width / 2;
    const originY = Math.max(belowLanes, settled.length ? Math.min(...settled.map((n) => Number(n.y))) : 0);
    // Nodes already there count in the levels and pull their successors away from them.
    const levels = actorLevels(loose.map(actorOf).filter(Boolean), drawnLinks);
    const maxLevel = Math.max(0, ...looseFresh.map((n) => levels.get(actorOf(n)) ?? 0));
    const spans = levelSpans(loose, levels);
    // Every node already in the graph, and the new ones just placed in a lane.
    const obstacles = currentNodes.filter((n) => !freshIds.has(String(n.id)) || laneOfNode(n));
    await placeFresh(loose, obstacles, levels, (level) => originX + (leftToRight ? sum(spans.slice(0, level)) : sum(spans.slice(level + 1, maxLevel + 1))), originY);
    await placeContentOf(loose);
  }
  // Containers outside the lanes this call fitted, and the ones that only receive content.
  await placeContentOf(currentNodes.filter((n) => n.kind === "actor" && !isChild(n)));
  // New conversions are drawn between item boxes of their actor: place the missing ones.
  const conversions = added.conversions ?? [];
  if (conversions.length) {
    const held = await run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor" });
    const heldOf = (actor: string, item: string) => held.find((h) => refId(h.actor) === actor && refId(h.item) === item);
    for (const c of conversions) {
      const actor = refId(c.actor);
      for (const item of [refId(c.from_item), refId(c.to_item)]) {
        const h = actor && item ? heldOf(actor, item) : undefined;
        if (!h) break;
        const views = await projectNodes(mcl, locator, graphId, "en");
        const node = views.find((v) => v.kind === "item_at_actor" && v.itemAtActorId === String(h.id));
        const container = views.find((v) => v.kind === "actor" && v.actorId === actor && !v.parentId);
        if (node || !container) continue;
        const offset = views.filter((v) => v.parentId === container.id).length;
        const slot = containerSlot(offset, offset + 1);
        contentNodes.push(...await placeContent(mcl, locator, graphId, "item_at_actor", [String(h.id)], { x: container.x + slot.x, y: container.y + slot.y }));
      }
    }
  }
  return [...createdNodes.map((n) => String(n.id)), ...contentNodes];
}

/**
 * The depth the layout of a graph gives to a flow, from the direction of its type
 * and the main domain of the graph, before any edge draws it.
 */
async function flowDepths(mcl: MclAccess, locator: string, graphId: string): Promise<(flow: Row) => number> {
  const query = (schema: string) => run(mcl, locator, { kind: "query", schema: `scflow.${schema}` });
  const [[graph], types, items, itemTypes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } }),
    query("flow_type"), query("item"), query("item_type"),
  ]);
  const byId = (rows: Row[]) => new Map(rows.map((row) => [String(row.id), row]));
  const typeById = byId(types), itemById = byId(items), itemTypeById = byId(itemTypes);
  return (flow) => {
    const type = typeById.get(refId(flow.type) ?? "");
    const domain = String(type?.domain ?? itemTypeById.get(refId(itemById.get(refId(flow.item) ?? "")?.type) ?? "")?.domain ?? "");
    return layoutDepth({ domain, mainDomain: String(graph?.main_domain ?? ""), direction: type?.direction as FlowTypeDirection | undefined });
  };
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
  const [actors, scopes] = await Promise.all([run(mcl, locator, { kind: "query", schema: "scflow.actor" }), run(mcl, locator, { kind: "query", schema: "scflow.scope" })]);
  const parent = containerOf(actors, scopes);
  const seen = new Set<string>();
  for (let id: string | undefined = actorId; id && !seen.has(id); id = parent.get(id)) seen.add(id);
  return seen;
}

/**
 * Makes actors inner actors of `ownerActorId`, which puts them in its interior (created when it has none); null takes
 * them out, to the scope their container is in. Refuses cycles. Returns the changed ids.
 */
export async function setParentActor(mcl: MclAccess, locator: string, actorIds: string[], ownerActorId: string | null): Promise<string[]> {
  const ancestors = ownerActorId ? await ancestorsOf(mcl, locator, ownerActorId) : new Set<string>();
  const changed: string[] = [];
  for (const id of actorIds) {
    if (ancestors.has(id)) continue;
    const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
    const actors = await run(mcl, locator, { kind: "query", schema: "scflow.actor" });
    const scope = ownerActorId ? await interiorScopeOf(mcl, locator, ownerActorId) : await outerScopeOf(id, actors, scopes);
    if (!scope) continue;
    await executeModelAction(mcl, locator, "scflow/update_actor", { id, scope });
    changed.push(id);
  }
  return changed;
}

/** The interior of an actor, created with the name of the actor when it has none. */
async function interiorScopeOf(mcl: MclAccess, locator: string, actorId: string): Promise<string> {
  const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
  const found = interiorOf(actorId, scopes);
  if (found) return found;
  const [actor] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: actorId } });
  const created = await executeModelAction(mcl, locator, "scflow/create_scope", { name: String(actor?.name ?? "Interior"), owner_actor: actorId });
  return String(created.id);
}

/** The scope of the container of an actor, where the actor goes when it leaves the container; none at the top. */
async function outerScopeOf(actorId: string, actors: Row[], scopes: Row[]): Promise<string | undefined> {
  const byId = new Map(scopes.map((s) => [String(s.id), s]));
  const container = containerOf(actors, scopes).get(actorId);
  const outer = container ? refId(actors.find((a) => String(a.id) === container)?.scope) : undefined;
  return outer ?? baseScopeOf(refId(actors.find((a) => String(a.id) === actorId)?.scope), byId);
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
    const containers = containerOf(await run(mcl, locator, { kind: "query", schema: "scflow.actor" }), await run(mcl, locator, { kind: "query", schema: "scflow.scope" }));
    const actor = await executeModelAction(mcl, locator, "scflow/create_actor", { name: await uniqueNameOf(mcl, locator, "scflow.actor", type, "Actor", (row) => containers.get(String(row.id)) === container.actorId), type: typeId, inside: container.actorId });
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
  const snapGrid = await graphGridOf(mcl, locator, graphId);
  const inputs = ids.filter((id) => !placed.has(id)).map((id, i) => ({ graph: graphId, kind, [kind]: id, ...snapPoint({ x: position.x + i * 24, y: position.y + i * 24 }, snapGrid) }));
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
 * Shift-drag of an actor node into or out of a box: moves the actor into the interior of another actor
 * (null = out of every interior). Item and transformation nodes stay with their actor.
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
  const [actors, items, actorTypes, itemTypes, tagRows, routes, routeTypes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
    optionalGraphRows(mcl, locator, "graph.tag_node_style"),
    run(mcl, locator, { kind: "query", schema: "scflow.route" }),
    run(mcl, locator, { kind: "query", schema: "scflow.route_type" }),
  ]);
  const tagStyles = tagStyleMap(tagRows);
  const group = (schema: "actor" | "item" | "route", typeSchema: string, rows: Row[], types: Row[], defaults: NodeStyle): EntityPaletteSectionView[] => {
    const typeById = new Map(types.map((t) => [String(t.id), t]));
    const itemsByType = new Map<string, PaletteNodeView[]>();
    for (const r of rows) {
      const typeId = refId(schema === "route" ? r.route_type : r.type) ?? "";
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
    ...group("route", "route_type", routes, routeTypes, ROUTE_NODE_STYLE),
  ];
}

/** Item, transformation, flow or route types on a fixed grid, sorted by label. */
export async function projectTypePalette(
  mcl: MclAccess,
  locator: string,
  schema: "item_type" | "transformation_type" | "flow_type" | "route_type",
  language: string,
  grid: { columns: number; cell: number } = { columns: 2, cell: 110 },
): Promise<PaletteNodeView[]> {
  const types = await run(mcl, locator, { kind: "query", schema: `scflow.${schema}` });
  const styleOf = (type: Row): NodeStyle => {
    // A flow type or route type has the look of its edges: a tile of its color.
    if (schema === "flow_type") return { ...FLOW_TYPE_NODE_STYLE, color: typeLook(type).color ?? FLOW_TYPE_NODE_STYLE.color };
    if (schema === "route_type") return { ...ROUTE_NODE_STYLE, color: typeLook(type).color ?? ROUTE_NODE_STYLE.color };
    return toStyle(type, schema === "item_type" ? ITEM_NODE_STYLE : TRANSFORMATION_NODE_STYLE);
  };
  return types
    .map((t) => ({ id: String(t.id), label: pick(t.name, language) || String(t.id), names: namesOf(t.name), domains: schema !== "transformation_type" ? (t.domain ? [String(t.domain)] : []) : undefined, style: styleOf(t) }))
    .sort((a, b) => a.label.localeCompare(b.label, language))
    .map((t, i) => ({ ...t, x: (i % grid.columns) * grid.cell, y: Math.floor(i / grid.columns) * grid.cell }));
}

export type PaletteTypeSchema = "actor_type" | "item_type" | "transformation_type" | "scope" | "flow_type" | "route_type";

const PALETTE_TYPE_NAMES: Record<PaletteTypeSchema, Record<string, string>> = {
  flow_type: { en: "Flow type", fr: "Type de flux" },
  route_type: { en: "Route type", fr: "Type de route" },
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
  schema: PaletteTypeSchema,
  language: string,
  /** Domain of a new item, flow or route type; "physical" when omitted. */
  domain = "physical",
): Promise<string> {
  // Domain actions require a non-empty name; the palette selects it for editing.
  const base = PALETTE_TYPE_NAMES[schema][language] ?? PALETTE_TYPE_NAMES[schema].en!;
  const taken = new Set((await run(mcl, locator, { kind: "query", schema: `scflow.${schema}` })).map((t) => pick(t.name, language)));
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base} ${i}`;
  const created = await executeModelAction(mcl, locator, `scflow/create_${schema}`, {
    name: { [language]: name }, ...(schema === "item_type" || schema === "flow_type" || schema === "route_type" ? { domain } : {}),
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
export async function graphTargetOf(mcl: MclAccess, locator: string, graphId: string, entityId: string, shown?: { nodes: GraphNodeView[]; edges: GraphEdgeView[] }): Promise<AnnotationTarget | null> {
  const nodes = shown?.nodes ?? await projectNodes(mcl, locator, graphId, "en");
  const node = nodes.find((n) => (n.kind === "actor" && n.actorId === entityId) || n.itemAtActorId === entityId || n.transformationId === entityId);
  if (node) return { type: "node", id: node.id };
  const edges = shown?.edges ?? await projectEdges(mcl, locator, graphId, "en", nodes);
  const edge = edges.find((e) => (e.kind === "flow" && e.flowId === entityId) || (e.kind === "flow_group" && e.flowIds?.includes(entityId)) || (e.kind === "conversion" && e.conversionId === entityId));
  if (edge) return { type: "edge", id: edge.id };
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  const lane = lanes.find((l) => refId(l.scope) === entityId);
  return lane ? { type: "lane", id: String(lane.id) } : null;
}

/** Annotations of a graph; those whose note or target is gone are hidden, nothing is written. */
export async function projectAnnotations(mcl: MclAccess, locator: string, graphId: string, language: string, shown?: { nodes: GraphNodeView[]; edges: GraphEdgeView[] }): Promise<GraphAnnotationView[]> {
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
    const target = await graphTargetOf(mcl, locator, graphId, entity, shown);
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
  lineStyle?: EdgeLineStyle;
}

export interface GraphLegendSectionView {
  id: string;
  title: string;
  items: GraphLegendItemView[];
}

/** Titles of the legend sections, in the language shown. */
export interface LegendTitles {
  actorTypes: string;
  itemTypes: string;
  transformationTypes: string;
  flowTypes: string;
  routeTypes: string;
  nodeTags: string;
  edgeTags: string;
}

export const LEGEND_TITLES: LegendTitles = {
  actorTypes: "Actors", itemTypes: "Items", transformationTypes: "Transformations", flowTypes: "Flows", routeTypes: "Routes", nodeTags: "Tags", edgeTags: "Link tags",
};

/**
 * Legend of a graph: one entry per type shown (actor, item, transformation,
 * flow and route types, with the look of the type), then one per tag style
 * applied, on nodes and on edges.
 */
export async function projectLegend(
  mcl: MclAccess,
  locator: string,
  nodes: GraphNodeView[],
  edges: GraphEdgeView[],
  language: string,
  titles: LegendTitles = LEGEND_TITLES,
): Promise<GraphLegendSectionView[]> {
  const [actorTypes, itemTypes, transformationTypes, flowTypes, routeTypes, nodeStyles, edgeStyles] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.flow_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.route_type" }),
    optionalGraphRows(mcl, locator, "graph.tag_node_style"),
    optionalGraphRows(mcl, locator, "graph.tag_edge_style"),
  ]);
  const sections: GraphLegendSectionView[] = [];
  const section = (id: string, title: string, items: GraphLegendItemView[]) => {
    if (items.length) sections.push({ id, title, items: items.sort((a, b) => a.label.localeCompare(b.label, language)) });
  };
  const shownOf = (types: Row[], ids: Array<string | undefined>) => {
    const shown = new Set(ids);
    return types.filter((t) => shown.has(String(t.id)));
  };
  const nodeEntries = (id: string, title: string, types: Row[], kind: GraphNodeView["kind"], defaults: NodeStyle) => section(id, title,
    shownOf(types, nodes.filter((n) => n.kind === kind).map((n) => n.typeId)).map((type) => {
      const style = toStyle(type, defaults);
      return { id: `type:${String(type.id)}`, label: pick(type.name, language), kind: "node", shape: style.shape, icon: style.icon ? { name: style.icon, variant: style.iconVariant } : undefined, color: style.color };
    }));
  const edgeEntries = (id: string, title: string, types: Row[], ids: Array<string | undefined>) => section(id, title,
    shownOf(types, ids).map((type) => {
      const look = typeLook(type);
      return { id: `type:${String(type.id)}`, label: pick(type.name, language), kind: "edge", color: look.color, lineStyle: look.lineStyle };
    }));
  nodeEntries("actor_types", titles.actorTypes, actorTypes, "actor", DEFAULT_NODE_STYLE);
  nodeEntries("item_types", titles.itemTypes, itemTypes, "item_at_actor", ITEM_NODE_STYLE);
  nodeEntries("transformation_types", titles.transformationTypes, transformationTypes, "transformation", TRANSFORMATION_NODE_STYLE);
  edgeEntries("flow_types", titles.flowTypes, flowTypes, edges.map((e) => e.flowTypeId));
  edgeEntries("route_types", titles.routeTypes, routeTypes, edges.map((e) => e.routeTypeId));

  const tagEntries = <T extends { tagStyleId?: string }>(styles: Row[], views: T[], look: (view: T) => Omit<GraphLegendItemView, "id" | "label">) => {
    const labels = new Map(styles.map((s) => [String(s.id), pick(s.name, language) || String(s.tag ?? "")]));
    const items = new Map<string, GraphLegendItemView>();
    for (const view of views) {
      if (view.tagStyleId && !items.has(view.tagStyleId)) items.set(view.tagStyleId, { id: `tag:${view.tagStyleId}`, label: labels.get(view.tagStyleId) ?? "", ...look(view) });
    }
    return [...items.values()];
  };
  section("node_tags", titles.nodeTags, tagEntries(nodeStyles, nodes, (n) => ({ kind: "node", shape: n.style.shape, icon: n.style.icon ? { name: n.style.icon, variant: n.style.iconVariant } : undefined, color: n.style.color })));
  section("edge_tags", titles.edgeTags, tagEntries(edgeStyles, edges, (e) => ({ kind: "edge", color: e.color, lineStyle: e.lineStyle })));
  return sections;
}

export { addRouteStops, createRouteFromGroup, createRouteThroughActors, edgeFlowRows, inspectRoute, routeName, setFlowsRoute, type EdgeFlowRow } from "./routes";
export { targetsFromGraph, targetsFromSelection, impactLines, inspectDelete, deleteTargets, type DeleteTarget, type DeleteSchema, type GraphDeleteImpact } from "./delete";
