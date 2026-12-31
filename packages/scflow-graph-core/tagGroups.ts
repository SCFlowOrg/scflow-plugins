/**
 * Grouping by tag. The tags of `flow_graph.group_tags` group, in the order they were marked: the nodes of one scope (or
 * of one actor) that carry one are drawn in a box, and an edge every member of a box has is drawn once, to the box.
 * Boxes and merged edges are computed from the drawing and never stored.
 */
import type { MclAccess } from "@scfloworg/core";
import { descriptionLabel, flowContent, routeContent, typeChoice } from "./edgeLabels";
import { layoutDepth, type FlowTypeDirection } from "./depth";
import { namesLabel, withFlowCount, withMissingRoute } from "./edgeGroups";
import { geometryOf, sharedTags, typeLook, withTags, type GeometryInput, type GraphEdgeKind, type GraphEdgeView } from "./edges";
import { optionalGraphRows, pick, refId, tagStyleMap, type GraphNodeView } from "./index";
import { runRecords as run } from "./modelActions";
import { NODE_SIZE } from "./placement";
import { productItemsOf } from "./productGraph";
import { flowsOfEdge } from "./reconnect";
import { defaultRoutings } from "./routing";

type Row = Record<string, unknown>;

/** A box of the nodes of one scope or actor that carry one grouping tag. */
export interface TagBox {
  id: string;
  tag: string;
  memberIds: string[];
  /** The actor node the box is in; none for a box of actors. */
  parentId?: string;
  laneId?: string;
  /** Color of the style of the tag, when it has one. */
  color?: string;
  /** Around its members, centre and size. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GroupedDrawing {
  boxes: TagBox[];
  /** The box of each grouped node. */
  boxOf: Map<string, string>;
  /** The edges of the drawing, those every member of a box has merged into one. */
  edges: GraphEdgeView[];
}

export const tagBoxId = (container: string, tag: string) => `tagbox~${container}~${tag}`;

const tagsOf = (row: Row | undefined): string[] => (Array.isArray(row?.tags) ? (row.tags as unknown[]).map(String) : []);

/** The grouping tags of a graph, in the order they were marked. */
export async function groupTagsOf(mcl: MclAccess, locator: string, graphId: string): Promise<string[]> {
  const graph = (await optionalGraphRows(mcl, locator, "graph.flow_graph")).find((row) => row.id === graphId);
  return Array.isArray(graph?.group_tags) ? (graph.group_tags as unknown[]).map(String) : [];
}

/** The first grouping tag of each actor that has one, which placement keeps side by side. */
export async function actorGroups(mcl: MclAccess, locator: string, graphId: string): Promise<Map<string, string>> {
  const groupTags = await groupTagsOf(mcl, locator, graphId);
  if (!groupTags.length) return new Map();
  const actors = await run(mcl, locator, { kind: "query", schema: "scflow.actor" });
  return new Map(actors.flatMap((actor) => {
    const own = tagsOf(actor);
    const tag = groupTags.find((candidate) => own.includes(candidate));
    return tag === undefined ? [] : [[String(actor.id), tag] as const];
  }));
}

/** A list with the members of each group brought next to the first of them; the order is otherwise kept. */
export function gather<T>(list: readonly T[], groupOf: (entry: T) => string | undefined): T[] {
  const first = new Map<string, number>();
  const rank = list.map((entry, index) => {
    const group = groupOf(entry);
    if (group === undefined) return index;
    if (!first.has(group)) first.set(group, index);
    return first.get(group)!;
  });
  return list.map((entry, index) => ({ entry, index })).sort((a, b) => rank[a.index]! - rank[b.index]! || a.index - b.index).map(({ entry }) => entry);
}

