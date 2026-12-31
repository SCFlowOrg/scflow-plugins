/**
 * Graph views of an SCFLOW model. Pure functions over an injected MclAccess +
 * locator (no kernel, no React). Register the schemas after
 * `@scfloworg/module-scflow-core`, whose schemas these reference.
 */
import type { MclAccess } from "@scfloworg/core";
import { getCommonFlowDomains } from "@scfloworg/module-scflow-core";
import { namedReferences, nameScopesOf } from "names-core";
import { executeModelAction, runRecords } from "./modelActions";
import { routeForFlow } from "./routes";
import { SCFLOW_MODULE } from "./scflowModule";
export { executeModelAction } from "./modelActions";
import { applyLaneMoves, laneGroupOf, settleLanes, type LaneBox } from "./laneGroups";
export { arrangeLaneGroups, settleLaneGeometry, arrangeGroupedLanes, nameGroupsOfGesture, reindexGroupsByPosition, type LaneBox } from "./laneGroups";
import schemasYaml from "./module.yaml";
export { SCFLOW_MODULE } from "./scflowModule";
import { graphActorOf, graphPaletteContext, graphRouteOf, nodeLanes, pageOf, scopeLaneOf, type Page } from "./context";
import { placeRouteContent } from "./routeGraph";
export { placeRouteContent, routeStopActors } from "./routeGraph";
import { flowViewId, lineViewId } from "./edgeGroups";
import { edgeDrawn, junctionViewId, lineLinks, nodeTransformations } from "./transformations";
export { edgeDrawn, junctionViewId, lineLinks, nodeTransformations, setTransformationNode, transformationDisplays, withoutJunctions } from "./transformations";
export { flowViewId, groupFlows, groupViewId, legViewId, lineViewId, namesLabel, withFlowCount, type DrawnFlow, type EdgeGrouping, type FlowGroup, type GroupKey, type RouteFacts, type RouteLeg } from "./edgeGroups";
import { projectEdges, typeLook, type EdgeLineStyle, type GraphEdgeView } from "./edges";
import { routeTypeIcon } from "./icons";
export { defaultRoutings, type DefaultRouting, type RoutingEdge, type RoutingNode } from "./routing";
export { projectEdges, ensureEdgeRecord, shapeEdge, resetEdges, recordOfView, geometryOf, typeLook, GEOMETRY_FIELDS, type EdgeGeometry, type EdgeLineStyle, type EdgeLook, type EdgeRouting, type GeometryInput, type GraphEdgeKind, type GraphEdgeView } from "./edges";
export { flowSideAt, flowsOfEdge, flowsWithEnds } from "./reconnect";
export { layoutDepth, type DepthInput, type FlowTypeDirection, type LayoutCorrection } from "./depth";
import { graphGridOf, snapPoint, snapSize } from "./grid";
export { graphGridOf, snapPoint, NO_GRID, type GraphGridView } from "./grid";
import { productGraphIds, productItemsOf, productLayoutOf, productNodes, productLineage } from "./productGraph";
import { bomPlaces, bomTree } from "./productBom";
export { productGraphIds, productItemsOf, productLayoutOf, productLineage, productViewOf } from "./productGraph";
export { bomTree, type BomModel, type BomNode } from "./productBom";
export { lineageOf, type Lineage, type LineageModel, type LineageView } from "./lineage";
import { contentLayout, type ContentFlows, type ContentLayout } from "./contentLayout";
import { arrangeFirstNetwork, arrangeGraph } from "./arrange";
import { actorLevels, materialLinks, contentGrid, contentSlot, forwardLinks, scopesAlongFlow, DEFAULT_LANE_WIDTH, DEFAULT_LANE_HEIGHT, HORIZONTAL_LANE_LENGTH, LANE_GAP, LANE_HEADER, NODE_GAP, NODE_SIZE } from "./placement";
import { layoutDepth, type FlowTypeDirection } from "./depth";
import { actorLinks } from "./arrange";
import { alignStacks, orderStacks, type PlacedStack } from "./stackOrder";
import { actorGroups, gather } from "./tagGroups";
export { arrangeGraph, actorLinks, type ArrangeCell } from "./arrange";
export { lanesFilteredOut } from "./domains";
export { freeRevealed } from "./unmask";
export { matchesNodeMetrics, NODE_GAP, NODE_SIZE } from "./placement";
export { showEntities, hideEntities, setActorContent, ensureNodeRecord, lackingContent, type ContentEntities, type HeldTarget } from "./content";
export { nodeTargetOf, contentOfNodes, edgeTargetOf, edgesOfTarget, type NodeTarget, type EdgeTarget } from "./targets";
export { describeGraph, type GraphDescription } from "./describe";
export { convertLegacyDump, type ConvertedDocument, type ConvertibleModule, type DroppedData } from "./convert";
export { viewKeyOfActor, viewKeyOfRoute, ACTOR_GRAPH_REFUSAL, ROUTE_GRAPH_REFUSAL } from "./pages";
import { ACTOR_GRAPH_REFUSAL, ROUTE_GRAPH_REFUSAL } from "./pages";
export { assistantContext, findScope, readScope, type PageSelection, type ScopeReading } from "./assistantContext";
export { graphActorOf, graphContext, graphPaletteContext, graphRouteOf, nodeLanes, scopeLaneOf } from "./context";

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


/**
 * The graph shown by default: the first flow_graph that is not of a product, created when none exists. With `items`,
 * the graph of a view that follows them. With `actor`, a graph that shows the inside of that actor.
 */
export async function ensureGraph(mcl: MclAccess, locator: string, defaultName = "Graph", orientation: FlowDirection = "left-to-right", viewKey?: string, actor?: string, items: readonly string[] = [], route?: string): Promise<string> {
  const existing = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph" });
  const products = await productGraphIds(mcl, locator);
  const matching = viewKey ? existing.find((graph) => graph.view_key === viewKey) : items.length ? undefined : existing.find((graph) => !products.has(String(graph.id)));
  if (matching) return String(matching.id);
  // Adopt an unassigned legacy graph for the first view only; later views start empty.
  const legacy = !items.length && viewKey?.endsWith(":1") ? existing.find((graph) => !graph.view_key) : undefined;
  if (legacy) {
    await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: legacy.id }, input: { view_key: viewKey, ...(actor ? { actor } : {}), ...(route ? { route } : {}) } });
    return String(legacy.id);
  }
  const network = !actor && !route && !items.length;
  const [created] = await run(mcl, locator, {
    kind: "create",
    schema: "graph.flow_graph",
    // A new graph has its grid on, without dots, and a new network graph shows the physical domain only; the graphs
    // already there keep theirs.
    input: { name: { en: defaultName }, orientation, grid: true, grid_visible: false, ...(network ? { domains: ["physical"] } : {}), ...(actor && !items.length ? { actor } : {}), ...(route && !actor && !items.length ? { route } : {}), ...(viewKey ? { view_key: viewKey } : {}) },
  });
  if (!created) throw new Error("Graph creation returned no record");
  for (const item of items) await run(mcl, locator, { kind: "create", schema: "graph.graph_product", input: { graph: String(created.id), item } });
  return String(created.id);
}

export async function findGraph(mcl: MclAccess, locator: string, viewKey?: string): Promise<string | null> {
  const existing = await optionalGraphRows(mcl, locator, "graph.flow_graph");
  const products = viewKey ? new Set<string>() : await productGraphIds(mcl, locator);
  const graph = viewKey
    ? existing.find((record) => record.view_key === viewKey) ?? (viewKey.endsWith(":1") ? existing.find((record) => !record.view_key) : undefined)
    : existing.find((record) => !products.has(String(record.id)));
  return graph ? String(graph.id) : null;
}

/** Whether a graph shows nothing yet: no node and no lane. */
export async function isGraphEmpty(mcl: MclAccess, locator: string, graphId: string): Promise<boolean> {
  for (const schema of ["graph.graph_node", "graph.graph_lane"]) {
    if ((await run(mcl, locator, { kind: "query", schema, filters: { graph: graphId } })).length) return false;
  }
  return true;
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
 * Gives an actor the scope of a lane; `null`, out of every lane, removes its scope. No-op when the actor already has
 * that scope. A lane always has a scope: a lane without one is ignored.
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
  if (!actor || (refId(actor.scope) ?? null) === (laneScope ?? null)) return;
  await executeModelAction(mcl, locator, "scflow/update_actor", { id: actorId, scope: laneScope ?? null });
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
  if (created.length) await showOpenContent(mcl, locator, graphId, actorIds);
  return created;
}

/** Draws in the actors that are open what they use and the graph lacks; what is there keeps its place. */
async function showOpenContent(mcl: MclAccess, locator: string, graphId: string, actorIds: string[]): Promise<void> {
  await placeInGraph(mcl, locator, graphId, { open: actorIds });
}

/** Removes nodes from a graph only; the actors stay. The geometry of their edges is kept. */
export async function removeNodes(mcl: MclAccess, locator: string, graphId: string, nodeIds: string[]) {
  if (nodeIds.length === 0) return;
  await run(mcl, locator, { kind: "delete", schema: "graph.graph_node", filters: { graph: graphId, or: nodeIds.map((id) => ({ id })) } });
}

/**
 * Cascade removal of lanes from their graph only: the lanes, and the nodes of
 * the actors of their scopes with the held-item and
 * transformation nodes inside them. Business records (scope, actors, flows,
 * items) stay in the model.
 */
export async function removeLanes(mcl: MclAccess, locator: string, laneIds: string[]) {
  if (laneIds.length === 0) return;
  const laneSet = new Set(laneIds);
  const lanes = (await run(mcl, locator, { kind: "query", schema: "graph.graph_lane" })).filter((l) => laneSet.has(String(l.id)));
  if (!lanes.length) return;
  const [actors, held, transformations] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.held_item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation" }),
  ]);
  for (const graphId of new Set(lanes.map((l) => refId(l.graph) ?? "").filter(Boolean))) {
    const own = lanes.filter((l) => refId(l.graph) === graphId);
    const scopes = new Set(own.map((l) => refId(l.scope)).filter(Boolean));
    const actorSet = new Set(actors.filter((a) => scopes.has(refId(a.scope))).map((a) => String(a.id)));
    const heldSet = new Set(held.filter((h) => actorSet.has(refId(h.holder) ?? "")).map((h) => String(h.id)));
    const trSet = new Set(transformations.filter((t) => actorSet.has(refId(t.holder) ?? "")).map((t) => String(t.id)));
    const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
    const doomed = nodes.filter((n) => actorSet.has(refId(n.actor) ?? "")
      || heldSet.has(refId(n.held_item) ?? "") || trSet.has(refId(n.transformation) ?? "")).map((n) => String(n.id));
    await removeNodes(mcl, locator, graphId, doomed);
    await run(mcl, locator, { kind: "delete", schema: "graph.graph_lane", filters: { or: own.map((l) => ({ id: String(l.id) })) } });
  }
}

export interface NodeStyle {
  color: string;
  icon: string;
  /** Absent is automatic: the shell draws outline, or the silhouette of a node without a shape. */
  iconVariant?: "outline" | "silhouette";
  shape: "none" | "round-rectangle" | "rectangle" | "ellipse" | "diamond" | "hexagon";
  /** Absent is automatic: inside, or below the icon of a node without a shape. */
  labelPosition?: "inside" | "above" | "below";
}

export const DEFAULT_NODE_STYLE: NodeStyle = {
  color: "#3b82f6",
  icon: "",
  shape: "round-rectangle",
};

/** Actor of a flow endpoint: an actor node, or the holder of an item node. */
function flowActorOf(node: GraphNodeView | undefined): string | undefined {
  if (!node) return undefined;
  if (node.kind === "actor") return node.actorId;
  if (node.kind === "held_item") return node.ownerActorId;
  return undefined;
}

/** What a gesture from `source` to `target` creates; null when refused. */
export type EdgeIntent =
  | { kind: "flow"; source: string; destination: string; item?: string; fromHeld?: string; toHeld?: string }
  | { kind: "transformation_line"; role: "consumed" | "produced"; transformation: string; heldItem: string }
  /** A link between two held items of one holder: a transformation created or completed. */
  | { kind: "step"; holder: string; fromHeld: string; toHeld: string };

/** The transformation a node stands for: its node, or its junction. */
const transformationOf = (node: GraphNodeView): string | undefined => node.transformationId ?? node.junctionOf;

