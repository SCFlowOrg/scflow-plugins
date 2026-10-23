/**
 * Graph views of an SCFLOW model. Pure functions over an injected MclAccess +
 * locator (no kernel, no React). Register the schemas after
 * `@scfloworg/scflow-core`, whose schemas these reference.
 */
import type { MclAccess } from "@scfloworg/core";
import { createActor, createFlowsBetween, getCommonFlowDomains } from "@scfloworg/scflow-core";
import schemasYaml from "./schemas.yaml";

export const GRAPH_SCHEMAS = schemasYaml as {
  scalar_types: Record<string, unknown>[];
  schemas: Record<string, unknown>[];
};

type Row = Record<string, unknown>;

async function run(mcl: MclAccess, locator: string, command: unknown): Promise<Row[]> {
  const { after } = await mcl.runCommand(locator, command as never);
  return [...(after as Row[])];
}

/** Relation values may come back as a key or as `{ id }`. */
export function refId(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as Row).id === "string") return (value as Row).id as string;
  return undefined;
}

function pick(map: unknown, language: string): string {
  if (!map || typeof map !== "object") return "";
  const m = map as Record<string, string>;
  return m[language] || m.en || Object.values(m).find((v) => typeof v === "string" && v) || "";
}

/** The graph shown by default: the first flow_graph, created when none exists. */
export async function ensureGraph(mcl: MclAccess, locator: string, defaultName = "Graph"): Promise<string> {
  const existing = await run(mcl, locator, { kind: "query", schema: "flow_graph" });
  if (existing[0]) return String(existing[0].id);
  const [created] = await run(mcl, locator, {
    kind: "create",
    schema: "flow_graph",
    input: { display_name: { en: defaultName } },
  });
  return String(created!.id);
}

export async function findGraph(mcl: MclAccess, locator: string): Promise<string | null> {
  const existing = await run(mcl, locator, { kind: "query", schema: "flow_graph" });
  return existing[0] ? String(existing[0].id) : null;
}

export type FlowDirection = "left-to-right" | "right-to-left";

/** Old horizontal/vertical values remain readable, using the forward direction. */
export async function graphDirection(mcl: MclAccess, locator: string, graphId: string): Promise<FlowDirection> {
  const [graph] = await run(mcl, locator, { kind: "query", schema: "flow_graph", filters: { id: graphId } });
  return graph?.orientation === "right-to-left" ? "right-to-left" : "left-to-right";
}

export async function toggleGraphDirection(mcl: MclAccess, locator: string, graphId: string): Promise<FlowDirection> {
  const direction = await graphDirection(mcl, locator, graphId) === "left-to-right" ? "right-to-left" : "left-to-right";
  await run(mcl, locator, { kind: "update", schema: "flow_graph", filters: { id: graphId }, input: { orientation: direction } });
  return direction;
}

/**
 * Places actors in a graph (once each); returns the ids of created nodes.
 * `laneId` forces the lane of the new nodes (`null` = no lane); when omitted,
 * each node joins the lane of its actor's scope when the graph has one.
 */
export async function placeActors(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  actorIds: string[],
  position: { x: number; y: number },
  laneId?: string | null,
): Promise<string[]> {
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph_node", filters: { graph: graphId } });
  const placed = new Set(nodes.map((n) => refId(n.actor)).filter(Boolean));
  let laneOf = new Map<string, string>();
  if (laneId === undefined) {
    const [actors, lanes] = await Promise.all([
      run(mcl, locator, { kind: "query", schema: "actor" }),
      run(mcl, locator, { kind: "query", schema: "graph_lane", filters: { graph: graphId } }),
    ]);
    const scopeOf = new Map(actors.map((a) => [String(a.id), refId(a.scope)]));
    const laneOfScope = new Map(lanes.map((l) => [refId(l.scope), String(l.id)]));
    laneOf = new Map(
      actorIds.flatMap((id) => {
        const lane = laneOfScope.get(scopeOf.get(id) ?? "");
        return lane ? [[id, lane] as [string, string]] : [];
      }),
    );
  }
  const created: string[] = [];
  let i = 0;
  for (const actorId of actorIds) {
    if (placed.has(actorId)) continue;
    const lane = laneId ?? laneOf.get(actorId);
    const [node] = await run(mcl, locator, {
      kind: "create",
      schema: "graph_node",
      input: { graph: graphId, kind: "actor", actor: actorId, x: position.x + i * 24, y: position.y + i * 24, ...(lane ? { lane } : {}) },
    });
    created.push(String(node!.id));
    placed.add(actorId);
    i += 1;
  }
  return created;
}