/** The boxes of a drawing: at least two nodes of one scope or actor whose first grouping tag is the same. */
export function tagBoxes(nodes: readonly GraphNodeView[], groupTags: readonly string[], nodeTags: (node: GraphNodeView) => readonly string[]): TagBox[] {
  const found = new Map<string, { tag: string; members: GraphNodeView[] }>();
  for (const node of nodes) {
    if (node.kind !== "actor" && node.kind !== "held_item" && node.kind !== "transformation") continue;
    const own = new Set(nodeTags(node));
    const tag = groupTags.find((candidate) => own.has(candidate));
    if (tag === undefined) continue;
    const id = tagBoxId(node.kind === "actor" ? `lane:${node.laneId ?? ""}` : `actor:${node.parentId ?? ""}`, tag);
    const entry = found.get(id) ?? { tag, members: [] };
    entry.members.push(node);
    found.set(id, entry);
  }
  return [...found].flatMap(([id, { tag, members }]) => {
    if (members.length < 2) return [];
    const half = (node: GraphNodeView) => ({ x: (node.width ?? NODE_SIZE.width) / 2, y: (node.height ?? NODE_SIZE.height) / 2 });
    const left = Math.min(...members.map((node) => node.x - half(node).x)), right = Math.max(...members.map((node) => node.x + half(node).x));
    const top = Math.min(...members.map((node) => node.y - half(node).y)), bottom = Math.max(...members.map((node) => node.y + half(node).y));
    const { parentId, laneId } = members[0]!;
    return [{
      id, tag, memberIds: members.map((node) => node.id), ...(parentId ? { parentId } : {}), ...(laneId ? { laneId } : {}),
      x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top,
    }];
  });
}

/** An edge, and the edges of the drawing it stands for. */
export interface Bundle {
  source: string;
  target: string;
  parts: GraphEdgeView[];
}

/**
 * The edges of a drawing with those all members of a box have to or from one end drawn once. `same` says which edges may
 * be drawn as one (never of two kinds, types or directions). An edge that ends inside a member, such as on an item of an
 * open actor, is an edge of that member.
 *
 * Boxes are done from the deepest. At each depth the far end of a link is gathered first (one member linked to every
 * member of a box gets one edge to it), then the near end, which gives one edge between two boxes linked in full.
 */
export function mergeEdges(
  edges: readonly GraphEdgeView[],
  boxes: readonly TagBox[],
  parentOf: ReadonlyMap<string, string>,
  same: (edge: GraphEdgeView) => string | undefined,
): Bundle[] {
  let bundles: Bundle[] = edges.map((edge) => ({ source: edge.source, target: edge.target, parts: [edge] }));
  const chain = (id: string) => {
    const out = [id];
    for (let next = parentOf.get(id); next !== undefined && !out.includes(next); next = parentOf.get(next)) out.push(next);
    return out;
  };
  const depth = (box: TagBox) => chain(box.id).length;
  const lift = (box: TagBox, end: "source" | "target") => {
    const members = new Set(box.memberIds);
    const memberOf = (id: string) => chain(id).find((step) => members.has(step));
    const inside = (id: string) => chain(id).includes(box.id);
    const found = new Map<string, { other: string; members: Set<string>; bundles: Array<{ bundle: Bundle; turned: boolean }> }>();
    for (const bundle of bundles) {
      const first = bundle.parts[0]!;
      const key = same(first);
      if (key === undefined) continue;
      // A link both ways has no near end: the one in the box is taken.
      const turned = first.bidirectional && !memberOf(bundle[end]);
      const near = turned ? (end === "source" ? "target" : "source") : end;
      const far = near === "source" ? "target" : "source";
      const member = memberOf(bundle[near]);
      if (!member || inside(bundle[far]) || chain(box.id).includes(bundle[far])) continue;
      const id = JSON.stringify([key, bundle[far]]);
      const entry = found.get(id) ?? { other: bundle[far], members: new Set<string>(), bundles: [] };
      entry.members.add(member);
      entry.bundles.push({ bundle, turned });
      found.set(id, entry);
    }
    for (const { other, members: linked, bundles: own } of found.values()) {
      if (linked.size < members.size) continue;
      const gone = new Set(own.map((entry) => entry.bundle));
      bundles = [
        ...bundles.filter((bundle) => !gone.has(bundle)),
        { source: end === "source" ? box.id : other, target: end === "source" ? other : box.id, parts: own.flatMap((entry) => entry.bundle.parts) },
      ];
    }
  };
  for (const level of [...new Set(boxes.map(depth))].sort((a, b) => b - a)) {
    const here = boxes.filter((box) => depth(box) === level);
    for (const box of here) lift(box, "target");
    for (const box of here) lift(box, "source");
  }
  return bundles;
}