export function classifyEdge(nodes: GraphNodeView[], source: string, target: string): EdgeIntent | null {
  if (!source || !target || source === target) return null;
  const from = nodes.find((n) => n.id === source);
  const to = nodes.find((n) => n.id === target);
  if (!from || !to) return null;
  const sameOwner = !!from.ownerActorId && from.ownerActorId === to.ownerActorId;
  if (from.kind === "held_item" && transformationOf(to)) {
    return sameOwner ? { kind: "transformation_line", role: "consumed", transformation: transformationOf(to)!, heldItem: from.heldItemId! } : null;
  }
  if (transformationOf(from) && to.kind === "held_item") {
    return sameOwner ? { kind: "transformation_line", role: "produced", transformation: transformationOf(from)!, heldItem: to.heldItemId! } : null;
  }
  if (from.kind === "held_item" && to.kind === "held_item" && sameOwner) {
    // Two held items: the same item is fine under two names, the same held item twice is not.
    if (!from.heldItemId || !to.heldItemId || from.heldItemId === to.heldItemId) return null;
    return { kind: "step", holder: from.ownerActorId!, fromHeld: from.heldItemId, toHeld: to.heldItemId };
  }
  const a = flowActorOf(from);
  const b = flowActorOf(to);
  if (!a || !b || a === b) return null;
  // A flow moves items without changing them: two different items cannot be linked.
  const items = [...new Set([from.itemId, to.itemId].filter((i): i is string => !!i))];
  if (items.length > 1) return null;
  const held = from.kind === "held_item" && to.kind === "held_item" && from.heldItemId && to.heldItemId
    ? { fromHeld: from.heldItemId, toHeld: to.heldItemId } : {};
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
 * The type of a transformation a gesture creates: the one of the latest
 * transformation of its holder, else the first type by name.
 */
export async function defaultTransformationType(mcl: MclAccess, locator: string, actorId: string): Promise<string | null> {
  const own = await run(mcl, locator, { kind: "query", schema: "scflow.transformation", filters: { holder: actorId } });
  const last = own.length ? refId(own[own.length - 1]!.type) : undefined;
  if (last) return last;
  const types = await run(mcl, locator, { kind: "query", schema: "scflow.transformation_type" });
  types.sort((x, y) => pick(x.name, "en").localeCompare(pick(y.name, "en")));
  return types[0] ? String(types[0].id) : null;
}

/**
 * Creates what the endpoints of a gesture imply: one flow (when the actors share
 * a domain), a transformation line, or a transformation (item -> item in one holder).
 * No edge record: edges are drawn from the model. Returns the view id of what
 * was created; a flow is named `flow~<id>`, drawn by its own line, a group or a leg.
 */
export async function createEdge(mcl: MclAccess, locator: string, graphId: string, source: string, target: string, flowTypeId?: string): Promise<string[]> {
  const ends = (await projectNodes(mcl, locator, graphId, "en")).filter((n) => n.id === source || n.id === target);
  // A bill of materials is read only.
  if (ends.some((n) => n.bom)) return [];
  const created = await createOfGesture(mcl, locator, graphId, source, target, flowTypeId);
  if (created.length) await showOpenContent(mcl, locator, graphId, ends.flatMap((n) => n.actorId ?? n.ownerActorId ?? []));
  return created;
}

/**
 * What a gesture creates on the graph of a route: a line of one of its transformations, a transformation between two
 * of its held items, or a flow of the route between two held items, one in a box at least. An actor with no held item shown
 * stands for its box. Two boxes are refused.
 */
export function classifyRouteEdge(nodes: GraphNodeView[], routeId: string, source: string, target: string): EdgeIntent | null {
  const from = nodes.find((n) => n.id === source);
  const to = nodes.find((n) => n.id === target);
  if (!from || !to || from === to) return null;
  if (transformationOf(from) || transformationOf(to)) {
    const [transformation, held, role] = transformationOf(from) ? [from, to, "produced" as const] : [to, from, "consumed" as const];
    return transformation.ownerActorId === routeId && held.heldItemId
      ? { kind: "transformation_line", role, transformation: transformationOf(transformation)!, heldItem: held.heldItemId } : null;
  }
  if (from.kind !== "held_item" && to.kind !== "held_item") return null;
  const a = flowActorOf(from), b = flowActorOf(to);
  if (!a || !b) return null;
  const items = [...new Set([from.itemId, to.itemId].filter((i): i is string => !!i))];
  if (a === routeId && b === routeId) {
    return from.heldItemId === to.heldItemId ? null : { kind: "step", holder: routeId, fromHeld: from.heldItemId!, toHeld: to.heldItemId! };
  }
  if (items.length > 1 || (from.heldItemId && from.heldItemId === to.heldItemId)) return null;
  if (a === b && !(from.heldItemId && to.heldItemId)) return null;
  return {
    kind: "flow", source: a, destination: b, item: items[0],
    ...(from.heldItemId ? { fromHeld: from.heldItemId } : {}), ...(to.heldItemId ? { toHeld: to.heldItemId } : {}),
  };
}

/**
 * A link from one held item of a holder to another. The produced side decides, as in a bill of materials: the one
 * transformation that produces the target gets the source as an input; with none, or several, a new one is created.
 * Returns the view id of the input line.
 */
async function createStep(mcl: MclAccess, locator: string, graphId: string, { holder, fromHeld, toHeld }: Extract<EdgeIntent, { kind: "step" }>): Promise<string[]> {
  const [transformations, lines, held, items] = await Promise.all(["scflow.transformation", "scflow.transformation_line", "scflow.held_item", "scflow.item"]
    .map((schema) => run(mcl, locator, { kind: "query", schema }))) as [Row[], Row[], Row[], Row[]];
  const own = new Set(transformations.filter((t) => refId(t.holder) === holder).map((t) => String(t.id)));
  const producers = [...new Set(lines.filter((line) => line.role === "produced" && refId(line.held_item) === toHeld && own.has(refId(line.transformation) ?? ""))
    .map((line) => refId(line.transformation)!))];
  let transformation = producers.length === 1 ? producers[0]! : undefined;
  if (transformation && lines.some((line) => line.role !== "produced" && refId(line.transformation) === transformation && refId(line.held_item) === fromHeld)) return [];
  const connect = (role: "consumed" | "produced", heldItem: string) =>
    executeModelAction(mcl, locator, "scflow/connect_transformation_line", { transformation, role, held_item: heldItem });
  const created = !transformation;
  if (!transformation) {
    const type = await defaultTransformationType(mcl, locator, holder)
      ?? String((await executeModelAction(mcl, locator, "scflow/create_transformation_type", { name: { en: "Transformation", fr: "Transformation" } })).id);
    // Named after the item produced, numbered when the holder has that name already.
    const item = items.find((row) => row.id === refId(held.find((h) => h.id === toHeld)?.item));
    const name = await uniqueNameOf(mcl, locator, "scflow.transformation", item, "Transformation", (row) => refId(row.holder) === holder);
    transformation = String((await executeModelAction(mcl, locator, "scflow/create_transformation", { name, type, holder })).id);
  }
  const line = await connect("consumed", fromHeld);
  if (created) await connect("produced", toHeld);
  await recordTransformationNodes(mcl, locator, graphId, [transformation]);
  return [lineViewId(String(line.id))];
}

/**
 * Records the node of those of `ids` that a graph draws as a node and has none for, between the items it shows of
 * them: a transformation that stops being edges appears where its edges joined.
 */
export async function recordTransformationNodes(mcl: MclAccess, locator: string, graphId: string, ids: readonly string[]): Promise<void> {
  if (!ids.length || (await productItemsOf(mcl, locator, graphId)).length) return;
  const [nodes, lines] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" }),
  ]);
  const drawn = edgeDrawn(lines, await nodeTransformations(mcl, locator, graphId));
  const grid = await graphGridOf(mcl, locator, graphId);
  const input = [...new Set(ids)].flatMap((id) => {
    if (drawn.has(id) || nodes.some((node) => refId(node.transformation) === id)) return [];
    const own = new Set(lines.filter((line) => refId(line.transformation) === id).map((line) => refId(line.held_item)));
    const around = nodes.filter((node) => own.has(refId(node.held_item)));
    if (!around.length) return [];
    const mean = (axis: "x" | "y") => around.reduce((sum, node) => sum + Number(node[axis] ?? 0), 0) / around.length;
    return [{ graph: graphId, kind: "transformation", transformation: id, ...snapPoint({ x: mean("x"), y: mean("y") }, grid) }];
  });
  if (input.length) await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input });
}

/** A flow of the route of a graph, from the gesture that links two of its ends. */
async function createRouteFlow(mcl: MclAccess, locator: string, routeId: string, intent: Extract<EdgeIntent, { kind: "flow" }>, flowTypeId?: string): Promise<string[]> {
  const item = intent.item!;
  const domain = String((await itemDomains(mcl, locator, [item])).get(item) ?? "");
  if (flowTypeId) {
    const types = await run(mcl, locator, { kind: "query", schema: "scflow.flow_type" });
    const typeDomain = String(types.find((t) => String(t.id) === flowTypeId)?.domain ?? "");
    if (typeDomain !== domain) throw new Error(`The selected flow type is of the ${typeDomain} domain, and the item is of the ${domain} one`);
  }
  const [held, flows] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.held_item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.flow" }),
  ]);
  const nameOfHeld = (id: string | undefined) => String(held.find((h) => String(h.id) === id)?.name ?? "");
  // An end given by its actor holds the item with no name.
  const heldAt = (holder: string, id: string | undefined) => id ?? held.find((h) => refId(h.holder) === holder && refId(h.item) === item && !h.name)?.id;
  const from = heldAt(intent.source, intent.fromHeld), to = heldAt(intent.destination, intent.toHeld);
  if (from && to && flows.some((f) => refId(f.from_held_item) === from && refId(f.to_held_item) === to && refId(f.route) === routeId)) return [];
  const flow = await executeModelAction<Row>(mcl, locator, "scflow/create_flow", {
    ...(intent.fromHeld && intent.toHeld
      ? { from_held_item: intent.fromHeld, to_held_item: intent.toHeld }
      : { source: intent.source, destination: intent.destination, item, source_name: nameOfHeld(intent.fromHeld), destination_name: nameOfHeld(intent.toHeld) }),
    route: routeId, ...(flowTypeId ? { type: flowTypeId } : {}),
  });
  return [flowViewId(String(flow.id))];
}

async function createOfGesture(mcl: MclAccess, locator: string, graphId: string, source: string, target: string, flowTypeId?: string): Promise<string[]> {
  const routeId = await graphRouteOf(mcl, locator, graphId);
  const intent = routeId
    ? classifyRouteEdge(await projectNodes(mcl, locator, graphId, "en"), routeId, source, target)
    : await edgeIntent(mcl, locator, graphId, source, target);
  if (!intent) return [];
  if (routeId && intent.kind === "flow") return createRouteFlow(mcl, locator, routeId, intent, flowTypeId);
  if (intent.kind === "transformation_line") {
    const line = await executeModelAction(mcl, locator, "scflow/connect_transformation_line", {
      transformation: intent.transformation, role: intent.role, held_item: intent.heldItem,
    });
    await recordTransformationNodes(mcl, locator, graphId, [intent.transformation]);
    return [lineViewId(String(line.id))];
  }
  if (intent.kind === "step") return createStep(mcl, locator, graphId, intent);
  const common = await getCommonFlowDomains(mcl, locator, intent);
  if (common.length === 0) return [];
  if (intent.item) {
    // Item gesture: one new flow carrying the item; create_flow checks domains and the parent/child rule.
    const domain = (await itemDomains(mcl, locator, [intent.item])).get(intent.item);
    if (typeof domain !== "string" || !common.includes(domain)) return [];
  }
  // A new flow takes the given type: the item picked for it is of its domain, or the gesture is refused.
  let domains = common;
  if (flowTypeId) {
    const types = await run(mcl, locator, { kind: "query", schema: "scflow.flow_type" });
    const domain = String(types.find((t) => String(t.id) === flowTypeId)?.domain ?? "");
    domains = common.filter((d) => d === domain);
    if (!domains.length) throw new Error(`The selected flow type is of the ${domain} domain, which these two actors do not share`);
  }
  // A flow always carries an item: the one of the gesture, else one the actors share and no flow carries yet.
  const item = intent.item ?? await itemForFlow(mcl, locator, intent.source, intent.destination, domains);
  if (!item) return [];
  // The flow takes the route that already links the two actors.
  const onRoute = await routeForFlow(mcl, locator, intent.source, intent.destination, item);
  // Two flows cannot link the same two held items off a route or on the same one: the gesture is refused when one does.
  if (await flowExists(mcl, locator, intent, item, onRoute)) return [];
  const flow = await executeModelAction<Row>(mcl, locator, "scflow/create_flow", intent.fromHeld && intent.toHeld
    ? { from_held_item: intent.fromHeld, to_held_item: intent.toHeld, ...(onRoute ? { route: onRoute } : {}), ...(flowTypeId ? { type: flowTypeId } : {}) }
    : { source: intent.source, destination: intent.destination, item, ...(onRoute ? { route: onRoute } : {}), ...(flowTypeId ? { type: flowTypeId } : {}) });
  return [flowViewId(String(flow.id))];
}

