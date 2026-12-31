/**
 * Edges of a graph. An edge draws a business entity (a flow group, a route leg,
 * the line of a flow on an item box, a transformation line): it is
 * derived from the model and the visible nodes. Its look comes from the flow
 * type or route type, then the tags; its labels and layout depth from the
 * settings of the graph. A `graph_edge` record holds the geometry only, keyed by
 * the same business entity, and exists once a field of it is edited.
 */
import type { MclAccess } from "@scfloworg/core";
import { runRecords as run } from "./modelActions";
import { layoutDepth, type FlowTypeDirection, type LayoutCorrection } from "./depth";
import {
  flowViewId, groupFlows, lineViewId, namesLabel, routeDomains, withFlowCount, withMissingRoute,
  type DrawnFlow, type GroupKey, type RouteFacts,
} from "./edgeGroups";
import { optionalGraphRows, pick, projectNodes, refId, tagStyleMap, tagStyleOf, type GraphNodeView } from "./index";
import { productLineage } from "./productGraph";
import { reconnectTargets } from "./reconnect";
import { junctionViewId } from "./transformations";
import { descriptionLabel, flowContent, routeContent, typeChoice } from "./edgeLabels";
import { routeTypeIcon } from "./icons";
import { defaultRoutings } from "./routing";

type Row = Record<string, unknown>;

/** `boundary`: the dashed link of a boundary node, in the graph of a product. */
export type GraphEdgeKind = "flow_group" | "route_leg" | "flow" | "transformation_line" | "boundary";
export type EdgeRouting = "taxi" | "straight" | "curved";
export type EdgeLineStyle = "solid" | "dashed" | "dotted";

/** What an edge looks like: from the flow type or the route type, then the tags. */
export interface EdgeLook {
  color?: string;
  lineStyle: EdgeLineStyle;
  variant?: "block";
  width?: number;
  /** Contour of a block arrow; none when absent. */
  outlineColor?: string;
}

/** The geometry of an edge in one graph; a field left out takes the graph default. */
export interface EdgeGeometry {
  routing: EdgeRouting;
  taxiTurn: number;
  curveDistance: number;
  taxiDirection?: "horizontal" | "vertical";
  /** The record leaves the shape to the positions of the nodes (`routing: auto`). */
  autoRouting?: true;
  parallelIndex?: number;
  gap?: number;
  labelPlacement?: "along";
  /** What the label shows in place of the labels of the graph. */
  labelContent?: string;
  /** Whether a leg shows the icon of its route type, in place of the setting of the graph. */
  routeIcon?: string;
  fontSize?: number;
  /** Correction of the layout depth, and the extra levels of `longer`. */
  correction: LayoutCorrection;
  levels: number;
}

export interface GraphEdgeView extends EdgeLook, EdgeGeometry {
  id: string;
  source: string;
  target: string;
  kind: GraphEdgeKind;
  /** `flow`: the flow of the line. */
  flowId?: string;
  /** Group: its flows. Leg: the flows of its route, hidden behind it. */
  flowIds?: string[];
  /** Group or leg: how each of its flows is named as a view, and the flows in the same order. */
  memberIds?: string[];
  memberFlowIds?: string[];
  /** Group: the business key of its geometry. */
  groupKey?: GroupKey;
  /** Line or typed group: its flow type. */
  flowTypeId?: string;
  /** Leg: its route, the type of that route, and the stop that ends the leg. */
  routeId?: string;
  routeTypeId?: string;
  routeStopId?: string;
  /** Stands for several edges, to or from a box of a grouping tag; it has no geometry of its own. */
  merged?: boolean;
  /** Leg: the icon of its route type, when it is shown. */
  icon?: string;
  iconVariant?: "outline" | "silhouette";
  /** Merged legs: their routes. */
  routeIds?: string[];
  /** Merged edge: the edges it stands for; its shape is written on them. */
  parts?: GraphEdgeView[];
  /** Merged edge: every edge it stands for has the same hand-made shape. */
  shaped?: boolean;
  /** Leg: the actors of its two stops, in the order of the stops. */
  stopActors?: [string, string];
  /** Flow domain of the edge, `""` when unknown. */
  domain: string;
  /** Group or line: its flows are between two actors and have no route. */
  missingRoute?: boolean;
  /** A flow line or a group whose flows all travel on a route, from which they can be taken off. */
  routed?: boolean;
  /** Leg: the domains of the flows its route transports, else of its type; shown while one is. `domain` is the one the layout reads. */
  domains?: string[];
  /** Item of a line on an item box. */
  itemId?: string;
  transformationLineId?: string;
  /** Transformation line: its transformation, and every line the edge stands for. */
  transformationId?: string;
  transformationLineIds?: string[];
  /** Leg of a junction: what the lines of one transformation share. */
  chainId?: string;
  /** Leg into a junction: the arrow is on the leg that leaves it. */
  noArrow?: boolean;
  /** Its graph_edge record, once its geometry has been edited. */
  recordId?: string;
  label: string;
  /** Depth given to the flow layout. */
  depth: number;
  bidirectional: boolean;
  /** Tag style applied to the edge, if any. */
  tagStyleId?: string;
  /** Flow or group: the nodes each of its ends may be dropped on. */
  reconnect?: { source: string[]; target: string[] };
}