/** The fields that make the path of an edge. */
const SHAPE = ["routing", "taxiTurn", "taxiDirection", "curveDistance"] as const;
const OTHER_GEOMETRY = ["parallelIndex", "gap", "labelPlacement", "fontSize", "labelContent", "routeIcon", "correction", "levels"] as const;

/** The geometry a merged edge is drawn with: what all its edges have in common, their path only when each was shaped. */
function sharedGeometry(parts: readonly GraphEdgeView[], kind: GraphEdgeKind) {
  const first = parts[0]!;
  const alike = (key: (typeof SHAPE | typeof OTHER_GEOMETRY)[number]) => parts.every((part) => part[key] === first[key]);
  const shaped = parts.every((part) => part.recordId && !part.autoRouting) && SHAPE.every(alike);
  const kept = [...(shaped ? SHAPE : []), ...OTHER_GEOMETRY].filter((key) => alike(key) && first[key] !== undefined);
  return { ...geometryOf(undefined, kind), ...Object.fromEntries(kept.map((key) => [key, first[key]])), ...(shaped ? { shaped } : {}) };
}

/**
 * What to write, edge by edge, for a change of the geometry of a drawn edge. A merged edge writes on every edge it stands
 * for: a change of path with the whole path the merged edge is drawn with, so that they stay alike; another field alone,
 * an edge with no record staying automatic.
 */
export function geometryWrites(view: GraphEdgeView, input: GeometryInput): Array<{ edge: GraphEdgeView; input: GeometryInput }> {
  if (!view.parts) return [{ edge: view, input }];
  const path = ["routing", "taxi_turn", "taxi_direction", "curve_distance"].some((key) => key in input) && input.routing !== "auto";
  const drawn = { routing: view.routing, taxi_turn: view.taxiTurn, curve_distance: view.curveDistance, taxi_direction: view.taxiDirection ?? "auto" };
  return view.parts.map((edge) => ({ edge, input: { ...(path ? drawn : edge.recordId ? {} : { routing: "auto" }), ...input } }));
}

/**
 * The boxes of a drawing and its edges merged on them. The graph of a product and the graph of a route compute or place
 * their own nodes: they group nothing.
 */
