/**
 * What the flows of a graph view are drawn as: a pure projection over flows
 * already resolved to visible nodes. Nothing here reads or writes MCL.
 *
 * - A route that is not hidden becomes one `route_leg` per pair of consecutive
 *   stops whose actors are visible; its flows that are not on items are then
 *   behind its legs. A route is hidden when it has flows and all are on items.
 * - A flow drawn on an item box, at either end, is a line of its own.
 * - Every other flow joins a `flow_group`: the flows of one flow type between
 *   two visible actors, in either direction, or of one domain when they have no
 *   type. One flow is a group of one.
 *
 * The view id of an edge comes from the business entity it draws, so it does
 * not change when the edge gets a record.
 */

/** A flow resolved to the nodes it would be drawn between. */
export interface DrawnFlow {
  flowId: string;
  source: string;
  target: string;
  /** The actors at the two ends. */
  sourceActor: string;
  targetActor: string;
  /** An end is the box of the carried item. */
  onItem: boolean;
  routeId?: string;
  flowTypeId?: string;
  /** A flow between two different actors with no route. */
  missingRoute?: boolean;
  /** Domain of the flow type, else of the carried item, `""` when unknown. */
  domain: string;
  bidirectional: boolean;
}

export interface RouteFacts {
  id: string;
  bidirectional: boolean;
  /** Stops in sequence order. */
  stops: Array<{ id: string; actorId: string }>;
  /** All its flows are shown on items: it has no leg. */
  hidden?: boolean;
  /** Its flows that are never a line: the route-end ones. */
  behind?: string[];
}

export interface GroupKey {
  /** The two actors, in the order of their ids. */
  actor: string;
  otherActor: string;
  flowTypeId?: string;
  /** Domain of untyped flows, `""` when they carry no item either. */
  domain: string;
}

export interface FlowGroup {
  id: string;
  key: GroupKey;
  /** Ends in the main direction of the flows. */
  source: string;
  target: string;
  bidirectional: boolean;
  flowIds: string[];
  /** Its flows are missing their route. */
  missingRoute: boolean;
}

export interface RouteLeg {
  id: string;
  routeId: string;
  /** The stop that ends the leg. */
  routeStopId: string;
  /** Actors of the two stops of the leg, in the order of the stops. */
  stopActors: [string, string];
  source: string;
  target: string;
  bidirectional: boolean;
  /** The flows of the route, hidden behind its legs. */
  flowIds: string[];
}

export interface EdgeGrouping {
  lines: DrawnFlow[];
  groups: FlowGroup[];
  legs: RouteLeg[];
}

/** View id of the line of one flow, also how a flow hidden in a group or a leg is named. */
export const flowViewId = (flowId: string) => `flow~${flowId}`;
export const groupViewId = (key: GroupKey) => `group~${key.actor}~${key.otherActor}~${key.flowTypeId ? `t:${key.flowTypeId}` : `d:${key.domain}`}`;
export const legViewId = (routeId: string, stopId: string) => `leg~${routeId}~${stopId}`;
export const conversionViewId = (id: string) => `conversion~${id}`;
export const lineViewId = (id: string) => `line~${id}`;

/** The sign of a flow that is missing its route, before the label of its edge. */
export const MISSING_ROUTE_SIGN = "⚠";

/** The label of an edge, after the sign when its flows are missing their route. */
export function withMissingRoute(label: string, missing: boolean): string {
  return missing ? [MISSING_ROUTE_SIGN, label].filter(Boolean).join(" ") : label;
}

/** The domains of a route: those of the flows it transports, else those of its type. */
export function routeDomains(transported: readonly string[], typeDomains: readonly string[]): string[] {
  const own = [...new Set(transported.filter(Boolean))];
  return own.length ? own : [...typeDomains];
}

/** "A, B, C +n": the first names of a list, sorted, then the number of the others. */
export function namesLabel(names: string[], shown = 3): string {
  const unique = [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (unique.length <= shown) return unique.join(", ");
  return `${unique.slice(0, shown).join(", ")} +${unique.length - shown}`;
}

/** The label of an edge with its number of flows when there are several: `Delivery ×12`. */
export function withFlowCount(label: string, count: number): string {
  return count > 1 ? [label, `×${count}`].filter(Boolean).join(" ") : label;
}

export function groupFlows(
  flows: readonly DrawnFlow[],
  routes: readonly RouteFacts[],
  /** Visible node of an actor. */
  actorNode: (actorId: string) => string | undefined,
): EdgeGrouping {
  const legs: RouteLeg[] = [];
  const drawnRoutes = new Set<string>();
  for (const route of routes) {
    if (route.hidden) continue;
    let previous: { node: string; actorId: string } | undefined;
    for (const stop of route.stops) {
      const node = actorNode(stop.actorId);
      if (!node) continue;
      if (previous && previous.node !== node) {
        legs.push({
          id: legViewId(route.id, stop.id),
          routeId: route.id,
          routeStopId: stop.id,
          stopActors: [previous.actorId, stop.actorId],
          source: previous.node,
          target: node,
          bidirectional: route.bidirectional,
          flowIds: [...(route.behind ?? [])],
        });
        drawnRoutes.add(route.id);
      }
      previous = { node, actorId: stop.actorId };
    }
  }

  const lines: DrawnFlow[] = [];
  const members = new Map<string, { key: GroupKey; flows: DrawnFlow[] }>();
  for (const flow of flows) {
    // A route with no visible leg cannot stand for its flows: they stay drawn.
    if (flow.routeId && drawnRoutes.has(flow.routeId) && !flow.onItem) {
      for (const leg of legs) if (leg.routeId === flow.routeId) leg.flowIds.push(flow.flowId);
      continue;
    }
    if (flow.onItem) {
      lines.push(flow);
      continue;
    }
    const [actor, otherActor] = [flow.sourceActor, flow.targetActor].sort() as [string, string];
    const key: GroupKey = { actor, otherActor, flowTypeId: flow.flowTypeId, domain: flow.flowTypeId ? "" : flow.domain };
    const id = groupViewId(key);
    (members.get(id) ?? members.set(id, { key, flows: [] }).get(id)!).flows.push(flow);
  }

  const groups = [...members].map(([id, { key, flows: grouped }]): FlowGroup => {
    const first = grouped[0]!;
    const forward = grouped.filter((f) => f.sourceActor === key.actor).length;
    const backward = grouped.length - forward;
    // The main direction; on a tie, the direction of the first flow.
    const fromActor = forward > backward || (forward === backward && first.sourceActor === key.actor);
    const nodeOf = (actorId: string) => (first.sourceActor === actorId ? first.source : first.target);
    return {
      id,
      key,
      source: nodeOf(fromActor ? key.actor : key.otherActor),
      target: nodeOf(fromActor ? key.otherActor : key.actor),
      bidirectional: grouped.some((f) => f.bidirectional) || (forward > 0 && backward > 0),
      flowIds: grouped.map((f) => f.flowId),
      missingRoute: grouped.every((f) => f.missingRoute === true),
    };
  });
  return { lines, groups, legs };
}