/** The icon a route leg shows: that of its route type, unless the edge, else its graph or its type, hides it. */
function legIcon(type: Row | undefined, chosen: unknown, graphShows: boolean): { icon?: string; iconVariant?: "outline" | "silhouette" } {
  const icon = (chosen === "shown" || (chosen !== "hidden" && graphShows && typeChoice(type, "route_icon") !== "hidden")) ? routeTypeIcon(type) : "";
  const variant = (type?.graph as { icon_variant?: unknown } | undefined)?.icon_variant;
  return icon ? { icon, ...(variant === "outline" || variant === "silhouette" ? { iconVariant: variant } : {}) } : {};
}

/** The record fields of the geometry of an edge. */
export const GEOMETRY_FIELDS = ["routing", "taxi_turn", "taxi_direction", "curve_distance", "parallel_index", "gap", "label_placement", "font_size", "label_content", "route_icon", "layout_correction", "layout_levels"] as const;
export type GeometryInput = Partial<Record<(typeof GEOMETRY_FIELDS)[number], unknown>>;

const defaultRouting = (kind: GraphEdgeKind): EdgeRouting => (kind === "transformation_line" ? "straight" : "taxi");

export function geometryOf(record: Row | undefined, kind: GraphEdgeKind): EdgeGeometry {
  const geometry: EdgeGeometry = {
    routing: record?.routing === "straight" || record?.routing === "curved" || record?.routing === "taxi" ? record.routing : defaultRouting(kind),
    // Always sent: the shell shows the bend or curve handle only with a concrete position.
    taxiTurn: typeof record?.taxi_turn === "number" ? Math.min(1, Math.max(0, record.taxi_turn)) : 0.5,
    curveDistance: typeof record?.curve_distance === "number" ? record.curve_distance : 40,
    correction: (record?.layout_correction as LayoutCorrection) || "normal",
    levels: Number(record?.layout_levels) > 0 ? Number(record!.layout_levels) : 1,
  };
  if (!record) return geometry;
  if (record.routing === "auto") geometry.autoRouting = true;
  if (record.taxi_direction === "horizontal" || record.taxi_direction === "vertical") geometry.taxiDirection = record.taxi_direction;
  if (typeof record.parallel_index === "number" && record.parallel_index >= 0) geometry.parallelIndex = record.parallel_index;
  if (typeof record.gap === "number" && record.gap > 0) geometry.gap = record.gap;
  if (typeof record.font_size === "number" && record.font_size > 0) geometry.fontSize = record.font_size;
  if (record.label_placement === "along") geometry.labelPlacement = "along";
  if (typeof record.label_content === "string" && record.label_content !== "graph") geometry.labelContent = record.label_content;
  if (typeof record.route_icon === "string" && record.route_icon !== "graph") geometry.routeIcon = record.route_icon;
  return geometry;
}

/** The look of a flow type or route type row: the values of the facet of the graph module. */
export function typeLook(type: Row | undefined): EdgeLook {
  const look = (type?.graph && typeof type.graph === "object" ? type.graph : {}) as Row;
  const out: EdgeLook = { lineStyle: look.line_style === "dashed" || look.line_style === "dotted" ? look.line_style : "solid" };
  if (typeof look.color === "string" && look.color) out.color = look.color;
  if (look.variant === "block") out.variant = "block";
  if (typeof look.width === "number" && look.width > 0) out.width = look.width;
  if (typeof look.outline_color === "string" && look.outline_color) out.outlineColor = look.outline_color;
  return out;
}