/** Moves a node; `laneId` (when passed) also changes its lane, `null` leaves every lane. */
export async function moveNode(mcl: MclAccess, locator: string, nodeId: string, position: { x: number; y: number }, laneId?: string | null) {
  const input: Row = { x: position.x, y: position.y };
  if (laneId !== undefined) input.lane = laneId;
  await run(mcl, locator, { kind: "update", schema: "graph_node", filters: { id: nodeId }, input });
}

/** Removes nodes (and their edges) from the graph only; the actors stay. */
export async function removeNodes(mcl: MclAccess, locator: string, nodeIds: string[]) {
  if (nodeIds.length === 0) return;
  const ids = new Set(nodeIds);
  const edges = await run(mcl, locator, { kind: "query", schema: "graph_edge" });
  const doomed = edges.filter((e) => ids.has(refId(e.source) ?? "") || ids.has(refId(e.target) ?? ""));
  if (doomed.length) await removeEdges(mcl, locator, doomed.map((e) => String(e.id)));
  await run(mcl, locator, { kind: "delete", schema: "graph_node", filters: { or: nodeIds.map((id) => ({ id })) } });
}

export async function removeEdges(mcl: MclAccess, locator: string, edgeIds: string[]) {
  if (edgeIds.length === 0) return;
  await run(mcl, locator, { kind: "delete", schema: "graph_edge", filters: { or: edgeIds.map((id) => ({ id })) } });
}

export interface GraphEdgeView {
  id: string;
  source: string;
  target: string;
  kind: "flow" | "containment";
  flowId?: string;
  routing: "taxi" | "straight";
  label: string;
  depth: number;
}

/** Resolve only actor nodes belonging to the requested graph. */
async function edgeActors(mcl: MclAccess, locator: string, graphId: string, source: string, target: string) {
  if (!source || !target || source === target) return null;
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph_node", filters: { graph: graphId } });
  const from = nodes.find((node) => String(node.id) === source && node.kind === "actor");
  const to = nodes.find((node) => String(node.id) === target && node.kind === "actor");
  const sourceActor = refId(from?.actor);
  const destinationActor = refId(to?.actor);
  return sourceActor && destinationActor ? { source: sourceActor, destination: destinationActor } : null;
}

/** Read-only drop validation: no common domain means no possible flow. */
export async function getEdgeDomains(mcl: MclAccess, locator: string, graphId: string, source: string, target: string): Promise<string[]> {
  const actors = await edgeActors(mcl, locator, graphId, source, target);
  return actors ? getCommonFlowDomains(mcl, locator, actors) : [];
}

/** Every gesture creates fresh flows and one graph edge per common domain. */
export async function createEdge(mcl: MclAccess, locator: string, graphId: string, source: string, target: string): Promise<string[]> {
  const actors = await edgeActors(mcl, locator, graphId, source, target);
  if (!actors || (await getCommonFlowDomains(mcl, locator, actors)).length === 0) return [];
  const flows = await createFlowsBetween(mcl, locator, actors);
  if (flows.length === 0) return [];
  const edges = await run(mcl, locator, {
    kind: "create", schema: "graph_edge",
    input: flows.map((flow) => ({ graph: graphId, kind: "flow", source, target, flow: String(flow.id) })),
  });
  return edges.map((edge) => String(edge.id));
}

