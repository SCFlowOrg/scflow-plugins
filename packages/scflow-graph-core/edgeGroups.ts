/**
 * Grouped edges and route legs of a graph view: a pure projection over flow
 * lines already resolved to visible nodes. Nothing here reads or writes MCL.
 *
 * - Flows without a route between the same two visible nodes, in either
 *   direction and in the same domain, become one `flow_group` edge when there
 *   are at least two of them.
 * - A route becomes one `route_leg` edge per pair of consecutive stops whose
 *   actors are visible; its flows are then hidden.
 * - A group or a route expanded in this graph keeps its flows drawn; its own
 *   edges stay in the result, marked `hidden`, so the plugin can select and
 *   collapse it again.
 */

type Row = Record<string, unknown>;

/** A flow edge as resolved by the projection: the nodes it is drawn between. */
export interface FlowLineInput {
  /** View id of the line (a record id, or a derived per-item id). */
  id: string;
  flowId: string;
  source: string;
  target: string;
  /** The graph_edge record drawing the line (look, depth). */
  record: Row;
}

export interface FlowFacts {
  /** Route of the flow, when it exists. */
  routeId?: string;
  /** Domain of the carried item, `""` when the flow carries none. */
  domain: string;
  bidirectional: boolean;
  /** Item name, else flow name: the label of the flow inside a group. */
  label: string;
}

export interface RouteFacts {
  id: string;
  label: string;
  bidirectional: boolean;
  /** Stops in sequence order. */
  stops: Array<{ id: string; actorId: string }>;
  tags?: unknown;
}

export interface EdgeGroupInput {
  lines: FlowLineInput[];
  flows: Map<string, FlowFacts>;
  routes: RouteFacts[];
  /** Records of kind flow_group and route_leg of this graph. */
  records: Row[];
  /** Visible node of an actor (or of its nearest visible ancestor). */
  actorNode(actorId: string): string | undefined;
}

export interface GroupView {
  kind: "flow_group";
  id: string;
  recordId?: string;
  source: string;
  target: string;
  domain: string;
  bidirectional: boolean;
  label: string;
  flowIds: string[];
  /** View ids of the member flow lines. */
  memberIds: string[];
  /** Flow of each member line, in the order of `memberIds`. */
  memberFlowIds: string[];
  expanded: boolean;
  /** Record holding the route: the group's own, else the first member's. */
  look: Row;
  depth: number;
}

export interface LegView {
  kind: "route_leg";
  id: string;
  recordId?: string;
  source: string;
  target: string;
  routeId: string;
  routeStopId: string;
  /** Actors of the two stops of the leg, in the order of the stops. */
  stopActors: [string, string];
  /** Flow lines of the route hidden behind its legs, and their flows. */
  memberIds: string[];
  memberFlowIds: string[];
  bidirectional: boolean;
  label: string;
  expanded: boolean;
  look: Row;
  depth: number;
}

export interface EdgeGroupResult {
  /** Flow lines still drawn, each with the expanded group or route it belongs to. */
  lines: Array<FlowLineInput & { groupId?: string; routeId?: string }>;
  groups: GroupView[];
  legs: LegView[];
}

/** Prefixes of the view ids of groups and legs without a record yet. */
export const GROUP_PREFIX = "group~";
export const LEG_PREFIX = "leg~";

/** True for the view id of a group or a leg that has no record yet. */
export function isVirtualEdgeId(id: string): boolean {
  return id.startsWith(GROUP_PREFIX) || id.startsWith(LEG_PREFIX);
}

const ref = (value: unknown): string | undefined =>
  typeof value === "string" ? value
  : value && typeof value === "object" && typeof (value as Row).id === "string" ? (value as Row).id as string
  : undefined;