/** The tag style of an edge wins over the type look, field by field. */
export function withTags(look: EdgeLook, tags: unknown, styles: Map<string, Row>): EdgeLook & { tagStyleId?: string } {
  const style = tagStyleOf(tags, styles);
  if (!style) return look;
  const line = style.line_style as string | undefined;
  return {
    ...look,
    ...(typeof style.color === "string" && style.color ? { color: style.color } : {}),
    ...(line === "solid" || line === "dashed" || line === "dotted" ? { lineStyle: line } : {}),
    ...(typeof style.outline_color === "string" && style.outline_color ? { outlineColor: style.outline_color } : {}),
    tagStyleId: String(style.id),
  };
}

/** The tags every flow of a group carries: a tag style colors the link only when all of it is tagged. */
export function sharedTags(rows: Row[]): string[] {
  const lists = rows.map((row) => (Array.isArray(row.tags) ? (row.tags as unknown[]).map(String) : []));
  return (lists[0] ?? []).filter((tag) => lists.every((list) => list.includes(tag)));
}

type KeyedView = Pick<GraphEdgeView, "kind" | "groupKey" | "routeId" | "routeStopId" | "flowId" | "transformationLineId">;

/** The record of an edge view among the records of its graph. */
export function recordOfView(records: readonly Row[], view: KeyedView): Row | undefined {
  const same = records.filter((r) => r.kind === view.kind);
  if (view.kind === "flow_group") {
    const key = view.groupKey;
    if (!key) return undefined;
    return same.find((r) => {
      const ends = [refId(r.actor) ?? "", refId(r.other_actor) ?? ""].sort();
      if (ends[0] !== key.actor || ends[1] !== key.otherActor) return false;
      return key.flowTypeId ? refId(r.flow_type) === key.flowTypeId : !refId(r.flow_type) && r.domain === (key.domain || "none");
    });
  }
  if (view.kind === "route_leg") return same.find((r) => refId(r.route) === view.routeId && refId(r.route_stop) === view.routeStopId);
  if (view.kind === "flow") return same.find((r) => refId(r.flow) === view.flowId);
  return same.find((r) => refId(r.transformation_line) === view.transformationLineId);
}

/** The key of the record of an edge view. */
function recordKey(view: KeyedView): Row {
  if (view.kind === "flow_group") {
    const key = view.groupKey!;
    return {
      actor: key.actor, other_actor: key.otherActor,
      ...(key.flowTypeId ? { flow_type: key.flowTypeId } : { domain: key.domain || "none" }),
    };
  }
  if (view.kind === "route_leg") return { route: view.routeId, route_stop: view.routeStopId };
  if (view.kind === "flow") return { flow: view.flowId };
  return { transformation_line: view.transformationLineId };
}

/**
 * The record of an edge view, created on the first edit with the path it is
 * drawn with, so that creating it moves nothing.
 */
export async function ensureEdgeRecord(mcl: MclAccess, locator: string, graphId: string, view: GraphEdgeView): Promise<string> {
  const records = await run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: graphId } });
  const existing = recordOfView(records, view);
  if (existing) return String(existing.id);
  const [created] = await run(mcl, locator, {
    kind: "create",
    schema: "graph.graph_edge",
    input: {
      graph: graphId, kind: view.kind, ...recordKey(view), routing: view.routing, taxi_turn: view.taxiTurn, curve_distance: view.curveDistance,
      ...(view.taxiDirection ? { taxi_direction: view.taxiDirection } : {}),
    },
  });
  if (!created) throw new Error("Edge creation returned no record");
  return String(created.id);
}

/** Writes geometry fields of an edge in one graph, creating its record on the first edit; returns the record id. */
export async function shapeEdge(mcl: MclAccess, locator: string, graphId: string, view: GraphEdgeView, input: GeometryInput): Promise<string> {
  const changes: Row = { ...input };
  if (typeof changes.taxi_turn === "number") changes.taxi_turn = Math.min(1, Math.max(0, changes.taxi_turn));
  // Shaping an automatic edge by hand fixes the path it is drawn with, as the first edit does.
  const reshaped = changes.routing !== "auto" && ["routing", "taxi_turn", "taxi_direction", "curve_distance"].some((key) => key in changes);
  const drawn: Row = view.autoRouting && reshaped
    ? { routing: view.routing, taxi_turn: view.taxiTurn, curve_distance: view.curveDistance, taxi_direction: view.taxiDirection ?? "auto" }
    : {};
  const id = await ensureEdgeRecord(mcl, locator, graphId, view);
  await run(mcl, locator, { kind: "update", schema: "graph.graph_edge", filters: { id }, input: { ...drawn, ...changes } });
  return id;
}