/** Whether a flow, off any route or on the given one, already links the held items a gesture would link, with no name. */
async function flowExists(mcl: MclAccess, locator: string, intent: Extract<EdgeIntent, { kind: "flow" }>, item: string, routeId?: string): Promise<boolean> {
  const [flows, held] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.flow" }),
    run(mcl, locator, { kind: "query", schema: "scflow.held_item" }),
  ]);
  const heldOf = (actor: string) => held.find((h) => refId(h.holder) === actor && refId(h.item) === item && !h.name)?.id;
  const [from, to] = intent.fromHeld && intent.toHeld ? [intent.fromHeld, intent.toHeld] : [heldOf(intent.source), heldOf(intent.destination)];
  return !!from && !!to && flows.some((f) => refId(f.from_held_item) === from && refId(f.to_held_item) === to && (!refId(f.route) || refId(f.route) === routeId));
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
    run(mcl, locator, { kind: "query", schema: "scflow.held_item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.flow" }),
  ]);
  const carried = new Set(flows.filter((f) => f.source === source && f.destination === destination).map((f) => refId(f.item)));
  const typeDomain = new Map(types.map((t) => [String(t.id), t.domain]));
  const holders = (itemId: string) => new Set(held.filter((h) => refId(h.item) === itemId).map((h) => refId(h.holder)));
  const rank = (item: Row) => { const who = holders(String(item.id)); return (who.has(source) && who.has(destination)) ? 0 : (who.has(source) || who.has(destination)) ? 1 : 2; };
  return items
    .filter((item) => domains.includes(String(typeDomain.get(refId(item.type) ?? ""))) && !carried.has(String(item.id)))
    .sort((x, y) => rank(x) - rank(y) || pick(x.name, "en").localeCompare(pick(y.name, "en")))[0]?.id as string | undefined;
}

/**
 * A flow carrying an item, created by dropping the item on an edge: between the
 * actors of a grouped edge or of a flow, in their direction, or between the two
 * stops of a leg and on its route. The flow takes the given type; else a typed
 * group gives its own when the item is of its domain. Returns the view id of the flow, or null when the edge
 * cannot take it.
 */
export async function createFlowOnEdge(mcl: MclAccess, locator: string, graphId: string, view: GraphEdgeView, itemId: string, nodes: GraphNodeView[], flowTypeId?: string): Promise<string | null> {
  const actorOf = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.kind === "actor" ? node.actorId : node?.ownerActorId;
  };
  const [source, destination] = view.kind === "route_leg" && view.stopActors ? view.stopActors : [actorOf(view.source), actorOf(view.target)];
  if (!source || !destination || (view.kind !== "flow_group" && view.kind !== "route_leg" && view.kind !== "flow")) return null;
  const routeId = view.kind === "route_leg" ? view.routeId : await graphRouteOf(mcl, locator, graphId) ?? await routeForFlow(mcl, locator, source, destination, itemId);
  const groupType = view.kind !== "route_leg" && view.flowTypeId && (await itemDomains(mcl, locator, [itemId])).get(itemId) === view.domain ? view.flowTypeId : undefined;
  const type = flowTypeId ?? groupType;
  const flow = await executeModelAction<Row>(mcl, locator, "scflow/create_flow", {
    source, destination, item: itemId, ...(routeId ? { route: routeId } : {}), ...(type ? { type } : {}),
  });
  await showOpenContent(mcl, locator, graphId, [source, destination]);
  return flowViewId(String(flow.id));
}

/**
 * Gives a flow type to the flows an edge draws: the flow of a line, the flows
 * of a group, or those of a route of the domain of the type. The model refuses
 * a type of another domain on a line or a group. Returns whether a flow was
 * typed.
 */
export async function setEdgeFlowType(mcl: MclAccess, locator: string, view: GraphEdgeView, flowTypeId: string): Promise<boolean> {
  let flowIds = view.kind === "flow" ? (view.flowId ? [view.flowId] : []) : view.flowIds ?? [];
  if (view.kind === "route_leg") {
    const [flows, types] = await Promise.all([
      run(mcl, locator, { kind: "query", schema: "scflow.flow" }),
      run(mcl, locator, { kind: "query", schema: "scflow.flow_type" }),
    ]);
    const domain = types.find((t) => String(t.id) === flowTypeId)?.domain;
    const own = flows.filter((f) => flowIds.includes(String(f.id)));
    const domains = await itemDomains(mcl, locator, own.flatMap((f) => refId(f.item) ?? []));
    flowIds = own.filter((f) => domains.get(refId(f.item) ?? "") === domain).map((f) => String(f.id));
  }
  for (const id of flowIds) await executeModelAction(mcl, locator, "scflow/update_flow", { id, type: flowTypeId });
  return flowIds.length > 0;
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
  const style: NodeStyle = {
    color: (row.color as string) || d.color,
    icon: typeof row.icon === "string" && (!sparseOverride || row.icon !== "") ? row.icon : d.icon,
    shape: (row.shape as NodeStyle["shape"]) || d.shape,
  };
  const iconVariant = (row.icon_variant as NodeStyle["iconVariant"]) || d.iconVariant;
  const labelPosition = (row.label_position as NodeStyle["labelPosition"]) || d.labelPosition;
  // Documents saved when these two were the defaults hold them without anyone having chosen them.
  if (style.shape === "none" && style.icon && iconVariant === "outline" && labelPosition === "inside") return style;
  return { ...style, ...(iconVariant ? { iconVariant } : {}), ...(labelPosition ? { labelPosition } : {}) };
}