export async function projectEdges(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphEdgeView[]> {
  const [edges, flows, nodes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph_edge", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "flow" }),
    projectNodes(mcl, locator, graphId, language),
  ]);
  const flowById = new Map(flows.map((f) => [String(f.id), f]));
  const visibleNodes = new Set(nodes.map((n) => n.id));
  return edges.filter((e) => visibleNodes.has(refId(e.source) ?? "") && visibleNodes.has(refId(e.target) ?? "") && (e.kind !== "flow" || flowById.has(refId(e.flow) ?? ""))).map((e) => {
    const flowId = refId(e.flow);
    const flow = flowId ? flowById.get(flowId) : undefined;
    return {
      id: String(e.id),
      source: refId(e.source) ?? "",
      target: refId(e.target) ?? "",
      kind: (e.kind as GraphEdgeView["kind"]) ?? "flow",
      flowId,
      label: flow ? pick(flow.display_name, language) || String(flow.domain ?? "") : "",
      depth: typeof e.layout_depth === "number" ? e.layout_depth : 1,
      routing: e.routing === "straight" ? "straight" : "taxi",
    };
  });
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
  icon: "factory",
  iconVariant: "outline",
  shape: "round-rectangle",
  labelPosition: "inside",
};

function toStyle(row: Row | undefined): NodeStyle {
  if (!row) return DEFAULT_NODE_STYLE;
  return {
    color: (row.color as string) || DEFAULT_NODE_STYLE.color,
    icon: (row.icon as string) || DEFAULT_NODE_STYLE.icon,
    iconVariant: (row.icon_variant as NodeStyle["iconVariant"]) || DEFAULT_NODE_STYLE.iconVariant,
    shape: (row.shape as NodeStyle["shape"]) || DEFAULT_NODE_STYLE.shape,
    labelPosition: (row.label_position as NodeStyle["labelPosition"]) || DEFAULT_NODE_STYLE.labelPosition,
  };
}

export interface GraphNodeView {
  id: string;
  kind: "actor" | "item_at_actor";
  actorId?: string;
  label: string;
  style: NodeStyle;
  x: number;
  y: number;
  laneId?: string;
}

/** Nodes of a graph with labels resolved in `language`. */
export async function projectNodes(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphNodeView[]> {
  const [nodes, actors, types] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph_node", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "actor" }),
    run(mcl, locator, { kind: "query", schema: "actor_type" }),
  ]);
  const byId = new Map(actors.map((a) => [String(a.id), a]));
  const styleByType = new Map(types.map((t) => [String(t.id), t]));
  // Core clears optional references when an actor is deleted. Hide these
  // orphan presentation records without writing during a background read,
  // so undo restores the original node and its position in every graph.
  return nodes.filter((n) => n.kind !== "actor" || byId.has(refId(n.actor) ?? "")).map((n) => {
    const actorId = refId(n.actor);
    const actor = actorId ? byId.get(actorId) : undefined;
    const typeId = actor ? refId(actor.type) : undefined;
    return {
      id: String(n.id),
      kind: (n.kind as GraphNodeView["kind"]) ?? "actor",
      actorId,
      label: actor ? pick(actor.display_name, language) : "",
      style: toStyle(typeId ? styleByType.get(typeId) : undefined),
      x: Number(n.x ?? 0),
      y: Number(n.y ?? 0),
      laneId: refId(n.lane),
    };
  });
}

/** Creates one actor per type (named after the type) and places each in the graph. */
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
    const [type] = await run(mcl, locator, { kind: "query", schema: "actor_type", filters: { id: typeId } });
    if (!type) continue;
    const name = type.display_name && typeof type.display_name === "object" ? { ...(type.display_name as Row) } : { en: "Actor" };
    // scflow-core applies the type's default_scope.
    const actor = await createActor(mcl, locator, { display_name: name as Record<string, string>, type: typeId });
    actorIds.push(String(actor.id));
  }
  await placeActors(mcl, locator, graphId, actorIds, position, laneId);
  return actorIds;
}