/** Puts edges back to the default geometry: their records are deleted, the model is untouched. */
export async function resetEdges(mcl: MclAccess, locator: string, views: readonly GraphEdgeView[]): Promise<void> {
  const ids = [...new Set(views.flatMap((view) => (view.recordId ? [view.recordId] : [])))];
  if (ids.length) await run(mcl, locator, { kind: "delete", schema: "graph.graph_edge", filters: { or: ids.map((id) => ({ id })) } });
}

/** The box among `boxes` closest to `to`. */
function closest(boxes: GraphNodeView[], to: GraphNodeView | undefined): GraphNodeView | undefined {
  if (boxes.length < 2 || !to) return boxes[0];
  const distance = (box: GraphNodeView) => Math.hypot(box.x - to.x, box.y - to.y);
  return boxes.reduce((best, box) => (distance(box) < distance(best) ? box : best));
}

const domainsOf = (type: Row | undefined): string[] => (Array.isArray(type?.domains) ? (type.domains as string[]) : []);

/** The domain of several that gives the depth of an edge: the main domain of the graph, else a physical or service one. */
const levelDomain = (domains: readonly string[], mainDomain: string): string =>
  [mainDomain, "physical", "service"].find((domain) => domains.includes(domain)) ?? domains[0] ?? "";