export interface GraphNodeView {
  /** Actor node: its actor holds an item or has a transformation, which its box can show. */
  hasContent?: boolean;
  /** Actor node: this graph shows the actor without its content. */
  closed?: boolean;
  /** Label size set on this node; the graph default when absent. */
  fontSize?: number;
  id: string;
  /** `boundary`: an open, declared or, on the graph of an actor, linked side of a held item; computed, never stored. */
  kind: "actor" | "held_item" | "transformation" | "junction" | "boundary";
  /** Junction: the transformation whose edges join there, and the edge it sits on when it has one input and one output. */
  junctionOf?: string;
  junctionEdge?: string;
  /** Boundary node: the held item node it stands by, which side, and whether nothing declares it. */
  boundaryOf?: string;
  /** Boundary node: the held item it stands by. */
  boundaryHeld?: string;
  /** The source or the demand a declared boundary mark stands for. */
  declarationId?: string;
  /** Mark of the graph of an actor: the other actors the held item is linked to on that side. */
  linkedActors?: Array<{ id: string; name: string }>;
  /** Mark of a route-end flow: the routes the held item feeds, or is fed by, on that side. */
  linkedRoutes?: Array<{ id: string; name: string }>;
  /** The flows a mark of other actors or of routes stands for: dropping it on a held item redirects them. */
  flowIds?: string[];
  /** Node of a bill of materials: the node above it, and whether it is made or comes from elsewhere than it is consumed. */
  bom?: { parent?: string; elsewhere?: boolean };
  /** Actor node of the graph of a route: an actor of a stop, drawn in outline. */
  outline?: boolean;
  /** Held item or transformation node of the graph of a route that the route itself holds. */
  ownerIsRoute?: boolean;
  direction?: "in" | "out";
  missing?: boolean;
  /** Actor shown by an actor node. */
  actorId?: string;
  /** Holder of an item or transformation node. */
  ownerActorId?: string;
  heldItemId?: string;
  /** Item held by a held_item node. */
  itemId?: string;
  transformationId?: string;
  /** The node of the actor that holds an item or transformation node; none for an actor and on the graph of an actor. */
  parentId?: string;
  label: string;
  style: NodeStyle;
  /** The label position chosen for this node on this graph; absent when it follows its type or tag. */
  labelPosition?: NodeStyle["labelPosition"];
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

export const ITEM_NODE_STYLE: NodeStyle = { color: "#64748b", icon: "", shape: "rectangle" };
export const TRANSFORMATION_NODE_STYLE: NodeStyle = { color: "#f59e0b", icon: "", shape: "ellipse" };
/** Palette tile of a route type or a route without a look of their own. */
export const FLOW_TYPE_NODE_STYLE: NodeStyle = { color: "#64748b", icon: "", shape: "round-rectangle" };
export const ROUTE_NODE_STYLE: NodeStyle = { color: "#0ea5e9", icon: "", shape: "hexagon" };

/**
 * The nodes of the bill of materials of a product: a held item per item, labelled with who makes it, and a node per
 * variant of an item obtained in several ways.
 */
async function bomNodes(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphNodeView[]> {
  const [followed, held, items, itemTypes, flows, lines, actors, routes, transformationTypes, transformations, tagStyleRows] = await Promise.all([
    productItemsOf(mcl, locator, graphId),
    ...["held_item", "item", "item_type", "flow", "transformation_line", "actor", "route", "transformation_type", "transformation"]
      .map((schema) => run(mcl, locator, { kind: "query", schema: `scflow.${schema}` })),
    optionalGraphRows(mcl, locator, "graph.tag_node_style"),
  ]) as [string[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
  const byId = (rows: Row[]) => new Map(rows.map((row) => [String(row.id), row]));
  const itemById = byId(items), itemTypeById = byId(itemTypes), transformationById = byId(transformations), transformationTypeById = byId(transformationTypes);
  const holderName = byId([...actors, ...routes]);
  const tagStyles = tagStyleMap(tagStyleRows);
  const tree = bomTree({
    held: held.map((h) => ({ id: String(h.id), item: refId(h.item) ?? "", holder: refId(h.holder) ?? "" })),
    flows: flows.map((f) => ({ from: refId(f.from_held_item) ?? "", to: refId(f.to_held_item) ?? "", bidirectional: f.bidirectional === true })),
    lines: lines.map((l) => ({ transformation: refId(l.transformation) ?? "", role: l.role === "produced" ? "produced" as const : "consumed" as const, held: refId(l.held_item) ?? "" })),
    listed: (item) => itemTypeById.get(refId(itemById.get(item)?.type) ?? "")?.domain === "physical",
  }, followed);
  const places = bomPlaces(tree, { x: NODE_SIZE.width + NODE_GAP, y: NODE_SIZE.height * 2 });
  const nodeId = (key: string) => `product:bom:${key}`;
  return tree.map((node): GraphNodeView => {
    const item = itemById.get(node.item);
    const names = node.holders.map((id) => pick(holderName.get(id)?.name, language)).join(", ");
    const tagStyle = tagStyleOf(item?.tags, tagStyles);
    const base = {
      id: nodeId(node.key), ...places.get(node.key)!, width: undefined, height: undefined, fontSize: undefined,
      bom: { ...(node.parent ? { parent: nodeId(node.parent) } : {}), ...(node.elsewhere ? { elsewhere: true } : {}) },
      ...(node.holders.length === 1 ? { ownerActorId: node.holders[0] } : {}),
    };
    if (node.kind === "variant" && node.transformation) {
      const transformation = transformationById.get(node.transformation);
      return {
        ...base, kind: "transformation", transformationId: node.transformation, typeId: refId(transformation?.type), label: names,
        style: toStyle(transformationTypeById.get(refId(transformation?.type) ?? ""), TRANSFORMATION_NODE_STYLE),
      };
    }
    return {
      ...base, kind: "held_item", heldItemId: node.held, itemId: node.item, typeId: refId(item?.type),
      tagStyleId: tagStyle ? String(tagStyle.id) : undefined,
      label: [node.kind === "variant" ? "" : pick(item?.name, language), names].filter(Boolean).join("\n"),
      style: toStyle(tagStyle, toStyle(itemTypeById.get(refId(item?.type) ?? ""), ITEM_NODE_STYLE), true),
    };
  });
}

/** The views with the label position their own record chooses over the one of their type or tag. */
function withOwnLabelPosition(views: GraphNodeView[], records: Row[]): GraphNodeView[] {
  const chosen = new Map(records.flatMap((n) => (n.label_position ? [[String(n.id), n.label_position as NodeStyle["labelPosition"]] as const] : [])));
  return views.map((view) => {
    const labelPosition = chosen.get(view.id);
    return labelPosition ? { ...view, labelPosition, style: { ...view.style, labelPosition } } : view;
  });
}

/**
 * Nodes of a graph with labels resolved in `language`: its actors, never one inside another. The held items and
 * transformations of an actor get its node as `parentId`; on the graph of an actor they are free nodes.
 * Item and transformation nodes are hidden when their actor has no node.
 */
export async function projectNodes(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphNodeView[]> {
  if ((await productItemsOf(mcl, locator, graphId)).length && await productLayoutOf(mcl, locator, graphId) === "bom") {
    return bomNodes(mcl, locator, graphId, language);
  }
  const product = await productNodes(mcl, locator, graphId);
  const [nodes, actors, types, held, items, transformations, itemTypes, transformationTypes, tagStyleRows] = await Promise.all([
    product ? product.records : run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.held_item" }),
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
  const page = await pageOf(mcl, locator, graphId);
  // A node is drawn when the graph can draw what it shows: an actor and what it holds on a graph of the network, what
  // its actor holds on the graph of an actor.
  const drawable = (holder: string) => page.actors.has(holder) || page.actorId === holder || page.routeId === holder;
  // A box of the graph of a route shows no transformation of its actor.
  const transforms = (holder: string) => (page.routeId ? holder === page.routeId : drawable(holder));
  // The graph of a product computes its nodes from the model: every one of them is drawn.
  const lines = await run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" });
  const drawnAsEdges = edgeDrawn(lines, await nodeTransformations(mcl, locator, graphId));
  const recorded = product ? nodes : nodes.filter((n) => n.kind !== "transformation" || !drawnAsEdges.has(refId(n.transformation) ?? ""));
  const live = product ? recorded : recorded.filter((n) =>
    n.kind === "held_item" ? heldById.has(refId(n.held_item) ?? "") && drawable(refId(heldById.get(refId(n.held_item) ?? "")?.holder) ?? "")
    : n.kind === "transformation" ? transforms(refId(transformationById.get(refId(n.transformation) ?? "")?.holder) ?? "")
    : n.kind === "actor" || !n.kind ? page.actors.has(refId(n.actor) ?? "")
    : false);
  const nodeOfActor = new Map<string, string>();
  for (const n of live) if ((n.kind ?? "actor") === "actor") nodeOfActor.set(refId(n.actor)!, String(n.id));
  const views: GraphNodeView[] = [];
  for (const n of live) {
    const kind = (n.kind as GraphNodeView["kind"]) ?? "actor";
    const base = {
      id: String(n.id), kind, x: Number(n.x ?? 0), y: Number(n.y ?? 0),
      width: Number(n.width) > 0 ? Number(n.width) : undefined, height: Number(n.height) > 0 ? Number(n.height) : undefined, fontSize: Number(n.font_size) > 0 ? Number(n.font_size) : undefined,
    };
    if (kind === "boundary") {
      const direction = n.direction === "out" ? "out" as const : "in" as const;
      const missing = n.missing === true;
      views.push({
        ...base, direction, missing, boundaryOf: `product:held:${n.held_item}`, boundaryHeld: String(n.held_item),
        ...(n.declaration ? { declarationId: String(n.declaration) } : {}),
        label: BOUNDARY_LABEL[direction][missing ? 1 : 0],
        style: { color: BOUNDARY_COLOR[missing ? "missing" : "declared"], icon: "", shape: missing ? "round-rectangle" : "ellipse" },
      });
      continue;
    }
    if (kind === "actor") {
      const actorId = refId(n.actor)!;
      const actor = byId.get(actorId)!;
      const typeId = refId(actor.type);
      const tagStyle = tagStyleOf(actor.tags, tagStyles);
      const style = toStyle(tagStyle, toStyle(typeId ? styleByType.get(typeId) : undefined), true);
      // On the graph of a route, an actor of a stop is drawn in outline: its name and icon, in a neutral color.
      if (page.routeId) {
        views.push({ ...base, actorId, label: pick(actor.name, language), typeId, outline: true,
          style: { ...style, color: OUTLINE_COLOR, iconVariant: "outline", shape: style.shape === "none" ? "round-rectangle" : style.shape } });
        continue;
      }
      const hasContent = held.some((h) => refId(h.holder) === actorId) || transformations.some((t) => refId(t.holder) === actorId);
      views.push({ ...base, actorId, label: pick(actor.name, language), style, typeId, tagStyleId: tagStyle ? String(tagStyle.id) : undefined, laneId: scopeLaneOf(actorId, byId, laneOfScope), ...(hasContent ? { hasContent } : {}), ...(n.closed === true ? { closed: true } : {}) });
      continue;
    }
    const content = kind === "held_item" ? heldById.get(refId(n.held_item)!)! : transformationById.get(refId(n.transformation)!)!;
    const owner = refId(content.holder);
    // What an actor holds is drawn in its node; on the graph of the actor it is free.
    const parentId = owner ? nodeOfActor.get(owner) : undefined;
    if (!owner || (!parentId && owner !== page.actorId && owner !== page.routeId)) continue;
    const item = kind === "held_item" ? itemById.get(refId(content.item) ?? "") : undefined;
    const heldName = kind === "held_item" ? pick(content.name, language) : "";
    const label = item ? (!heldName ? pick(item.name, language) : `${pick(item.name, language)} (${heldName})`) : kind === "held_item" ? "" : pick(content.name, language);
    const tagStyle = item ? tagStyleOf(item.tags, tagStyles) : undefined;
    const typeStyle = kind === "held_item"
      ? toStyle(itemTypeById.get(refId(item?.type) ?? ""), ITEM_NODE_STYLE)
      : toStyle(transformationTypeById.get(refId(content.type) ?? ""), TRANSFORMATION_NODE_STYLE);
    const style = toStyle(tagStyle, typeStyle, true);
    views.push({
      ...base, ownerActorId: owner, parentId, label, ...(owner === page.routeId ? { ownerIsRoute: true } : {}),
      heldItemId: kind === "held_item" ? String(content.id) : undefined,
      itemId: item ? String(item.id) : undefined,
      transformationId: kind === "transformation" ? String(content.id) : undefined,
      style,
      typeId: item ? refId(item.type) : kind === "transformation" ? refId(content.type) : undefined,
      tagStyleId: tagStyle ? String(tagStyle.id) : undefined,
    });
  }
  // The junction of each transformation drawn as edges, where the graph shows a box on both of its sides.
  const lineage = product ? await productLineage(mcl, locator, graphId) : undefined;
  for (const id of drawnAsEdges) {
    const transformation = transformationById.get(id);
    const owner = refId(transformation?.holder);
    if (!owner || !transforms(owner) || (lineage && !lineage.transformations.has(id))) continue;
    const own = lines.filter((line) => refId(line.transformation) === id);
    const boxes = (role: "consumed" | "produced") => {
      const held = new Set(own.filter((line) => line.role === role).map((line) => refId(line.held_item)));
      return views.filter((node) => node.kind === "held_item" && held.has(node.heldItemId));
    };
    const inputs = boxes("consumed"), outputs = boxes("produced");
    if (!inputs.length || !outputs.length) continue;
    const around = [...inputs, ...outputs];
    const mean = (axis: "x" | "y") => around.reduce((sum, node) => sum + node[axis], 0) / around.length;
    const consumed = own.filter((line) => line.role === "consumed");
    const parentId = nodeOfActor.get(owner);
    views.push({
      id: junctionViewId(id), kind: "junction", junctionOf: id, ownerActorId: owner, ...(parentId ? { parentId } : {}),
      // One input and one output: the junction sits on their one edge.
      ...(consumed.length === 1 && own.length === 2 ? { junctionEdge: lineViewId(String(consumed[0]!.id)) } : {}),
      ...(owner === page.routeId ? { ownerIsRoute: true } : {}),
      x: mean("x"), y: mean("y"), label: "", style: TRANSFORMATION_NODE_STYLE,
    });
  }
  return withOwnLabelPosition(views, live);
}

const OUTLINE_COLOR = "#94a3b8";
/** A missing side is loud, a declared one quiet. */
const BOUNDARY_COLOR = { missing: "#dc2626", declared: "#94a3b8" };
/** English words of a boundary node; an interface gives its own from `direction` and `missing`. */
const BOUNDARY_LABEL = { in: ["Source", "Missing source"], out: ["Demand", "Missing destination"] } as const;

/** Creates one actor per type (named after the type, numbered if taken) and places each in the graph. */
export async function createActorsFromTypes(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  typeIds: string[],
  position: { x: number; y: number },
  laneId?: string | null,
): Promise<string[]> {
  if (await graphActorOf(mcl, locator, graphId)) throw new Error(ACTOR_GRAPH_REFUSAL);
  if (await graphRouteOf(mcl, locator, graphId)) throw new Error(ROUTE_GRAPH_REFUSAL);
  const actorIds: string[] = [];
  for (const typeId of typeIds) {
    const [type] = await run(mcl, locator, { kind: "query", schema: "scflow.actor_type", filters: { id: typeId } });
    if (!type) continue;
    const scopeId = laneId ? await scopeOfLane(mcl, locator, laneId) : undefined;
    const name = await uniqueNameOf(mcl, locator, "scflow.actor", type, "Actor");
    // A drop on a lane gives its scope; out of every lane the actor has none.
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

/**
 * The look of the lane of a scope: the color of its own style wins over the one of its type, and the icon is the
 * one of the type. A scope with neither has the default color and no icon.
 */
function toLaneStyle(source: Row | undefined, type?: Row): LaneStyle & { icon: string } {
  const own = source ? styleFields(source) : {};
  const shared = type ? styleFields(type) : {};
  return {
    color: (own.color as string) || (shared.color as string) || DEFAULT_LANE_STYLE.color,
    icon: typeof shared.icon === "string" ? shared.icon : "",
  };
}

/** The scope types of a model, by id. */
async function scopeTypesById(mcl: MclAccess, locator: string): Promise<Map<string, Row>> {
  return new Map((await run(mcl, locator, { kind: "query", schema: "scflow.scope_type" })).map((t) => [String(t.id), t]));
}

/** Glyphs standing for the shared icons in a lane title, since the shell draws no icon in a lane header. */
const LANE_MARKERS: Record<string, string> = {
  building: "🏢", factory: "🏭", warehouse: "🏬", store: "🏪", truck: "🚚", ship: "🚢", plane: "✈️", airplane: "✈️", train: "🚆",
  package: "📦", container: "📦", globe: "🌐", handshake: "🤝", banknote: "💶", money: "💶", document: "📄", flask: "🧪", chip: "🔌", cpu: "🔌",
  shoppingCart: "🛒", "shopping-cart": "🛒",
};

/** The text marker of a lane icon: its glyph, or a neutral one for an icon without. Empty when there is no icon. */
export function laneMarker(icon: string | undefined): string {
  return icon ? LANE_MARKERS[icon] ?? "▪" : "";
}

/** The title of a lane as the shell draws it: the marker of its icon, then its name. */
export function laneTitle(lane: Pick<GraphLaneView, "icon" | "title">): string {
  const marker = laneMarker(lane.icon);
  return marker ? `${marker} ${lane.title}` : lane.title;
}

export interface GraphLaneView {
  id: string;
  scopeId?: string;
  title: string;
  color: string;
  /** The icon of the scope type of the lane, before its name. */
  icon?: string;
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
  const scopeIds = await pageLaneSet(mcl, locator, graphId);
  const orphans = lanes.filter((l) => !refId(l.scope) || !scopeIds.has(refId(l.scope)!));
  if (orphans.length) {
    await run(mcl, locator, { kind: "delete", schema: "graph.graph_lane", filters: { or: orphans.map((l) => ({ id: String(l.id) })) } });
  }
  const kept = lanes.filter((l) => !orphans.includes(l));
  const laned = new Set(kept.map((l) => refId(l.scope)).filter(Boolean));
  const missing = scopes.filter((s) => scopeIds.has(String(s.id)) && !laned.has(String(s.id)));
  if (!missing.length) return kept;
  const right = kept.length ? Math.max(...kept.map((l) => Number(l.x) + Number(l.width))) + LANE_GAP : 0;
  const created = await run(mcl, locator, {
    kind: "create",
    schema: "graph.graph_lane",
    input: missing.map((s, i) => ({ graph: graphId, scope: String(s.id), x: right + i * (DEFAULT_LANE_WIDTH + LANE_GAP), y: 0, width: DEFAULT_LANE_WIDTH, height: DEFAULT_LANE_HEIGHT })),
  });
  return [...kept, ...created];
}

/** The scopes the page of a graph draws as lanes. */
async function pageLaneSet(mcl: MclAccess, locator: string, graphId: string): Promise<Set<string>> {
  return new Set((await pageOf(mcl, locator, graphId)).lanes.keys());
}

/** The lanes of a graph whose scope exists; drawing them writes nothing. */
async function liveLanes(mcl: MclAccess, locator: string, graphId: string): Promise<Row[]> {
  const [scopes, lanes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
  ]);
  const scopeIds = await pageLaneSet(mcl, locator, graphId);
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
  if (scopeIds.length && await graphActorOf(mcl, locator, graphId)) throw new Error(ACTOR_GRAPH_REFUSAL);
  const lanes = await pruneLanes(mcl, locator, graphId);
  const laned = new Set(lanes.map((l) => refId(l.scope)).filter(Boolean));
  const scopes = await pageLaneSet(mcl, locator, graphId);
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
  const createdIds = created.map((l) => String(l.id));
  if (settle) await settleLanes(mcl, locator, graphId, { before, joined: createdIds });
  return createdIds;
}

/** Lanes of a graph (only the scopes dropped into it), titled and styled from their scope. */
export async function projectLanes(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphLaneView[]> {
  const lanes = await liveLanes(mcl, locator, graphId);
  const [scopes, scopeTypes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
    scopeTypesById(mcl, locator),
  ]);
  const byId = new Map(scopes.map((s) => [String(s.id), s]));
  return lanes.map((l) => {
    const scopeId = refId(l.scope);
    const scope = scopeId ? byId.get(scopeId) : undefined;
    const style = toLaneStyle(scope, scopeTypes.get(refId(scope?.type) ?? ""));
    return {
      id: String(l.id),
      scopeId,
      title: pick(l.label, language) || (scope ? pick(scope.name, language) : ""),
      color: style.color,
      ...(style.icon ? { icon: style.icon } : {}),
      group: laneGroupOf(l).group || undefined,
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

/** Writes the group of a lane, in its graph. */
export async function setLaneGroup(mcl: MclAccess, locator: string, laneId: string, groupId: string | null) {
  const [lane] = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { id: laneId } });
  const scopeId = refId(lane?.scope), graph = refId(lane?.graph);
  if (!scopeId || !graph) return;
  // The group has its own action; the lane geometry is the gesture's, so it is not arranged.
  await executeModelAction(mcl, locator, "graph/set_lane_group", { graph, id: scopeId, group: groupId ?? "", arrange: false });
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
 * Domain filter of a list: an entry with domains stays when one of them is
 * checked; one without (transformations, scopes) always stays.
 */
export function filterPaletteByDomains<T extends { domains?: string[] }>(nodes: T[], checked: readonly string[]): T[] {
  const active = new Set(checked);
  return nodes.filter((n) => !n.domains?.length || n.domains.some((d) => active.has(d)));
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

/** Scope types as palette tiles, in the colour of their lanes, sorted by label; never domain-filtered. */
export async function projectScopeTypePalette(mcl: MclAccess, locator: string, language: string): Promise<PaletteNodeView[]> {
  const types = await run(mcl, locator, { kind: "query", schema: "scflow.scope_type" });
  return types
    .map((t) => {
      const look = toLaneStyle(undefined, t);
      return {
        id: String(t.id),
        label: pick(t.name, language) || String(t.id),
        names: namesOf(t.name),
        style: { ...DEFAULT_NODE_STYLE, color: look.color, icon: look.icon, shape: "rectangle" } as NodeStyle,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, language))
    .map((t) => ({ ...t, x: 0, y: 0 }));
}

/**
 * Creates one scope of each type given and draws it as a lane of the graph, the lanes side by side from `position`.
 * A new scope is named after its type, then "Type 2", ... when the name is taken.
 * Returns the ids of the new scopes, in the order of the types.
 */
export async function createScopesFromTypes(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  typeIds: string[],
  position: { x: number; y: number },
  language: string,
): Promise<string[]> {
  if (await graphActorOf(mcl, locator, graphId)) throw new Error(ACTOR_GRAPH_REFUSAL);
  const [types, scopes] = await Promise.all([
    scopeTypesById(mcl, locator),
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
  ]);
  const taken = new Set(scopes.map((s) => pick(s.name, language)));
  const created: string[] = [];
  for (const typeId of typeIds) {
    const type = types.get(typeId);
    if (!type) continue;
    const base = pick(type.name, language) || String(type.id);
    let name = base;
    for (let i = 2; taken.has(name); i++) name = `${base} ${i}`;
    taken.add(name);
    const scope = await executeModelAction(mcl, locator, "scflow/create_scope", { name: { [language]: name }, type: typeId });
    created.push(String(scope.id));
  }
  if (created.length) await addScopeLanes(mcl, locator, graphId, created, position);
  return created;
}

/** Scope id of a graph lane (lane header click → scope selection). */
export async function scopeOfLane(mcl: MclAccess, locator: string, laneId: string): Promise<string | undefined> {
  const [lane] = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { id: laneId } });
  return refId(lane?.scope);
}

/** Ids of scopes, actors, flows and held items before a batch edit (e.g. an AI script). */
export interface ModelSnapshot {
  /** Each transformation line with its transformation, so that a moved one counts as new. */
  lines: Set<string>;
  scopes: Set<string>;
  actors: Set<string>;
  flows: Set<string>;
  heldItems: Set<string>;
  transformations: Set<string>;
}

const lineKey = (line: Row) => `${String(line.id)}:${refId(line.transformation)}`;

export async function snapshotModel(mcl: MclAccess, locator: string): Promise<ModelSnapshot> {
  const ids = async (schema: string) => new Set((await run(mcl, locator, { kind: "query", schema: `scflow.${schema}` })).map((r) => String(r.id)));
  const lines = await run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" });
  return { lines: new Set(lines.map(lineKey)), scopes: await ids("scope"), actors: await ids("actor"), flows: await ids("flow"), heldItems: await ids("held_item"), transformations: await ids("transformation") };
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
  { keepClosed = false }: { keepClosed?: boolean } = {},
): Promise<{ nodes: string[] }> {
  if ((await productItemsOf(mcl, locator, graphId)).length) return { nodes: [] };
  const query = (schema: string) => run(mcl, locator, { kind: "query", schema: `scflow.${schema}` });
  const allActors = await query("actor");
  const context = await graphPaletteContext(mcl, locator, graphId);
  const actors = allActors.filter((a) => !before.actors.has(String(a.id)) && (!context || context.actors.has(String(a.id))));
  const flows = (await query("flow")).filter((f) => !before.flows.has(String(f.id)));
  // Existing actors at either end of a new flow join this graph too, so a
  // second graph (e.g. information flows) shows the flow between them.
  const endpointIds = new Set(flows.flatMap((f) => [refId(f.source), refId(f.destination)]).filter((id): id is string => !!id));
  const endpoints = allActors.filter((a) => endpointIds.has(String(a.id)) && before.actors.has(String(a.id)) && (!context || context.actors.has(String(a.id))));
  const newScopes = (await query("scope")).filter((s) => !before.scopes.has(String(s.id)) && (!context || context.scopes.has(String(s.id))));
  const drawn = (schema: string) => run(mcl, locator, { kind: "query", schema, filters: { graph: graphId } });
  const empty = !(await drawn("graph.graph_node")).length && !(await drawn("graph.graph_lane")).length;
  const nodes = await placeInGraph(mcl, locator, graphId, {
    actors: [...actors, ...endpoints].map((a) => String(a.id)),
    joined: endpoints.map((a) => String(a.id)),
    scopes: newScopes.map((s) => String(s.id)),
    held: (await query("held_item")).filter((h) => !before.heldItems.has(String(h.id))),
    transformations: (await query("transformation")).filter((t) => !before.transformations?.has(String(t.id))),
    flows,
    keepClosed,
  });
  // A transformation that new lines turned into a node gets one.
  await recordTransformationNodes(mcl, locator, graphId, (await query("transformation_line"))
    .filter((line) => !before.lines?.has(lineKey(line))).flatMap((line) => refId(line.transformation) ?? []));
  // A first network with lanes beside its physical chain is laid out as a whole.
  if (empty && nodes.length) await arrangeFirstNetwork(mcl, locator, graphId);
  return { nodes };
}

const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;

/** What a placement adds to a graph. */
export interface Placement {
  /** Ids of the actors to show; those already in the graph keep their place. */
  actors?: string[];
  /** Actors among them that bring the lane of their scope with them; every actor when absent. */
  joined?: string[];
  /** Scopes that get a lane. */
  scopes?: string[];
  /** Held items and transformations to draw inside their actor. */
  held?: Row[];
  transformations?: Row[];
  /** New flows: they alone do not open an actor. */
  flows?: Row[];
  /** Actors a gesture changed: the ones that are open show what they use. */
  open?: string[];
  /** An actor this call would open is closed instead; one that is open already stays so. */
  keepClosed?: boolean;
  /** Actors whose box, when this call first draws it, is centred on their plain node. */
  centred?: string[];
}

/**
 * Adds nodes to a graph and places them: the actors of one call are placed
 * together, by the levels their edges give and the graph direction. A node
 * already in the graph keeps its place, whoever set it, and the new ones avoid
 * it. A lane that receives actors grows as necessary and pushes, with their
 * content, the lanes it would then cover: to the right, or down when the lanes
 * are horizontal. Items remain inside actors, in columns along their flows when
 * their box is first drawn, going down as far as needed to cover no other node.
 * Returns the ids of the new nodes.
 */
export async function placeInGraph(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  added: Placement,
  grid = { padding: NODE_GAP },
): Promise<string[]> {
  // The graph of a product is computed: nothing is added to it.
  if ((await productItemsOf(mcl, locator, graphId)).length) return [];
  // The graph of a route shows the whole inside of its route: it gets what it lacks, whatever the call adds.
  const route = await graphRouteOf(mcl, locator, graphId);
  if (route) return placeRouteContent(mcl, locator, graphId, route);
  const snapGrid = await graphGridOf(mcl, locator, graphId);
  const allActors = await run(mcl, locator, { kind: "query", schema: "scflow.actor" });
  const context = await graphPaletteContext(mcl, locator, graphId);
  const page = await pageOf(mcl, locator, graphId);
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
  // The graph of an actor draws no actor.
  const fresh = allActors.filter((a) => wantedActors.has(String(a.id)) && !placed.has(String(a.id)) && page.actors.has(String(a.id)));
  const allScopes = (await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).filter((s) => page.lanes.has(String(s.id)));
  const actorsById = new Map(allActors.map((a) => [String(a.id), a]));
  /** The scope of the lane an actor is drawn in: its own scope when the page has a lane for it. */
  const laneScopeOfActor = (id: string | undefined): string | undefined => {
    const scope = refId(actorsById.get(id ?? "")?.scope);
    return scope && page.lanes.has(scope) ? scope : undefined;
  };
  const joinedScopes = new Set(fresh.filter((a) => joined.has(String(a.id))).map((a) => laneScopeOfActor(String(a.id))).filter((id): id is string => !!id));
  const listed = new Set(added.scopes ?? []);
  const wanted = allScopes.filter((s) => (listed.has(String(s.id)) || joinedScopes.has(String(s.id))) && (!context || context.scopes.has(String(s.id))));
  // New lanes follow the flow between their scopes: upstream first, which is on the side the graph flows from.
  const direction = await graphDirection(mcl, locator, graphId);
  const scopeOfActor = laneScopeOfActor;
  const { depthOf, domainOf, mainDomain } = await flowDepths(mcl, locator, graphId);
  const scopeLinks = allFlows.flatMap((f) => {
    const source = scopeOfActor(refId(f.source)), target = scopeOfActor(refId(f.destination));
    return source && target && source !== target ? [{ source, target, depth: depthOf(f), domain: domainOf(f) }] : [];
  });
  const wantedIds = new Set(wanted.map((s) => String(s.id)));
  const alongFlow = scopesAlongFlow(allScopes.map((s) => String(s.id)), materialLinks(scopeLinks, mainDomain)).filter((id) => wantedIds.has(id));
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
  /** The lane the actor of a node is drawn in. */
  const laneOfNode = (node: Row) => scopeLaneOf(refId(node.actor) ?? "", actorById, laneIds);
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
  // An actor node is sized on what it holds: its held items and transformations, in a grid of standard nodes.
  const nodeOfActor = new Map(currentNodes.filter((n) => n.kind === "actor").map((n) => [actorOf(n), n]));
  type Content = { kind: "held_item" | "transformation"; id: string };
  const contentPlan = new Map<string, Content[]>();
  const existingCount = new Map<string, number>();
  const holds = (owner: string) => (existingCount.get(owner) ?? 0) + (contentPlan.get(owner)?.length ?? 0);
  /** The boxes this call draws for the first time, and what orders what they hold. */
  const layouts = new Map<string, ContentLayout>();
  const flowsOf = new Map<string, ContentFlows>();
  const rightToLeft = direction === "right-to-left";
  /** From an actor node already drawn open to the far edges of what it shows. */
  const drawnReach = new Map<string, { width: number; height: number }>();
  /** The actors this call shows or changes. */
  const touched = new Set([
    ...createdNodes.map(actorOf),
    ...(added.open ?? []),
    ...[...(added.held ?? []), ...(added.transformations ?? [])].map((row) => refId(row.holder) ?? ""),
    ...flows.flatMap((f) => [refId(f.source) ?? "", refId(f.destination) ?? ""]),
  ]);
  if (touched.size) {
    const [heldRows, transformationRows, lineRows] = await Promise.all([
      run(mcl, locator, { kind: "query", schema: "scflow.held_item" }),
      run(mcl, locator, { kind: "query", schema: "scflow.transformation" }),
      run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" }),
    ]);
    // A transformation drawn as edges takes no room and gets no node.
    const drawnAsEdges = edgeDrawn(lineRows, await nodeTransformations(mcl, locator, graphId));
    const heldOwner = new Map(heldRows.map((h) => [String(h.id), refId(h.holder) ?? ""]));
    const transformationOwner = new Map(transformationRows.map((t) => [String(t.id), refId(t.holder) ?? ""]));
    const counted = (node: Row, owner: string | undefined) => {
      if (!owner) return;
      existingCount.set(owner, (existingCount.get(owner) ?? 0) + 1);
      const root = nodeOfActor.get(owner);
      if (!root) return;
      const reach = drawnReach.get(owner) ?? { width: 0, height: 0 };
      drawnReach.set(owner, {
        width: Math.max(reach.width, Number(node.x) - Number(root.x) + NODE_SIZE.width + NODE_GAP),
        height: Math.max(reach.height, Number(node.y) - Number(root.y) + NODE_SIZE.height + NODE_GAP),
      });
    };
    for (const node of nodes) {
      if (node.kind === "held_item") counted(node, heldOwner.get(refId(node.held_item) ?? ""));
      else if (node.kind === "transformation" && !drawnAsEdges.has(refId(node.transformation) ?? "")) counted(node, transformationOwner.get(refId(node.transformation) ?? ""));
    }
    const planned = (owner: string, entry: Content) => contentPlan.set(owner, [...(contentPlan.get(owner) ?? []), entry]);
    const container = (owner: string) => nodeOfActor.has(owner) && nodeOfActor.get(owner)!.closed !== true;
    const shown = new Set(nodes.map((n) => refId(n.held_item)));
    // A holding created only because a new flow carries the item does not open its actor: the flow edge reaches
    // the actor itself. An explicit holding does.
    const flowInduced = new Set(flows.flatMap((f) => [refId(f.from_held_item), refId(f.to_held_item)].filter((id): id is string => !!id)));
    for (const held of added.held ?? []) {
      const id = String(held.id);
      const owner = refId(held.holder) ?? "";
      if (flowInduced.has(id)) continue;
      if (!container(owner) || shown.has(id)) continue;
      planned(owner, { kind: "held_item", id });
      shown.add(id);
    }
    // New transformations are shown inside their actor, as held items are.
    const drawn = new Set(nodes.map((n) => refId(n.transformation)));
    for (const transformation of added.transformations ?? []) {
      const owner = refId(transformation.holder) ?? "";
      if (!drawn.has(String(transformation.id)) && !drawnAsEdges.has(String(transformation.id)) && container(owner)) planned(owner, { kind: "transformation", id: String(transformation.id) });
    }
    // An actor is open when it transforms items or shows one already; it then shows every held item a flow or a
    // transformation line uses.
    const transforming = new Set(transformationOwner.values());
    const used = new Set([
      ...allFlows.flatMap((row) => [refId(row.from_held_item), refId(row.to_held_item)]),
      ...lineRows.map((line) => refId(line.held_item)),
    ]);
    for (const held of heldRows) {
      const id = String(held.id);
      const owner = refId(held.holder) ?? "";
      if (!touched.has(owner) || !container(owner) || shown.has(id) || !used.has(id)) continue;
      if (!transforming.has(owner) && !holds(owner)) continue;
      planned(owner, { kind: "held_item", id });
      shown.add(id);
    }
    if (added.keepClosed) {
      for (const owner of [...contentPlan.keys()]) {
        if (existingCount.get(owner)) continue;
        const root = nodeOfActor.get(owner)!;
        await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: root.id }, input: { closed: true } });
        root.closed = true;
        contentPlan.delete(owner);
      }
    }
    for (const [owner, plan] of contentPlan) {
      if (existingCount.get(owner)) continue;
      const own = (id: string | undefined) => heldOwner.get(id ?? "") === owner;
      const inputs = new Set<string>(), outputs = new Set<string>();
      for (const flow of allFlows) {
        const from = refId(flow.from_held_item), to = refId(flow.to_held_item);
        const depth = depthOf(flow);
        // A flow inside the actor, or one that gives no level, says nothing; a reverse one is read backwards.
        if (depth === 0 || own(from) === own(to)) continue;
        if (own(from)) (depth > 0 ? outputs : inputs).add(from!);
        else (depth > 0 ? inputs : outputs).add(to!);
      }
      const links = lineLinks(lineRows, drawnAsEdges);
      const all = [...heldRows.filter((h) => refId(h.holder) === owner), ...transformationRows.filter((t) => refId(t.holder) === owner && !drawnAsEdges.has(String(t.id)))].map((row) => String(row.id));
      const inside = new Set(all);
      const flowsOfOwner = { all, inputs, outputs, links: links.filter(({ source, target }) => inside.has(source) && inside.has(target)) };
      flowsOf.set(owner, flowsOfOwner);
      layouts.set(owner, contentLayout(plan.map((entry) => entry.id), flowsOfOwner, { rightToLeft }));
    }
  }
  /** The room a root actor takes in the levels: one step for a leaf, its container otherwise. */
  const unitOf = (actorId: string) => {
    const count = holds(actorId);
    if (!count) return { width: NODE_SIZE.width, height: NODE_SIZE.height, span: stepX, rowStep: stepY };
    const reach = drawnReach.get(actorId) ?? { width: 0, height: 0 };
    const grid = contentGrid(count);
    const size = layouts.get(actorId) ?? { width: Math.max(grid.width, reach.width), height: Math.max(grid.height, reach.height) };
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
    .filter((link) => link.source !== link.target);
  const levelLinks = materialLinks(drawnLinks, mainDomain);
  /** The same links, pointing the way they push. */
  const links = forwardLinks(drawnLinks);
  const leftToRight = direction !== "right-to-left";
  const { laneOf: drawnLanes } = await nodeLanes(mcl, locator, graphId);
  const drawnLane = (node: Row) => drawnLanes.get(String(node.id));
  // The order of the new nodes in their stack (the nodes of a level in a lane), to limit the crossings of the edges.
  // A stack that already holds a node is left as it is: what is there keeps its place.
  const stackRank = new Map<string, number>();
  /** Those stacks, by region (a lane id, `""` outside every lane). */
  const newStacks = new Map<string, Array<{ ids: string[]; level: number }>>();
  {
    const stacks = new Map<string, string[]>();
    const stackLevel = new Map<string, number>();
    const held = new Set<string>();
    for (const region of [...lanes.map((l) => String(l.id)), ""]) {
      const members = currentNodes.filter((n) => n.kind === "actor" && (region ? drawnLane(n) === region : !laneOfNode(n)));
      if (!members.some((n) => freshIds.has(String(n.id)))) continue;
      const levels = actorLevels(members.map(actorOf).filter(Boolean), levelLinks);
      for (const n of members) {
        const level = levels.get(actorOf(n)) ?? 0, key = `${region}|${level}`;
        if (!freshIds.has(String(n.id))) { held.add(key); continue; }
        stacks.set(key, [...(stacks.get(key) ?? []), actorOf(n)]);
        stackLevel.set(actorOf(n), level);
      }
    }
    for (const key of held) stacks.delete(key);
    const groups = stacks.size ? await actorGroups(mcl, locator, graphId) : new Map<string, string>();
    for (const [key, ordered] of orderStacks(stacks, stackLevel, links)) {
      const ids = gather(ordered, (actor) => groups.get(actor));
      ids.forEach((id, index) => stackRank.set(id, index));
      const region = key.slice(0, key.lastIndexOf("|"));
      newStacks.set(region, [...(newStacks.get(region) ?? []), { ids, level: stackLevel.get(ids[0]!)! }]);
    }
  }
  /** The height of a new node: close to the mean height of its neighbours (stackOrder.ts). */
  const heights = new Map<string, number>();
  /** A node is placed by its middle; a container starts at its position and is as high as its content. */
  const extentOf = (actorId: string) => {
    const count = holds(actorId);
    const layout = layouts.get(actorId);
    const middle = layout ? (layout.height - NODE_SIZE.height) / 2 : NODE_GAP + ((contentGrid(count).rows - 1) * stepY) / 2;
    return { step: unitOf(actorId).rowStep, middle: count ? middle : 0 };
  };
  /**
   * Sets the heights of the new nodes of regions that share the axis across the levels. Shorter stacks are spread
   * over the height of the tallest new stack of their region; a node may follow its neighbours down to the bottom
   * of its lane when that one is lower.
   */
  const alignRegions = (regions: Array<{ id: string; top: number; lane?: number }>) => {
    const stacks: PlacedStack[] = regions.flatMap(({ id, top, lane = 0 }) => {
      const own = newStacks.get(id) ?? [];
      const spread = Math.max(0, ...own.map((stack) => sum(stack.ids.map((actor) => extentOf(actor).step))));
      return own.map((stack) => ({ ...stack, top, spread, height: Math.max(spread, lane) }));
    });
    const fixed = new Map(currentNodes.filter((n) => n.kind === "actor" && !freshIds.has(String(n.id))).map((n) => [actorOf(n), Number(n.y) + extentOf(actorOf(n)).middle]));
    // Horizontal lanes are one above the other: a node can only follow the neighbours of its own lane.
    const own = new Set(regions.flatMap(({ id }) => currentNodes.filter((n) => (id ? drawnLane(n) === id : !laneOfNode(n))).map(actorOf)));
    const followed = horizontal ? links.filter(({ source, target }) => own.has(source) && own.has(target)) : links;
    for (const [actor, y] of alignStacks(stacks, extentOf, followed, fixed)) heights.set(actor, y);
  };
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
      const height = heights.get(actorOf(node));
      let offset = height === undefined ? used.get(level)! : height - originY;
      // The room is looked for where the node will be: on the grid, as the nodes already there are.
      const spot = () => snapPoint({ x, y: originY + offset }, snapGrid);
      let at = spot();
      // A box laid along its flows may be wider than the grid: the whole of it is kept clear.
      const box = layouts.get(actorOf(node));
      const right = box ? box.width - NODE_SIZE.width : 0;
      while (occupied.some((p) => p.x - at.x > -stepX && p.x - at.x < right + stepX && Math.abs(p.y - at.y) < stepY)) { offset += stepY; at = spot(); }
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
  /** The centres of what this call placed in containers already in the graph, and the far edges reached in each lane. */
  const addedCentres: Array<{ x: number; y: number; lane: string | undefined }> = [];
  const reached = new Map<string, { right: number; bottom: number }>();
  const reach = (root: Row, at: { x: number; y: number }) => {
    const laneId = drawnLane(root);
    addedCentres.push({ ...at, lane: laneId });
    if (!laneId) return;
    const far = reached.get(laneId) ?? { right: -Infinity, bottom: -Infinity };
    reached.set(laneId, {
      right: Math.max(far.right, at.x + NODE_SIZE.width / 2 + grid.padding),
      bottom: Math.max(far.bottom, at.y + NODE_SIZE.height / 2 + grid.padding),
    });
  };
  /**
   * What a box of `root` must not cover: the nodes of its lane (or those outside every lane) and what this call added
   * there. The other lanes are pushed away by the one that grows.
   */
  const obstaclesOf = (root: Row, ignored: Set<string>) => [
    ...currentNodes.filter((n) => n.id !== root.id && !ignored.has(String(n.id)) && drawnLane(n) === drawnLane(root)).map((n) => ({ x: Number(n.x), y: Number(n.y) })),
    ...addedCentres.filter((centre) => centre.lane === drawnLane(root)),
  ];
  /**
   * The first free case of a container already in the graph, from its top left corner, row by row: clear of every
   * node there (its neighbours stay where they are) and inside the width of its lane. Nothing moves, so the
   * container grows downward.
   */
  const freeCase = (root: Row, columns: number, ignored: Set<string>) => {
    const lane = lanes.find((l) => String(l.id) === drawnLane(root));
    const others = obstaclesOf(root, ignored);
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
  /**
   * Where the content of a box first drawn on a node already there goes, from `origin`, and how it is laid. Its lane
   * widens only when no lane lies beyond it, and the columns wrap otherwise; the content then goes down until it
   * covers no other node. The actor node only moves to centre the box on itself (`Placement.centred`).
   */
  const freeBox = (root: Row, ids: string[], ignored: Set<string>) => {
    const owner = actorOf(root);
    let layout = layouts.get(owner)!;
    const lane = lanes.find((l) => String(l.id) === drawnLane(root));
    const left = lane ? Number(lane.x) + marginLeft : -Infinity;
    const right = lane ? Number(lane.x) + Number(lane.width) - grid.padding : Infinity;
    const mayWiden = !lane || horizontal || !lanes.some((l) => l !== lane && Number(l.x) >= Number(lane.x) + Number(lane.width));
    if (!mayWiden && layout.width - 2 * NODE_GAP > right - left) {
      const maxColumns = Math.max(1, Math.floor((right - left + NODE_GAP) / stepX));
      layout = contentLayout(ids, flowsOf.get(owner)!, { rightToLeft, maxColumns });
      layouts.set(owner, layout);
    }
    const slots = [...layout.slots.values()];
    const centred = added.centred?.includes(owner) === true;
    const centre = centred ? snapPoint({ x: middle(slots.map((s) => s.x)), y: middle(slots.map((s) => s.y)) }, snapGrid) : { x: 0, y: 0 };
    const inner = layout.width - 2 * NODE_GAP;
    let x = Number(root.x) - centre.x;
    if (lane) x = Math.max(left + NODE_SIZE.width / 2, Math.min(x, right - inner + NODE_SIZE.width / 2));
    const others = obstaclesOf(root, ignored);
    const top = lane ? Number(lane.y) + marginTop + NODE_SIZE.height / 2 : -Infinity;
    let origin = snapPoint({ x, y: Math.max(top, Number(root.y) - centre.y) }, snapGrid);
    const node = centred ? origin : undefined;
    const covers = () => others.some((p) => p.x - origin.x > -stepX && p.x - origin.x < layout.width - NODE_SIZE.width + stepX
      && p.y - origin.y > -stepY && p.y - origin.y < layout.height - NODE_SIZE.height + stepY);
    for (let row = 0; row < 200 && covers(); row++) origin = snapPoint({ x: origin.x, y: origin.y + stepY }, snapGrid);
    return { origin, node, layout };
  };
  /** Places what the containers receive in this call inside them, before the lanes are fitted around it. */
  const placeContentOf = async (roots: Row[]) => {
    for (const root of roots) {
      const owner = actorOf(root);
      const plan = contentPlan.get(owner);
      if (!plan || contentDone.has(owner)) continue;
      contentDone.add(owner);
      const first = existingCount.get(owner) ?? 0;
      const columns = contentGrid(first + plan.length).columns;
      const exact = freshIds.has(String(root.id));
      const ignored = new Set<string>();
      let layout = layouts.get(owner);
      let origin: { x: number; y: number } | undefined;
      if (layout && !exact) {
        const box = freeBox(root, plan.map((entry) => entry.id), ignored);
        layout = box.layout;
        origin = box.origin;
        if (box.node && (box.node.x !== Number(root.x) || box.node.y !== Number(root.y))) {
          root.x = box.node.x;
          root.y = box.node.y;
          await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: root.id }, input: box.node });
        }
      }
      for (const [i, entry] of plan.entries()) {
        const slot = layout?.slots.get(entry.id) ?? contentSlot(first + i, first + plan.length);
        const inSlot = () => snapPoint({ x: Number(origin?.x ?? root.x) + slot.x, y: Number(origin?.y ?? root.y) + slot.y }, snapGrid);
        const at = (exact || layout ? undefined : freeCase(root, columns, ignored)) ?? inSlot();
        if (!exact) reach(root, at);
        contentNodes.push(...await placeContent(mcl, locator, graphId, entry.kind, [entry.id], at, true));
      }
    }
  };
  // The lanes as they were, to tell which ones this call enlarges or shifts.
  const lanesBefore = new Map(lanes.map((l) => [String(l.id), { x: Number(l.x), y: Number(l.y), width: Number(l.width), height: Number(l.height) }]));
  let changedLanes = false;
  const roomOfLanes = lanes.map((lane) => ({ id: String(lane.id), top: Number(lane.y) + marginTop + NODE_SIZE.height / 2, lane: Number(lane.height) - marginTop - grid.padding + NODE_GAP }));
  if (horizontal) for (const room of roomOfLanes) alignRegions([room]);
  else alignRegions(roomOfLanes);
  for (const lane of lanes) {
    const members = currentNodes.filter((n) => n.kind === "actor" && drawnLane(n) === String(lane.id));
    const fresh = members.filter((n) => freshIds.has(String(n.id)));
    if (!fresh.length) continue;
    const levels = actorLevels(members.map(actorOf).filter(Boolean), levelLinks);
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
  await placeContentOf(currentNodes.filter((n) => n.kind === "actor" && drawnLane(n)));
  for (const [laneId, far] of reached) {
    const lane = lanes.find((l) => String(l.id) === laneId);
    if (!lane) continue;
    const width = Math.max(Number(lane.width), snapSize(far.right - Number(lane.x), snapGrid));
    const height = Math.max(Number(lane.height), snapSize(far.bottom - Number(lane.y), snapGrid));
    if (width === Number(lane.width) && height === Number(lane.height)) continue;
    lane.width = width;
    lane.height = height;
    changedLanes = true;
    await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: lane.id }, input: { width, height } });
  }
  if (changedLanes) {
    // Keeps the groups touching and shifts the lanes a grown one would newly cover, with their nodes.
    await settleLanes(mcl, locator, graphId, { before: lanesBefore });
    lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
    const moved = new Map((await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } })).map((n) => [String(n.id), n]));
    for (const node of currentNodes) Object.assign(node, { x: moved.get(String(node.id))?.x, y: moved.get(String(node.id))?.y });
  }
  // Actors outside every lane are placed by the levels of their flows, as in a lane, below the lanes.
  const loose = currentNodes.filter((n) => n.kind === "actor" && !laneOfNode(n));
  const looseFresh = loose.filter((n) => freshIds.has(String(n.id)));
  if (looseFresh.length) {
    const settled = loose.filter((n) => !freshIds.has(String(n.id)));
    const belowLanes = (lanes.length ? Math.max(...lanes.map((l) => Number(l.y) + Number(l.height))) + grid.padding : grid.padding) + NODE_SIZE.height / 2;
    const originX = settled.length ? Math.min(...settled.map((n) => Number(n.x))) : grid.padding + NODE_SIZE.width / 2;
    const originY = Math.max(belowLanes, settled.length ? Math.min(...settled.map((n) => Number(n.y))) : 0);
    // Nodes already there count in the levels and pull their successors away from them.
    const levels = actorLevels(loose.map(actorOf).filter(Boolean), levelLinks);
    const maxLevel = Math.max(0, ...looseFresh.map((n) => levels.get(actorOf(n)) ?? 0));
    const spans = levelSpans(loose, levels);
    // Every node already in the graph, and the new ones just placed in a lane.
    const obstacles = currentNodes.filter((n) => !freshIds.has(String(n.id)) || laneOfNode(n));
    alignRegions([{ id: "", top: originY }]);
    await placeFresh(loose, obstacles, levels, (level) => originX + (leftToRight ? sum(spans.slice(0, level)) : sum(spans.slice(level + 1, maxLevel + 1))), originY);
    await placeContentOf(loose);
  }
  // Containers outside the lanes this call fitted, and the ones that only receive content.
  await placeContentOf(currentNodes.filter((n) => n.kind === "actor"));
  const freeNodes = page.actorId ? await placeActorContent(mcl, locator, graphId, page.actorId, added.held ?? [], added.transformations ?? [], currentNodes, { stepX, stepY, grid: snapGrid }) : [];
  return [...createdNodes.map((n) => String(n.id)), ...contentNodes, ...freeNodes];
}

/**
 * Draws what the actor of a graph holds and transforms as free nodes, placed by the links between them: an item that
 * only goes out in the first column, one that only comes in in the last, the others between, then each transformation
 * between the items of its lines. Nothing already placed moves.
 */
async function placeActorContent(
  mcl: MclAccess, locator: string, graphId: string, actorId: string, held: Row[], transformations: Row[], nodes: Row[],
  size: { stepX: number; stepY: number; grid: Parameters<typeof snapPoint>[1] },
): Promise<string[]> {
  const shown = new Set(nodes.map((n) => refId(n.held_item)).filter(Boolean));
  const fresh = held.filter((h) => refId(h.holder) === actorId && !shown.has(String(h.id)));
  const drawnTransformations = new Set(nodes.map((n) => refId(n.transformation)).filter(Boolean));
  const drawnAsEdges = edgeDrawn(await run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" }), await nodeTransformations(mcl, locator, graphId));
  const freshTransformations = transformations.filter((t) => refId(t.holder) === actorId && !drawnTransformations.has(String(t.id)) && !drawnAsEdges.has(String(t.id)));
  if (!fresh.length && !freshTransformations.length) return [];
  const query = (schema: string) => run(mcl, locator, { kind: "query", schema });
  const [flows, lines, allTransformations, allHeld] = await Promise.all([
    query("scflow.flow"), query("scflow.transformation_line"), query("scflow.transformation"), query("scflow.held_item"),
  ]);
  const ownTransformations = new Set(allTransformations.filter((t) => refId(t.holder) === actorId).map((t) => String(t.id)));
  const ownLines = lines.filter((line) => ownTransformations.has(refId(line.transformation) ?? ""));
  const own = new Set(allHeld.filter((h) => refId(h.holder) === actorId).map((h) => String(h.id)));
  // The links between two held items of the actor: its internal flows.
  const links = flows.filter((link) => own.has(refId(link.from_held_item) ?? "") && own.has(refId(link.to_held_item) ?? ""));
  const xs = nodes.map((n) => Number(n.x)), ys = nodes.map((n) => Number(n.y));
  // A column is left between the sources and the ends for the transformations.
  const firstX = xs.length ? Math.min(...xs) : 0, lastX = Math.max(xs.length ? Math.max(...xs) : 0, firstX + size.stepX * (ownLines.length ? 2 : 1));
  const occupied = nodes.map((n) => ({ x: Number(n.x), y: Number(n.y) }));
  const mean = (values: number[], fallback: number) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : fallback);
  const free = (x: number, y: number) => {
    let at = snapPoint({ x, y }, size.grid);
    while (occupied.some((p) => Math.abs(p.x - at.x) < size.stepX && Math.abs(p.y - at.y) < size.stepY)) at = snapPoint({ x: at.x, y: at.y + size.stepY }, size.grid);
    occupied.push(at);
    return at;
  };
  const inputs = fresh.map((h) => {
    const id = String(h.id);
    // A line of a transformation counts as a link: what it consumes goes out, what it produces comes in.
    const roles = ownLines.filter((line) => refId(line.held_item) === id).map((line) => line.role);
    const goesOut = links.some((link) => refId(link.from_held_item) === id) || roles.includes("consumed");
    const comesIn = links.some((link) => refId(link.to_held_item) === id) || roles.includes("produced");
    const x = goesOut && !comesIn ? firstX : comesIn && !goesOut ? lastX : (firstX + lastX) / 2;
    return { graph: graphId, kind: "held_item", held_item: id, ...free(x, ys.length ? Math.min(...ys) : 0) };
  });
  const created = inputs.length ? await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: inputs }) : [];
  if (!freshTransformations.length) return created.map((n) => String(n.id));
  const all = [...nodes, ...created];
  const transformationInputs = freshTransformations.map((transformation) => {
    const items = new Set(lines.filter((line) => refId(line.transformation) === String(transformation.id)).map((line) => refId(line.held_item) ?? ""));
    const neighbours = all.filter((n) => n.kind === "held_item" && items.has(refId(n.held_item) ?? ""));
    const at = free(mean(neighbours.map((n) => Number(n.x)), (firstX + lastX) / 2), mean(neighbours.map((n) => Number(n.y)), ys.length ? Math.min(...ys) : 0));
    return { graph: graphId, kind: "transformation", transformation: String(transformation.id), ...at };
  });
  const drawn = await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: transformationInputs });
  return [...created, ...drawn].map((n) => String(n.id));
}