export async function groupByTags(
  mcl: MclAccess,
  locator: string,
  graphId: string,
  drawing: { nodes: readonly GraphNodeView[]; edges: readonly GraphEdgeView[] },
  language: string,
): Promise<GroupedDrawing> {
  const none: GroupedDrawing = { boxes: [], boxOf: new Map(), edges: [...drawing.edges] };
  const groupTags = await groupTagsOf(mcl, locator, graphId);
  if (!groupTags.length) return none;
  const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
  if (refId(graph?.route) || (await productItemsOf(mcl, locator, graphId)).length) return none;
  const query = (schema: string) => run(mcl, locator, { kind: "query", schema: `scflow.${schema}` });
  const [actors, held, items, transformations, flows, flowTypes, routes, routeTypes, lines, edgeStyleRows, nodeStyleRows, lanes] = await Promise.all([
    query("actor"), query("held_item"), query("item"), query("transformation"), query("flow"), query("flow_type"),
    query("route"), query("route_type"), query("transformation_line"),
    optionalGraphRows(mcl, locator, "graph.tag_edge_style"),
    optionalGraphRows(mcl, locator, "graph.tag_node_style"),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
  ]);
  const byId = (rows: readonly Row[]) => new Map(rows.map((row) => [String(row.id), row]));
  const actorById = byId(actors), heldById = byId(held), itemById = byId(items), transformationById = byId(transformations);
  const flowById = byId(flows), flowTypeById = byId(flowTypes), routeById = byId(routes), routeTypeById = byId(routeTypes), lineById = byId(lines);
  const nodeStyles = tagStyleMap(nodeStyleRows), edgeStyles = tagStyleMap(edgeStyleRows);

  const nodeTags = (node: GraphNodeView): string[] => {
    if (node.kind === "actor") return tagsOf(actorById.get(node.actorId ?? ""));
    if (node.kind === "transformation") return tagsOf(transformationById.get(node.transformationId ?? ""));
    // A held item is grouped by its own tags and by those of its item.
    const row = heldById.get(node.heldItemId ?? "");
    return [...tagsOf(row), ...tagsOf(itemById.get(refId(row?.item) ?? ""))];
  };
  const boxes = tagBoxes(drawing.nodes, groupTags, nodeTags).map((box) => {
    const color = nodeStyles.get(box.tag)?.color;
    return typeof color === "string" && color ? { ...box, color } : box;
  });
  if (!boxes.length) return none;
  const boxOf = new Map(boxes.flatMap((box) => box.memberIds.map((id) => [id, box.id] as const)));
  const parentOf = new Map([
    ...drawing.nodes.flatMap((node) => (node.parentId ? [[node.id, node.parentId] as const] : [])),
    ...boxOf,
    ...boxes.flatMap((box) => (box.parentId ? [[box.id, box.parentId] as const] : [])),
  ]);

  const flowsOf = (edge: GraphEdgeView) => (edge.kind === "route_leg" ? edge.flowIds ?? [] : flowsOfEdge(edge));
  const routeTypesOfFlows = (ids: string[]) => [...new Set(ids.map((id) => refId(routeById.get(refId(flowById.get(id)?.route) ?? "")?.route_type) ?? ""))].sort();
  const same = (edge: GraphEdgeView): string | undefined => {
    // The dashed link of a mark belongs to its one held item.
    if (edge.kind === "boundary") return undefined;
    if (edge.kind === "transformation_line") return JSON.stringify(["line", edge.transformationId, !!edge.noArrow]);
    if (edge.kind === "route_leg") return JSON.stringify(["leg", edge.routeTypeId ?? "", edge.domain, edge.bidirectional]);
    return JSON.stringify(["flows", edge.flowTypeId ?? "", edge.domain, routeTypesOfFlows(flowsOf(edge)), !!edge.missingRoute, edge.bidirectional]);
  };

  const mainDomain = String(graph?.main_domain ?? "");
  const flowLabels = String(graph?.flow_labels ?? "type");
  const routeLabels = String(graph?.route_labels ?? "type");
  const unique = (values: Array<string | undefined>) => [...new Set(values.filter((value): value is string => !!value))];

  /** One edge for several: what they share. It has no record of its own: its geometry is that of the edges it stands for. */
  const merged = ({ source, target, parts }: Bundle): GraphEdgeView => {
    const first = parts[0]!;
    const kind = first.kind === "flow" ? "flow_group" : first.kind;
    const flowIds = unique(parts.flatMap(flowsOf));
    const routeIds = unique(parts.flatMap((part) => part.routeIds ?? [part.routeId]));
    const lineIds = unique(parts.flatMap((part) => part.transformationLineIds ?? [part.transformationLineId]));
    const type = flowTypeById.get(first.flowTypeId ?? "");
    const shared = sharedGeometry(parts, kind);
    const chosen = (shared as { labelContent?: string }).labelContent;
    let look, label = "";
    if (kind === "route_leg") {
      const routeType = routeTypeById.get(first.routeTypeId ?? "");
      const own = routeIds.map((id) => routeById.get(id) ?? {});
      look = withTags(typeLook(routeType), sharedTags(own), edgeStyles);
      const content = routeContent(chosen, typeChoice(routeType, "label_content"), routeLabels);
      label = content === "type" ? pick(routeType?.name, language)
        : content === "route" ? namesLabel(own.map((route) => pick(route.name, language)))
        : content === "schedule" ? namesLabel(own.map((route) => pick(route.schedule, language)))
        : content === "description" ? descriptionLabel(own, language) : "";
    } else if (kind === "transformation_line") {
      look = withTags({ lineStyle: "solid" }, sharedTags(lineIds.map((id) => lineById.get(id) ?? {})), edgeStyles);
    } else {
      look = withTags(typeLook(type), sharedTags(flowIds.map((id) => flowById.get(id) ?? {})), edgeStyles);
      const names = () => namesLabel(flowIds.map((id) => pick(itemById.get(refId(flowById.get(id)?.item) ?? "")?.name, language)));
      const content = flowContent(chosen, typeChoice(type, "label_content"), flowLabels);
      const text = content === "none" ? "" : content === "description" ? descriptionLabel(flowIds.map((id) => flowById.get(id) ?? {}), language)
        : content === "type" && first.flowTypeId ? pick(type?.name, language) : names();
      label = withMissingRoute(withFlowCount(text, flowIds.length), first.missingRoute === true);
    }
    const memberFlowIds = unique(parts.flatMap((part) => part.memberFlowIds ?? (part.flowId ? [part.flowId] : [])));
    // An icon is drawn when every leg shows the same one.
    const icon = parts.every((part) => part.icon === first.icon && part.iconVariant === first.iconVariant) ? first.icon : undefined;
    return {
      ...look,
      ...shared,
      ...(icon ? { icon, ...(first.iconVariant ? { iconVariant: first.iconVariant } : {}) } : {}),
      parts,
      id: `merged~${source}~${target}~${same(first)}`,
      kind, source, target, merged: true, label, domain: first.domain, bidirectional: first.bidirectional,
      depth: layoutDepth({ domain: first.domain, mainDomain, direction: type?.direction as FlowTypeDirection | undefined }),
      ...(first.noArrow ? { noArrow: true } : {}),
      ...(first.missingRoute ? { missingRoute: true } : {}),
      ...(kind === "flow_group" ? { flowIds, memberIds: memberFlowIds.map((id) => `flow~${id}`), memberFlowIds, ...(first.flowTypeId ? { flowTypeId: first.flowTypeId } : {}) } : {}),
      ...(kind === "route_leg" ? { flowIds, routeId: routeIds[0], routeIds, routeTypeId: first.routeTypeId, domains: unique(parts.flatMap((part) => part.domains ?? [])) } : {}),
      ...(kind === "transformation_line" ? { transformationId: first.transformationId, transformationLineId: lineIds[0], transformationLineIds: lineIds, chainId: first.chainId } : {}),
    };
  };
  const edges = mergeEdges(drawing.edges, boxes, parentOf, same).map((bundle) => (bundle.parts.length > 1 ? merged(bundle) : bundle.parts[0]!));

  // The merged edges take their default routing from the boxes, as any edge from its nodes.
  const routingNodes = [
    ...drawing.nodes.filter((node) => node.kind !== "junction"),
    ...boxes.map((box) => ({ id: box.id, x: box.x, y: box.y, width: box.width, height: box.height, ...(box.parentId ? { parentId: box.parentId } : {}) })),
  ];
  const laneBoxes = lanes.map((lane) => ({ x: Number(lane.x ?? 0), y: Number(lane.y ?? 0), width: Number(lane.width ?? 0), height: Number(lane.height ?? 0) }));
  const defaults = defaultRoutings(edges, routingNodes, graph?.orientation === "right-to-left" ? "right-to-left" : "left-to-right", laneBoxes);
  return { boxes, boxOf, edges: edges.map((edge) => (edge.merged && !edge.shaped ? { ...edge, ...defaults.get(edge.id) } : edge)) };
}
