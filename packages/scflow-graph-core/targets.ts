/**
 * How a graph action names what it acts on: by the business entity a node or an
 * edge draws, never by a record of the graph.
 */
import type { MclAccess } from "@scfloworg/core";
import type { ContentEntities } from "./content";
import type { GraphEdgeView } from "./edges";
import { refId, type GraphNodeView } from "./index";
import { runRecords as run } from "./modelActions";

type Row = Record<string, unknown>;

/** The parameters of an action that name one node. */
export interface NodeTarget {
  actor?: string;
  /** With `actor`: the item held there. */
  item?: string;
  /** With `item`: which of the nodes of the held item, from 1, in the order they were added. */
  occurrence?: number;
  transformation?: string;
  /** A scope node: the closed scope it draws. */
  scope?: string;
}

/** The parameters of an action that name one edge. */
export interface EdgeTarget {
  flow?: string;
  actor?: string;
  other_actor?: string;
  flow_type?: string;
  domain?: string;
  route?: string;
  stop?: string;
  stop_actor?: string;
  conversion?: string;
  transformation_line?: string;
}

/** The target of a node of a graph, or undefined when its record names nothing. */
export function nodeTargetOf(view: GraphNodeView, nodes: readonly GraphNodeView[]): NodeTarget | undefined {
  if (view.kind === "actor") return view.actorId ? { actor: view.actorId } : undefined;
  if (view.kind === "scope") return view.scopeId ? { scope: view.scopeId } : undefined;
  if (view.kind === "transformation") return view.transformationId ? { transformation: view.transformationId } : undefined;
  if (!view.ownerActorId || !view.itemId) return undefined;
  const same = nodes.filter((node) => node.itemAtActorId === view.itemAtActorId);
  const occurrence = same.findIndex((node) => node.id === view.id) + 1;
  return { actor: view.ownerActorId, item: view.itemId, ...(occurrence > 1 ? { occurrence } : {}) };
}

/** The entities `graph/hide` takes to remove these nodes, and no other, from a graph. */
export function contentOfNodes(nodes: readonly GraphNodeView[], ids: readonly string[]): ContentEntities {
  const wanted = new Set(ids);
  const targets = nodes.filter((node) => wanted.has(node.id)).flatMap((node) => nodeTargetOf(node, nodes) ?? []);
  const actors = targets.flatMap((target) => (target.actor && !target.item ? [target.actor] : []));
  const items = targets.flatMap((target) => (target.actor && target.item ? [{ actor: target.actor, item: target.item, occurrence: target.occurrence ?? 1 }] : []));
  const transformations = targets.flatMap((target) => target.transformation ?? []);
  const scopes = targets.flatMap((target) => target.scope ?? []);
  return { ...(scopes.length ? { scopes } : {}), ...(actors.length ? { actors } : {}), ...(items.length ? { items } : {}), ...(transformations.length ? { transformations } : {}) };
}

/** The target of an edge of a graph. */
export function edgeTargetOf(view: GraphEdgeView): EdgeTarget {
  if (view.kind === "route_leg") return { route: view.routeId, stop: view.routeStopId };
  if (view.kind === "flow") return { flow: view.flowId };
  if (view.kind === "conversion") return { conversion: view.conversionId };
  if (view.kind === "transformation_line") return { transformation_line: view.transformationLineId };
  const key = view.groupKey!;
  return { actor: key.actor, other_actor: key.otherActor, ...(key.flowTypeId ? { flow_type: key.flowTypeId } : { domain: key.domain || "none" }) };
}

const TARGET_FORMS = "name the edge by one of: flow; actor and other_actor (with flow_type, or domain for flows without a type); route and stop or stop_actor; conversion; transformation_line";

/**
 * The edges of `views` a target names. A flow names the edge that draws it,
 * which may stand for other flows too; a route and an actor may end several legs.
 */
export async function edgesOfTarget(mcl: MclAccess, locator: string, views: readonly GraphEdgeView[], target: EdgeTarget): Promise<GraphEdgeView[]> {
  const forms = [target.flow, target.actor ?? target.other_actor, target.route, target.conversion, target.transformation_line].filter((value) => value !== undefined);
  if (forms.length !== 1) throw new Error(TARGET_FORMS);
  let found: GraphEdgeView[];
  if (target.flow) {
    found = views.filter((edge) => edge.flowId === target.flow || edge.memberFlowIds?.includes(target.flow!));
  } else if (target.route) {
    if (!target.stop && !target.stop_actor) throw new Error(TARGET_FORMS);
    let stops: Set<string>;
    if (target.stop) stops = new Set([target.stop]);
    else {
      const rows = await run(mcl, locator, { kind: "query", schema: "scflow.route_stop" });
      stops = new Set(rows.filter((row: Row) => refId(row.route) === target.route && refId(row.actor) === target.stop_actor).map((row) => String(row.id)));
    }
    found = views.filter((edge) => edge.kind === "route_leg" && edge.routeId === target.route && stops.has(edge.routeStopId ?? ""));
  } else if (target.conversion) {
    found = views.filter((edge) => edge.conversionId === target.conversion);
  } else if (target.transformation_line) {
    found = views.filter((edge) => edge.transformationLineId === target.transformation_line);
  } else {
    if (!target.actor || !target.other_actor) throw new Error(TARGET_FORMS);
    const ends = [target.actor, target.other_actor].sort();
    found = views.filter((edge) => edge.kind === "flow_group" && edge.groupKey!.actor === ends[0] && edge.groupKey!.otherActor === ends[1]
      && (target.flow_type === undefined || edge.groupKey!.flowTypeId === target.flow_type)
      && (target.domain === undefined || (!edge.groupKey!.flowTypeId && (edge.groupKey!.domain || "none") === target.domain)));
    if (found.length > 1) throw new Error("several edges link these two actors: give the flow_type, or the domain of the flows without a type");
  }
  if (!found.length) throw new Error("this graph draws no such edge");
  return found;
}