/**
 * The depth the layout of a graph gives to a flow, from the direction of its type
 * and the main domain of the graph, before any edge draws it.
 */
async function flowDepths(mcl: MclAccess, locator: string, graphId: string): Promise<{ depthOf: (flow: Row) => number; domainOf: (flow: Row) => string; mainDomain: string }> {
  const query = (schema: string) => run(mcl, locator, { kind: "query", schema: `scflow.${schema}` });
  const [[graph], types, items, itemTypes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } }),
    query("flow_type"), query("item"), query("item_type"),
  ]);
  const byId = (rows: Row[]) => new Map(rows.map((row) => [String(row.id), row]));
  const typeById = byId(types), itemById = byId(items), itemTypeById = byId(itemTypes);
  const mainDomain = String(graph?.main_domain ?? "");
  const domainOf = (flow: Row) => String(typeById.get(refId(flow.type) ?? "")?.domain ?? itemTypeById.get(refId(itemById.get(refId(flow.item) ?? "")?.type) ?? "")?.domain ?? "");
  const depthOf = (flow: Row) => layoutDepth({ domain: domainOf(flow), mainDomain, direction: typeById.get(refId(flow.type) ?? "")?.direction as FlowTypeDirection | undefined });
  return { depthOf, domainOf, mainDomain };
}