export interface LaneStyle {
  color: string;
  group?: string;
}

export const DEFAULT_LANE_STYLE: LaneStyle = { color: "#64748b" };

function toLaneStyle(row: Row | undefined): LaneStyle {
  if (!row) return DEFAULT_LANE_STYLE;
  return {
    color: (row.color as string) || DEFAULT_LANE_STYLE.color,
    group: (row.group as string) || undefined,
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
 * One lane per scope in the graph: creates the missing lanes (stacked under
 * the existing ones) and prunes the lanes whose scope is gone.
 */
export async function ensureLanes(mcl: MclAccess, locator: string, graphId: string): Promise<Row[]> {
  const [scopes, lanes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scope" }),
    run(mcl, locator, { kind: "query", schema: "graph_lane", filters: { graph: graphId } }),
  ]);
  const scopeIds = new Set(scopes.map((s) => String(s.id)));
  const orphans = lanes.filter((l) => !refId(l.scope) || !scopeIds.has(refId(l.scope)!));
  if (orphans.length) {
    await run(mcl, locator, { kind: "delete", schema: "graph_lane", filters: { or: orphans.map((l) => ({ id: String(l.id) })) } });
  }
  const kept = lanes.filter((l) => !orphans.includes(l));
  const laned = new Set(kept.map((l) => refId(l.scope)).filter(Boolean));
  const missing = scopes.filter((s) => !laned.has(String(s.id)));
  if (!missing.length) return kept;
  const bottom = kept.length ? Math.max(...kept.map((l) => (Number(l.y) || 0) + (Number(l.height) || 200))) : 0;
  const created = await run(mcl, locator, {
    kind: "create",
    schema: "graph_lane",
    input: missing.map((s, i) => ({ graph: graphId, scope: String(s.id), x: 0, y: bottom + (bottom ? 20 : 0) + i * 220, width: 800, height: 200 })),
  });
  return [...kept, ...created];
}

/** Deletes the lanes of a graph whose scope is gone; returns the kept lanes. */
export async function pruneLanes(mcl: MclAccess, locator: string, graphId: string): Promise<Row[]> {
  const [scopes, lanes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scope" }),
    run(mcl, locator, { kind: "query", schema: "graph_lane", filters: { graph: graphId } }),
  ]);
  const scopeIds = new Set(scopes.map((s) => String(s.id)));
  const orphans = lanes.filter((l) => !refId(l.scope) || !scopeIds.has(refId(l.scope)!));
  if (orphans.length) {
    await run(mcl, locator, { kind: "delete", schema: "graph_lane", filters: { or: orphans.map((l) => ({ id: String(l.id) })) } });
  }
  return lanes.filter((l) => !orphans.includes(l));
}