/** "A, B, C +2": the first names of a group, sorted. */
export function groupLabel(names: string[], shown = 3): string {
  const unique = [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (unique.length <= shown) return unique.join(", ");
  return `${unique.slice(0, shown).join(", ")} +${unique.length - shown}`;
}

const depthOf = (record: Row) => (typeof record.layout_depth === "number" ? record.layout_depth : 1);

export function groupFlowLines(input: EdgeGroupInput): EdgeGroupResult {
  const routeById = new Map(input.routes.map((m) => [m.id, m]));
  const legRecords = input.records.filter((r) => r.kind === "route_leg");
  const groupRecords = input.records.filter((r) => r.kind === "flow_group");

  // ---- legs of every route with at least one visible leg ----
  const legs: LegView[] = [];
  const drawnRoutes = new Set<string>();
  const expandedRoutes = new Set(legRecords.filter((r) => r.expanded === true).map((r) => ref(r.route) ?? ""));
  for (const route of input.routes) {
    let previous: { node: string; actorId: string } | undefined;
    for (const stop of route.stops) {
      const node = input.actorNode(stop.actorId);
      if (!node) continue;
      if (previous && previous.node !== node) {
        const record = legRecords.find((r) => ref(r.route) === route.id && ref(r.route_stop) === stop.id);
        legs.push({
          kind: "route_leg",
          id: record ? String(record.id) : `${LEG_PREFIX}${route.id}~${stop.id}`,
          recordId: record ? String(record.id) : undefined,
          source: previous.node,
          target: node,
          routeId: route.id,
          routeStopId: stop.id,
          stopActors: [previous.actorId, stop.actorId],
          memberIds: [],
          memberFlowIds: [],
          bidirectional: route.bidirectional,
          label: route.label,
          expanded: expandedRoutes.has(route.id),
          look: record ?? {},
          depth: record ? depthOf(record) : 1,
        });
        drawnRoutes.add(route.id);
      }
      previous = { node, actorId: stop.actorId };
    }
  }

  // ---- flows: on a drawn route, or grouped by their two ends and domain ----
  const lines: EdgeGroupResult["lines"] = [];
  const byKey = new Map<string, FlowLineInput[]>();
  for (const line of input.lines) {
    const facts = input.flows.get(line.flowId);
    const routeId = facts?.routeId && routeById.has(facts.routeId) ? facts.routeId : undefined;
    if (routeId) {
      // A route with no visible leg cannot stand for its flows: they stay drawn.
      if (!drawnRoutes.has(routeId)) lines.push(line);
      else if (expandedRoutes.has(routeId)) lines.push({ ...line, routeId });
      else for (const leg of legs) if (leg.routeId === routeId) { leg.memberIds.push(line.id); leg.memberFlowIds.push(line.flowId); }
      continue;
    }
    const [a, b] = [line.source, line.target].sort();
    const key = JSON.stringify([a, b, facts?.domain ?? ""]);
    (byKey.get(key) ?? byKey.set(key, []).get(key)!).push(line);
  }
  const groups: GroupView[] = [];
  for (const [key, members] of byKey) {
    if (members.length < 2) {
      lines.push(...members);
      continue;
    }
    const [a, b, domain] = JSON.parse(key) as [string, string, string];
    const record = groupRecords.find((r) => {
      const ends = [ref(r.source), ref(r.target)].sort();
      return ends[0] === a && ends[1] === b && String(r.domain ?? "") === domain;
    });
    const id = record ? String(record.id) : `${GROUP_PREFIX}${a}~${b}~${domain}`;
    const forward = members.filter((m) => m.source === a).length;
    const backward = members.length - forward;
    const anyTwoWay = members.some((m) => input.flows.get(m.flowId)?.bidirectional);
    // The main direction; on a tie, the direction of the first flow.
    const [source, target] = forward > backward || (forward === backward && members[0]!.source === a) ? [a, b] : [b, a];
    const expanded = record?.expanded === true;
    const flowIds = [...new Set(members.map((m) => m.flowId))];
    groups.push({
      kind: "flow_group",
      id,
      recordId: record ? String(record.id) : undefined,
      source,
      target,
      domain,
      bidirectional: anyTwoWay || (forward > 0 && backward > 0),
      label: groupLabel(flowIds.map((f) => input.flows.get(f)?.label ?? "")),
      flowIds,
      memberIds: members.map((m) => m.id),
      memberFlowIds: members.map((m) => m.flowId),
      expanded,
      look: record ?? members[0]!.record,
      depth: record ? depthOf(record) : Math.max(...members.map((m) => depthOf(m.record))),
    });
    if (expanded) lines.push(...members.map((m) => ({ ...m, groupId: id })));
  }
  return { lines, groups, legs };
}