// ---- containers: drops onto an actor create its content --------------------

export interface Container {
  nodeId: string;
  actorId: string;
}

/**
 * The actor that receives a drop on `targetNodeId`: the node's actor, or the
 * actor whose box holds the item or transformation node. On the graph of an actor, that actor, with no node. On the
 * graph of a route, the actor of the box under the drop, else the route, with no node.
 * Null when nothing is under the drop on a graph of the network.
 */
export async function resolveContainer(mcl: MclAccess, locator: string, graphId: string, targetNodeId?: string | null): Promise<Container | null> {
  const graphActor = await graphActorOf(mcl, locator, graphId);
  if (graphActor) return { nodeId: "", actorId: graphActor };
  const route = await graphRouteOf(mcl, locator, graphId);
  if (!targetNodeId) return route ? { nodeId: "", actorId: route } : null;
  const nodes = await projectNodes(mcl, locator, graphId, "en");
  let node = nodes.find((n) => n.id === targetNodeId);
  if (node?.parentId) node = nodes.find((n) => n.id === node!.parentId);
  if (node?.kind === "actor" && node.actorId) return { nodeId: node.id, actorId: node.actorId };
  return route ? { nodeId: "", actorId: route } : null;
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
  const peers = schema === "scflow.actor" ? await run(mcl, locator, { kind: "query", schema: "scflow.route" }) : [];
  for (const row of [...await run(mcl, locator, { kind: "query", schema }), ...peers]) {
    if (sameScope(row) && typeof row.name === "string") taken.add(row.name.trim());
  }
  let n = 1;
  while (taken.has(n === 1 ? base : `${base} ${n}`)) n++;
  return n === 1 ? base : `${base} ${n}`;
}