/** The edges of a graph. `shown` gives its projected nodes when the caller already has them. */
export async function projectEdges(mcl: MclAccess, locator: string, graphId: string, language: string, shown?: GraphNodeView[]): Promise<GraphEdgeView[]> {
  const query = (schema: string) => run(mcl, locator, { kind: "query", schema });
  const nodes = shown ?? await projectNodes(mcl, locator, graphId, language);
  const [graphs, records, allFlows, flowTypes, items, itemTypes, allRoutes, routeTypes, routeStops, allLines, held, tagStyleRows] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: graphId } }),
    query("scflow.flow"), query("scflow.flow_type"), query("scflow.item"), query("scflow.item_type"),
    query("scflow.route"), query("scflow.route_type"), query("scflow.route_stop"),
    query("scflow.transformation_line"), query("scflow.held_item"),
    optionalGraphRows(mcl, locator, "graph.tag_edge_style"),
  ]);
  const graph = graphs[0];
  // The graph of a product draws the edges of its lineage only, and the routes that carry one of those flows.
  const lineage = await productLineage(mcl, locator, graphId);
  const inLineage = (rows: Row[], kept: Set<string> | undefined) => (kept ? rows.filter((row) => kept.has(String(row.id))) : rows);
  let flows = inLineage(allFlows, lineage?.flows);
  const lines = inLineage(allLines, lineage?.lines);
  let routes = inLineage(allRoutes, lineage && new Set(flows.flatMap((flow) => refId(flow.route) ?? [])));
  // The graph of a route draws its flows, and no route.
  const inside = refId(graph?.route);
  if (inside) {
    flows = flows.filter((flow) => refId(flow.route) === inside);
    routes = [];
  }
  const byId = (rows: readonly Row[]) => new Map(rows.map((row) => [String(row.id), row]));
  const tagStyles = tagStyleMap(tagStyleRows);
  const flowById = byId(flows), flowTypeById = byId(flowTypes), itemById = byId(items), itemTypeById = byId(itemTypes);
  const routeById = byId(routes), routeTypeById = byId(routeTypes);
  const mainDomain = String(graph?.main_domain ?? "");
  const flowLabels = String(graph?.flow_labels ?? "type");
  const routeLabels = String(graph?.route_labels ?? "type");
  const routeIcons = graph?.route_icons !== false;

  /** Geometry, record and layout depth of an edge. */
  const finish = (edge: Omit<GraphEdgeView, keyof EdgeGeometry | "depth" | "recordId" | "lineStyle"> & EdgeLook, direction?: FlowTypeDirection): GraphEdgeView => {
    const record = recordOfView(records, edge);
    const geometry = geometryOf(record, edge.kind);
    return {
      ...edge,
      ...geometry,
      ...(record ? { recordId: String(record.id) } : {}),
      depth: layoutDepth({ correction: geometry.correction, levels: geometry.levels, domain: edge.domain, mainDomain, direction }),
    };
  };

  // ---- a bill of materials: one edge from each item to each of its components ----
  if (nodes.some((node) => node.bom)) {
    return nodes.flatMap((node) => (node.bom?.parent ? [{
      ...finish({
        id: `edge:${node.id}`, kind: "boundary", source: node.bom.parent, target: node.id, domain: "", label: "", bidirectional: false,
        lineStyle: node.bom.elsewhere ? "dashed" : "solid", noArrow: true,
      }),
      routing: "taxi" as const, taxiDirection: "vertical" as const,
    }] : []));
  }

  // ---- flows, resolved to the nodes they are drawn between ----
  const actorNodes = new Map(nodes.flatMap((n) => (n.kind === "actor" && n.actorId ? [[n.actorId, n] as const] : [])));
  /** The node of an actor. An end that reaches no node is not drawn. */
  const actorNode = (actorId: string | undefined): GraphNodeView | undefined => actorNodes.get(actorId ?? "");
  /** The boxes of a held item: it may be drawn several times. */
  const heldBoxes = (heldId: string | undefined) => nodes.filter((n) => n.kind === "held_item" && !!heldId && n.heldItemId === heldId);
  /** The actor at an end of an edge. */
  const entityOfNode = (node: GraphNodeView) => (node.kind === "actor" ? node.actorId! : node.ownerActorId!);
  const typeOfFlow = (flow: Row) => flowTypeById.get(refId(flow.type) ?? "");
  /** The flows shown on items: an end they have at an actor falls on a held item node. */
  const onItems = new Set<string>();
  /** A flow one end of which is held by its route. */
  const atRouteEnd = (flow: Row) => {
    const route = refId(flow.route);
    return !!route && (refId(flow.source) === route || refId(flow.destination) === route);
  };
  const drawn = flows.flatMap((flow): DrawnFlow[] => {
    const from = refId(flow.source) ?? "", to = refId(flow.destination) ?? "";
    const itemId = refId(flow.item);
    // A flow is drawn on the box of its item at either end, else on the node the actor falls back to.
    const sourceBox = closest(heldBoxes(refId(flow.from_held_item)), actorNode(to) ?? heldBoxes(refId(flow.to_held_item))[0]);
    const targetBox = closest(heldBoxes(refId(flow.to_held_item)), actorNode(from) ?? heldBoxes(refId(flow.from_held_item))[0]);
    const source = sourceBox ?? actorNode(from), target = targetBox ?? actorNode(to);
    // A route-end flow has one end at an actor; a transported one is a line only with both ends drawn.
    if ((sourceBox || targetBox) && (atRouteEnd(flow) || (source && target && source.id !== target.id))) onItems.add(String(flow.id));
    // The two ends on one node: the flow is internal to it and is not drawn.
    if (!source || !target || source.id === target.id) return [];
    const type = typeOfFlow(flow);
    const routeId = refId(flow.route);
    return [{
      flowId: String(flow.id),
      source: source.id,
      target: target.id,
      sourceActor: entityOfNode(source),
      targetActor: entityOfNode(target),
      onItem: !!(sourceBox || targetBox),
      routeId: routeId && routeById.has(routeId) ? routeId : undefined,
      missingRoute: !routeId && from !== to,
      flowTypeId: type ? String(type.id) : undefined,
      domain: String(type?.domain ?? itemTypeById.get(refId(itemById.get(itemId ?? "")?.type) ?? "")?.domain ?? ""),
      bidirectional: flow.bidirectional === true,
    }];
  });
  const routeFacts: RouteFacts[] = routes.map((route) => {
    const own = flows.filter((flow) => refId(flow.route) === String(route.id));
    return {
      id: String(route.id),
      bidirectional: route.bidirectional === true,
      hidden: own.length > 0 && own.every((flow) => onItems.has(String(flow.id))),
      behind: own.filter(atRouteEnd).map((flow) => String(flow.id)),
      stops: routeStops.filter((s) => refId(s.route) === String(route.id))
        .sort((a, b) => Number(a.sequence ?? 0) - Number(b.sequence ?? 0))
        .map((s) => ({ id: String(s.id), actorId: refId(s.actor) ?? "" })),
    };
  });
  const grouped = groupFlows(drawn, routeFacts, (actorId) => actorNode(actorId)?.id);

  const itemName = (flowId: string) => pick(itemById.get(refId(flowById.get(flowId)?.item) ?? "")?.name, language);
  const directionOf = (typeId: string | undefined) => flowTypeById.get(typeId ?? "")?.direction as FlowTypeDirection | undefined;
  /** What the label of a flow edge shows; an untyped group names its items, so it stays readable. */
  const flowLabel = (typeId: string | undefined, flowIds: string[], untypedItems: boolean, view: Parameters<typeof recordOfView>[1]) => {
    const content = flowContent(recordOfView(records, view)?.label_content, typeChoice(flowTypeById.get(typeId ?? ""), "label_content"), flowLabels);
    if (content === "none") return "";
    if (content === "description") return descriptionLabel(flowIds.map((id) => flowById.get(id) ?? {}), language);
    if (content === "type") {
      if (typeId) return pick(flowTypeById.get(typeId)?.name, language);
      if (!untypedItems) return "";
    }
    return namesLabel(flowIds.map(itemName));
  };

  /** The domains of the flows a route transports, from one actor to another. */
  const domainsOfRoute = (route: Row, type: Row | undefined) => routeDomains(
    allFlows.filter((flow) => refId(flow.route) === String(route.id) && !atRouteEnd(flow))
      .map((flow) => String(flowTypeById.get(refId(flow.type) ?? "")?.domain ?? itemTypeById.get(refId(itemById.get(refId(flow.item) ?? "")?.type) ?? "")?.domain ?? "")),
    domainsOf(type),
  );

  const out: GraphEdgeView[] = [];
  for (const line of grouped.lines) {
    const flow = flowById.get(line.flowId)!;
    out.push(finish({
      id: flowViewId(line.flowId), kind: "flow", source: line.source, target: line.target,
      flowId: line.flowId, itemId: refId(flow.item), flowTypeId: line.flowTypeId, domain: line.domain,
      label: withMissingRoute(flowLabel(line.flowTypeId, [line.flowId], false, { kind: "flow", flowId: line.flowId }), line.missingRoute === true), bidirectional: line.bidirectional,
      ...(line.missingRoute ? { missingRoute: true } : {}),
      ...(refId(flowById.get(line.flowId)?.route) ? { routed: true } : {}),
      ...withTags(typeLook(typeOfFlow(flow)), flow.tags, tagStyles),
    }, directionOf(line.flowTypeId)));
  }
  for (const group of grouped.groups) {
    const typeId = group.key.flowTypeId;
    const type = flowTypeById.get(typeId ?? "");
    out.push(finish({
      id: group.id, kind: "flow_group", source: group.source, target: group.target, groupKey: group.key,
      flowTypeId: typeId, domain: type ? String(type.domain ?? "") : group.key.domain,
      flowIds: group.flowIds, memberIds: group.flowIds.map(flowViewId), memberFlowIds: group.flowIds,
      label: withMissingRoute(withFlowCount(flowLabel(typeId, group.flowIds, true, { kind: "flow_group", groupKey: group.key }), group.flowIds.length), group.missingRoute), bidirectional: group.bidirectional,
      ...(group.missingRoute ? { missingRoute: true } : {}),
      ...(group.flowIds.every((id) => refId(flowById.get(id)?.route)) ? { routed: true } : {}),
      ...withTags(typeLook(type), sharedTags(group.flowIds.map((id) => flowById.get(id)!)), tagStyles),
    }, directionOf(typeId)));
  }
  for (const leg of grouped.legs) {
    const route = routeById.get(leg.routeId)!;
    const type = routeTypeById.get(refId(route.route_type) ?? "");
    const record = recordOfView(records, { kind: "route_leg", routeId: leg.routeId, routeStopId: leg.routeStopId });
    const content = routeContent(record?.label_content, typeChoice(type, "label_content"), routeLabels);
    const label = content === "type" ? pick(type?.name, language)
      : content === "route" ? pick(route.name, language)
      : content === "schedule" ? pick(route.schedule, language)
      : content === "description" ? descriptionLabel([route], language) : "";
    out.push(finish({
      id: leg.id, kind: "route_leg", source: leg.source, target: leg.target,
      routeId: leg.routeId, routeTypeId: type ? String(type.id) : undefined, routeStopId: leg.routeStopId, stopActors: leg.stopActors,
      domains: domainsOfRoute(route, type), domain: levelDomain(domainsOfRoute(route, type), mainDomain),
      flowIds: flows.filter((f) => refId(f.route) === leg.routeId).map((f) => String(f.id)),
      memberIds: leg.flowIds.map(flowViewId), memberFlowIds: leg.flowIds,
      label, bidirectional: leg.bidirectional,
      ...legIcon(type, record?.route_icon, routeIcons),
      ...withTags(typeLook(type), route.tags, tagStyles),
    }));
  }

  // ---- transformation lines, between boxes and the transformation node or junction ----
  const domainOfItem = (itemId: string | undefined) => String(itemTypeById.get(refId(itemById.get(itemId ?? "")?.type) ?? "")?.domain ?? "");
  const heldById = byId(held);
  const tagsOf = (row: Row) => (Array.isArray(row.tags) ? (row.tags as unknown[]) : []);
  const lineEdge = (line: Row, source: string, target: string, more: Partial<GraphEdgeView> = {}, tags: unknown = line.tags) => out.push(finish({
    id: lineViewId(String(line.id)), kind: "transformation_line", source, target,
    transformationLineId: String(line.id), transformationLineIds: [String(line.id)], transformationId: refId(line.transformation),
    domain: domainOfItem(refId(heldById.get(refId(line.held_item) ?? "")?.item)), label: "", bidirectional: false,
    ...withTags({ lineStyle: "solid" }, tags, tagStyles), ...more,
  }));
  /** The box of the held item of a line closest to `near`. */
  const boxOfLine = (line: Row, near: GraphNodeView | undefined) => closest(heldBoxes(refId(line.held_item)), near);
  const junctions = new Map(nodes.flatMap((n) => (n.kind === "junction" ? [[n.junctionOf!, n] as const] : [])));
  for (const line of lines) {
    const transformationId = refId(line.transformation) ?? "";
    const junction = junctions.get(transformationId);
    const transformation = junction ?? nodes.find((n) => n.kind === "transformation" && n.transformationId === transformationId);
    if (!transformation) continue;
    const box = boxOfLine(line, transformation);
    if (!box) continue;
    const produced = line.role === "produced";
    if (junction?.junctionEdge) {
      // One input and one output: one edge, standing for both lines, keyed by the consumed one.
      if (produced) continue;
      const output = lines.find((other) => other.role === "produced" && refId(other.transformation) === transformationId);
      const target = output && boxOfLine(output, junction);
      if (!output || !target || target.id === box.id) continue;
      lineEdge(line, box.id, target.id, {
        transformationLineIds: [String(line.id), String(output.id)], chainId: `transformation:${transformationId}`,
        domain: domainOfItem(refId(heldById.get(refId(output.held_item) ?? "")?.item)),
      }, [...tagsOf(line), ...tagsOf(output)]);
      continue;
    }
    const [source, target] = produced ? [transformation, box] : [box, transformation];
    lineEdge(line, source.id, target.id, { chainId: `transformation:${transformationId}`, ...(junction && !produced ? { noArrow: true } : {}) });
  }

  for (const node of nodes) {
    if (node.kind !== "boundary" || !node.boundaryOf) continue;
    const [source, target] = node.direction === "in" ? [node.id, node.boundaryOf] : [node.boundaryOf, node.id];
    out.push(finish({ id: `edge:${node.id}`, kind: "boundary", source, target, domain: "", label: "", bidirectional: false, lineStyle: "dashed", color: node.style.color }));
  }

  // ---- routing of the edges no user has shaped, or left automatic, from the positions (routing.ts) ----
  const lanes = (await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }))
    .map((lane) => ({ x: Number(lane.x ?? 0), y: Number(lane.y ?? 0), width: Number(lane.width ?? 0), height: Number(lane.height ?? 0) }));
  const defaults = defaultRoutings(out, nodes.filter((n) => n.kind !== "junction"), graph?.orientation === "right-to-left" ? "right-to-left" : "left-to-right", lanes);
  return out.map((edge) => {
    const routing = edge.recordId && !edge.autoRouting ? undefined : defaults.get(edge.id);
    // The turn direction an automatic record still holds does not apply to the computed shape.
    if (edge.autoRouting) delete edge.taxiDirection;
    const reconnect = reconnectTargets(edge, nodes, flowById, heldById, routeStops);
    return { ...edge, ...routing, ...(reconnect ? { reconnect } : {}) };
  });
}