/**
 * Adds a lane for each dropped scope not yet in the graph (stacked from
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
  const scopes = new Set((await run(mcl, locator, { kind: "query", schema: "scope" })).map((s) => String(s.id)));
  const missing = [...new Set(scopeIds)].filter((id) => scopes.has(id) && !laned.has(id));
  if (!missing.length) return [];
  const created = await run(mcl, locator, {
    kind: "create",
    schema: "graph_lane",
    input: missing.map((scope, i) => ({ graph: graphId, scope, x: position.x, y: position.y + i * 220, width: 800, height: 200 })),
  });
  const laneOfScope = new Map(created.map((l) => [refId(l.scope)!, String(l.id)]));
  const [actors, nodes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "actor" }),
    run(mcl, locator, { kind: "query", schema: "graph_node", filters: { graph: graphId } }),
  ]);
  const scopeOf = new Map(actors.map((a) => [String(a.id), refId(a.scope)]));
  for (const n of nodes) {
    if (refId(n.lane)) continue;
    const lane = laneOfScope.get(scopeOf.get(refId(n.actor) ?? "") ?? "");
    if (lane) await run(mcl, locator, { kind: "update", schema: "graph_node", filters: { id: String(n.id) }, input: { lane } });
  }
  return created.map((l) => String(l.id));
}

/** Lanes of a graph (only the scopes dropped into it), titled and styled from their scope. */
export async function projectLanes(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<GraphLaneView[]> {
  const lanes = await pruneLanes(mcl, locator, graphId);
  const scopes = await run(mcl, locator, { kind: "query", schema: "scope" });
  const byId = new Map(scopes.map((s) => [String(s.id), s]));
  return lanes.map((l) => {
    const scopeId = refId(l.scope);
    const scope = scopeId ? byId.get(scopeId) : undefined;
    const style = toLaneStyle(scope);
    return {
      id: String(l.id),
      scopeId,
      title: pick(l.label, language) || (scope ? pick(scope.display_name, language) : ""),
      color: style.color,
      group: style.group,
      x: Number(l.x ?? 0),
      y: Number(l.y ?? 0),
      width: Number(l.width ?? 800),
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
      schema: "graph_lane",
      filters: { id: l.id },
      input: { x: l.x, y: l.y, width: l.width, height: l.height },
    });
  }
}

/** Writes the group of a lane's scope (shared by every lane of that scope). */
export async function setLaneGroup(mcl: MclAccess, locator: string, laneId: string, groupId: string | null) {
  const [lane] = await run(mcl, locator, { kind: "query", schema: "graph_lane", filters: { id: laneId } });
  const scopeId = refId(lane?.scope);
  if (!scopeId) return;
  await run(mcl, locator, { kind: "update", schema: "scope", filters: { id: scopeId }, input: { group: groupId ?? "" } });
}

export interface PaletteNodeView {
  id: string;
  label: string;
  style: NodeStyle;
  x: number;
  y: number;
}

/** Actor types laid out on a fixed grid (not persisted), sorted by label. */
export async function projectActorTypePalette(
  mcl: MclAccess,
  locator: string,
  language: string,
  grid: { columns: number; cell: number } = { columns: 2, cell: 110 },
): Promise<PaletteNodeView[]> {
  const types = await run(mcl, locator, { kind: "query", schema: "actor_type" });
  return types
    .map((t) => ({ id: String(t.id), label: pick(t.display_name, language) || String(t.name ?? t.id), style: toStyle(t) }))
    .sort((a, b) => a.label.localeCompare(b.label, language))
    .map((t, i) => ({ ...t, x: (i % grid.columns) * grid.cell, y: Math.floor(i / grid.columns) * grid.cell }));
}

/** Ids of actors and flows, taken before a batch edit (e.g. an AI script). */
export interface ModelSnapshot {
  actors: Set<string>;
  flows: Set<string>;
}

export async function snapshotModel(mcl: MclAccess, locator: string): Promise<ModelSnapshot> {
  const ids = async (schema: string) => new Set((await run(mcl, locator, { kind: "query", schema })).map((r) => String(r.id)));
  return { actors: await ids("actor"), flows: await ids("flow") };
}

/**
 * Actors created since `before` without a scope get the default_scope of their
 * type (what scflow-core's createActor does), so script-created actors follow
 * the same rule. Returns the ids of the updated actors.
 */
export async function applyDefaultScopes(mcl: MclAccess, locator: string, before: ModelSnapshot): Promise<string[]> {
  const fresh = (await run(mcl, locator, { kind: "query", schema: "actor" })).filter((a) => !before.actors.has(String(a.id)) && !refId(a.scope));
  if (!fresh.length) return [];
  const types = new Map((await run(mcl, locator, { kind: "query", schema: "actor_type" })).map((t) => [String(t.id), refId(t.default_scope)]));
  const updated: string[] = [];
  for (const a of fresh) {
    const scope = types.get(refId(a.type) ?? "");
    if (!scope) continue;
    await run(mcl, locator, { kind: "update", schema: "actor", filters: { id: String(a.id) }, input: { scope } });
    updated.push(String(a.id));
  }
  return updated;
}

/**
 * Shows in a graph what was created since `before`: one node per new actor
 * and one edge per new flow whose two actors have a node in that graph.
 * New nodes form one column right of the existing nodes: an actor whose scope
 * has a lane goes into that lane (stacked from its top, the lane grows to fit),
 * the others are stacked under the lanes.
 */
export async function addCreatedToGraph(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  before: ModelSnapshot,
  grid = { cell: 120, padding: 50 },
): Promise<{ nodes: string[]; edges: string[] }> {
  const actors = (await run(mcl, locator, { kind: "query", schema: "actor" })).filter((a) => !before.actors.has(String(a.id)));
  const flows = (await run(mcl, locator, { kind: "query", schema: "flow" })).filter((f) => !before.flows.has(String(f.id)));
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph_node", filters: { graph: graphId } });
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph_lane", filters: { graph: graphId } });
  const placed = new Set(nodes.map((n) => refId(n.actor)).filter(Boolean));
  const fresh = actors.filter((a) => !placed.has(String(a.id)));
  const minLaneX = lanes.length ? Math.min(...lanes.map((l) => Number(l.x) || 0)) : 0;
  const columnX = nodes.length ? Math.max(...nodes.map((n) => Number(n.x) || 0)) + grid.cell : minLaneX + grid.padding * 2;
  const laneOfScope = new Map(lanes.map((l) => [refId(l.scope), l]));
  const bottom = lanes.length ? Math.max(...lanes.map((l) => (Number(l.y) || 0) + (Number(l.height) || 0))) : null;
  let freeY = bottom !== null ? bottom + grid.padding : nodes.length ? Math.min(...nodes.map((n) => Number(n.y) || 0)) : 0;
  const countIn = new Map<string, number>();
  const inputs = fresh.map((a) => {
    const lane = laneOfScope.get(refId(a.scope));
    if (!lane) {
      const y = freeY;
      freeY += grid.cell;
      return { graph: graphId, kind: "actor", actor: String(a.id), x: columnX, y };
    }
    const laneId = String(lane.id);
    const i = countIn.get(laneId) ?? 0;
    countIn.set(laneId, i + 1);
    return { graph: graphId, kind: "actor", actor: String(a.id), x: columnX, y: (Number(lane.y) || 0) + grid.padding + i * grid.cell, lane: laneId };
  });
  const createdNodes = inputs.length ? await run(mcl, locator, { kind: "create", schema: "graph_node", input: inputs }) : [];
  for (const lane of lanes) {
    const count = countIn.get(String(lane.id));
    if (!count) continue;
    const needH = grid.padding * 2 + (count - 1) * grid.cell;
    const needW = columnX - (Number(lane.x) || 0) + grid.padding * 2;
    const input: Row = {};
    if ((Number(lane.height) || 0) < needH) input.height = needH;
    if ((Number(lane.width) || 0) < needW) input.width = needW;
    if (Object.keys(input).length) await run(mcl, locator, { kind: "update", schema: "graph_lane", filters: { id: String(lane.id) }, input });
  }
  const nodeOf = new Map<string, string>();
  for (const n of [...nodes, ...createdNodes]) if (n.kind === "actor" && refId(n.actor)) nodeOf.set(refId(n.actor)!, String(n.id));
  const edged = new Set((await run(mcl, locator, { kind: "query", schema: "graph_edge", filters: { graph: graphId } })).map((e) => refId(e.flow)));
  const edgeInputs = flows.flatMap((f) => {
    const source = nodeOf.get(refId(f.source) ?? "");
    const target = nodeOf.get(refId(f.destination) ?? "");
    return source && target && !edged.has(String(f.id)) ? [{ graph: graphId, kind: "flow", source, target, flow: String(f.id) }] : [];
  });
  const edges = edgeInputs.length ? await run(mcl, locator, { kind: "create", schema: "graph_edge", input: edgeInputs }) : [];
  return { nodes: createdNodes.map((n) => String(n.id)), edges: edges.map((e) => String(e.id)) };
}