/**
 * Shows content nodes in an actor box. Held items may be shown several times
 * (`repeat`: each drop adds a node for the same held_item, e.g. an input
 * and an output instance); otherwise already shown ids are skipped.
 */
async function placeContent(mcl: MclAccess, locator: string, graphId: string, kind: "held_item" | "transformation", ids: string[], position: { x: number; y: number }, repeat = false): Promise<string[]> {
  const nodes = repeat ? [] : await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
  const placed = new Set(nodes.map((n) => refId(n[kind])).filter(Boolean));
  const snapGrid = await graphGridOf(mcl, locator, graphId);
  const closed = await closedContent(mcl, locator, graphId, kind);
  const inputs = ids.filter((id) => !placed.has(id) && !closed.has(id)).map((id, i) => ({ graph: graphId, kind, [kind]: id, ...snapPoint({ x: position.x + i * 24, y: position.y + i * 24 }, snapGrid) }));
  if (!inputs.length) return [];
  return (await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: inputs })).map((n) => String(n.id));
}

/** The held items or transformations of the actors a graph shows closed. */
async function closedContent(mcl: MclAccess, locator: string, graphId: string, kind: "held_item" | "transformation"): Promise<Set<string>> {
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
  const actors = new Set(nodes.flatMap((n) => (n.closed === true ? refId(n.actor) ?? [] : [])));
  if (!actors.size) return new Set();
  const rows = await run(mcl, locator, { kind: "query", schema: `scflow.${kind}` });
  return new Set(rows.filter((row) => actors.has(refId(row.holder) ?? "")).map((row) => String(row.id)));
}

/** One new item per item type, named after it. Returns the item ids. */
export async function createItemsFromTypes(mcl: MclAccess, locator: string, typeIds: string[]): Promise<string[]> {
  const itemIds: string[] = [];
  for (const typeId of typeIds) {
    const [type] = await run(mcl, locator, { kind: "query", schema: "scflow.item_type", filters: { id: typeId } });
    if (!type) continue;
    const item = await executeModelAction(mcl, locator, "scflow/create_item", { name: await uniqueNameOf(mcl, locator, "scflow.item", type, "Item"), type: typeId });
    itemIds.push(String(item.id));
  }
  return itemIds;
}

/**
 * Drop of items and item types on an actor: each item is held there (an
 * item type first creates an item named after it) and shown in its box.
 * Returns the held_item ids.
 */
export async function addItemsToActor(mcl: MclAccess, locator: string, graphId: string, input: { itemIds?: string[]; itemTypeIds?: string[] }, container: Container, position: { x: number; y: number }): Promise<string[]> {
  const itemIds = [...(input.itemIds ?? []), ...await createItemsFromTypes(mcl, locator, input.itemTypeIds ?? [])];
  const heldIds: string[] = [];
  for (const itemId of itemIds) {
    const held = await executeModelAction(mcl, locator, "scflow/hold_item", { holder: container.actorId, item: itemId });
    heldIds.push(String(held.id));
  }
  await placeContent(mcl, locator, graphId, "held_item", heldIds, position, true);
  await showOpenContent(mcl, locator, graphId, [container.actorId]);
  return heldIds;
}

/** Drop of transformation types on an actor: one transformation each, named after the type, shown in its box. */
export async function addTransformationsFromTypes(mcl: MclAccess, locator: string, graphId: string, typeIds: string[], container: Container, position: { x: number; y: number }): Promise<string[]> {
  const ids: string[] = [];
  for (const typeId of typeIds) {
    const [type] = await run(mcl, locator, { kind: "query", schema: "scflow.transformation_type", filters: { id: typeId } });
    if (!type) continue;
    const t = await executeModelAction(mcl, locator, "scflow/create_transformation", { name: await uniqueNameOf(mcl, locator, "scflow.transformation", type, "Transformation", (row) => refId(row.holder) === container.actorId), type: typeId, holder: container.actorId });
    ids.push(String(t.id));
  }
  await placeContent(mcl, locator, graphId, "transformation", ids, position);
  await showOpenContent(mcl, locator, graphId, [container.actorId]);
  return ids;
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
  /** Entity schema of the items: "actor", "item", "route" or "scope". */
  schema: "actor" | "item" | "route" | "scope";
  /** Type name in the requested language, shown as the section title. */
  title: string;
  /** The flow domains of the type of the section. */
  domains: string[];
  items: PaletteNodeView[];
}

/**
 * Entities grouped in one section per type: item types first, then actor,
 * route and scope types, sections and their items sorted by label. Look = type look
 * overridden by the first styled tag; domains come from the type so the
 * shared domain filter applies. Never filtered by graph presence: an item can
 * be held by several actors. Types without entities keep their section.
 */
export async function projectEntityPaletteSections(mcl: MclAccess, locator: string, language: string): Promise<EntityPaletteSectionView[]> {
  // A tile shows the reference of its entity: the qualified name when two share the short one.
  const references = await namedReferences(mcl, locator, nameScopesOf([SCFLOW_MODULE as never]));
  const [actors, items, actorTypes, itemTypes, tagRows, routes, routeTypes, scopes, scopeTypes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item_type" }),
    optionalGraphRows(mcl, locator, "graph.tag_node_style"),
    run(mcl, locator, { kind: "query", schema: "scflow.route" }),
    run(mcl, locator, { kind: "query", schema: "scflow.route_type" }),
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
    run(mcl, locator, { kind: "query", schema: "scflow.scope_type" }),
  ]);
  const tagStyles = tagStyleMap(tagRows);
  const group = (schema: EntityPaletteSectionView["schema"], typeSchema: string, rows: Row[], types: Row[], defaults: NodeStyle): EntityPaletteSectionView[] => {
    const typeById = new Map(types.map((t) => [String(t.id), t]));
    const itemsByType = new Map<string, PaletteNodeView[]>();
    for (const r of rows) {
      const typeId = refId(schema === "route" ? r.route_type : r.type) ?? "";
      const type = typeById.get(typeId);
      const domains = schema !== "item"
        ? (Array.isArray(type?.domains) ? (type!.domains as string[]) : [])
        : (type?.domain ? [String(type.domain)] : []);
      const look = schema === "route" ? { ...toStyle(type, defaults), icon: routeTypeIcon(type) } : toStyle(type, defaults);
      const node: PaletteNodeView = {
        id: String(r.id),
        label: references.get(String(r.id))?.reference ?? pick(r.name, language),
        names: namesOf(r.name),
        domains,
        style: toStyle(tagStyleOf(r.tags, tagStyles), look, true),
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
          domains: Array.isArray(t.domains) ? (t.domains as string[]) : t.domain ? [String(t.domain)] : [],
          items: (itemsByType.get(typeId) ?? []).sort((a, b) => a.label.localeCompare(b.label, language)),
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title, language));
  };
  return [
    ...group("item", "item_type", items, itemTypes, ITEM_NODE_STYLE),
    ...group("actor", "actor_type", actors, actorTypes, DEFAULT_NODE_STYLE),
    ...group("route", "route_type", routes, routeTypes, ROUTE_NODE_STYLE),
    ...group("scope", "scope_type", scopes, scopeTypes, DEFAULT_NODE_STYLE),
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
    if (schema === "route_type") return { ...ROUTE_NODE_STYLE, color: typeLook(type).color ?? ROUTE_NODE_STYLE.color, icon: routeTypeIcon(type) };
    return toStyle(type, schema === "item_type" ? ITEM_NODE_STYLE : TRANSFORMATION_NODE_STYLE);
  };
  return types
    .map((t) => ({ id: String(t.id), label: pick(t.name, language) || String(t.id), names: namesOf(t.name), domains: schema === "transformation_type" ? undefined : Array.isArray(t.domains) ? (t.domains as string[]) : t.domain ? [String(t.domain)] : [], style: styleOf(t) }))
    .sort((a, b) => a.label.localeCompare(b.label, language))
    .map((t, i) => ({ ...t, x: (i % grid.columns) * grid.cell, y: Math.floor(i / grid.columns) * grid.cell }));
}

export type PaletteTypeSchema = "actor_type" | "item_type" | "transformation_type" | "scope_type" | "flow_type" | "route_type";

const PALETTE_TYPE_NAMES: Record<PaletteTypeSchema, Record<string, string>> = {
  flow_type: { en: "Flow type", fr: "Type de flux" },
  route_type: { en: "Route type", fr: "Type de route" },
  actor_type: { en: "Actor", fr: "Acteur" },
  item_type: { en: "Item", fr: "Item" },
  transformation_type: { en: "Transformation", fr: "Transformation" },
  scope_type: { en: "Scope type", fr: "Type de périmètre" },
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
  /** Domain of a new actor, item, flow or route type; without one, "physical" for the last three. */
  domain?: string,
): Promise<string> {
  // Domain actions require a non-empty name; the palette selects it for editing.
  const base = PALETTE_TYPE_NAMES[schema][language] ?? PALETTE_TYPE_NAMES[schema].en!;
  const taken = new Set((await run(mcl, locator, { kind: "query", schema: `scflow.${schema}` })).map((t) => pick(t.name, language)));
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base} ${i}`;
  const created = await executeModelAction(mcl, locator, `scflow/create_${schema}`, {
    name: { [language]: name },
    ...(schema === "item_type" || schema === "flow_type" ? { domain: domain ?? "physical" } : {}),
    ...(schema === "route_type" ? { domains: [domain ?? "physical"] } : {}),
    ...(schema === "actor_type" && domain ? { domains: [domain] } : {}),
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
          iconVariant: set(r.icon_variant) as NodeStyle["iconVariant"],
          shape: (set(r.shape) as NodeStyle["shape"]) ?? "round-rectangle",
          labelPosition: set(r.label_position) as NodeStyle["labelPosition"],
        }
        : { ...DEFAULT_NODE_STYLE, color: set(r.color) ?? "#64748b", icon: "tag", iconVariant: "outline", shape: "none", labelPosition: "inside" };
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
 * transformation, the mark of a source or demand, the edge of a flow, a transformation or one of its lines, the first leg of a route, the lane
 * of a scope. Null when the graph does not show it.
 */
export async function graphTargetOf(mcl: MclAccess, locator: string, graphId: string, entityId: string, shown?: { nodes: GraphNodeView[]; edges: GraphEdgeView[] }): Promise<AnnotationTarget | null> {
  const nodes = shown?.nodes ?? await projectNodes(mcl, locator, graphId, "en");
  const node = nodes.find((n) => (n.kind === "actor" && n.actorId === entityId) || n.heldItemId === entityId || n.transformationId === entityId || n.declarationId === entityId);
  if (node) return { type: "node", id: node.id };
  const edges = shown?.edges ?? await projectEdges(mcl, locator, graphId, "en", nodes);
  const edge = edges.find((e) => (e.kind === "flow" && e.flowId === entityId) || (e.kind === "flow_group" && e.flowIds?.includes(entityId)) || e.transformationId === entityId || e.transformationLineIds?.includes(entityId)
    || (e.kind === "route_leg" && (e.routeIds ? e.routeIds.includes(entityId) : e.routeId === entityId)));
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
  icon?: { name: string; variant?: NodeStyle["iconVariant"] };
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
  nodeEntries("item_types", titles.itemTypes, itemTypes, "held_item", ITEM_NODE_STYLE);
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

export { addRouteStops, createEmptyRoute, createRouteFromGroup, createRouteThroughActors, createRouteType, edgeFlowRows, inspectRoute, linkDomains, routeLinkOf, routeName, routeTypesForLink, setFlowsRoute, type EdgeFlowRow } from "./routes";
export { targetsFromGraph, targetsFromSelection, impactLines, inspectDelete, deleteTargets, type DeleteTarget, type DeleteSchema, type GraphDeleteImpact } from "./delete";
export * from "./domains";
export { groupByTags, geometryWrites, groupTagsOf, mergeEdges, tagBoxes, tagBoxId, type Bundle, type GroupedDrawing, type TagBox } from "./tagGroups";
export * from "./palette";
export * from "./actorMarks";

export { ANNOTABLE, drawnAs, interiorOf, listNotes, type ListedNote, type NoteFilter } from "./notes";
export { listTags, type ListedTag } from "./tags";
