/**
 * Graph gestures on routes of flows: they run scflow-core actions by id, inside
 * the transaction of the gesture, and write nothing of the graph. Creating a
 * flow never creates a route; these gestures are the explicit ways to do it.
 */
import type { MclAccess } from "@scfloworg/core";
import { getCommonFlowDomains, type InspectRouteResult } from "@scfloworg/module-scflow-core";
import type { GraphNodeView } from "./index";
import { namedReferences, nameScopesOf } from "names-core";
import { executeModelAction, runRecords as run } from "./modelActions";
import { SCFLOW_MODULE } from "./scflowModule";

type Row = Record<string, unknown>;

function pick(map: unknown, language: string): string {
  if (typeof map === "string") return map;
  if (!map || typeof map !== "object") return "";
  const m = map as Record<string, string>;
  return m[language] || m.en || Object.values(m).find((v) => typeof v === "string" && v) || "";
}

const refOf = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" ? String((v as Row).id ?? "") : "");

async function nameOf(mcl: MclAccess, locator: string, schema: string, id: string, language: string): Promise<string> {
  const [row] = await run(mcl, locator, { kind: "query", schema, filters: { id } });
  return pick(row?.name, language);
}

/** The name, suffixed " 2", " 3"... while another route or an actor has it: they share their names. */
async function freeRouteName(mcl: MclAccess, locator: string, base: string): Promise<string> {
  const holders = await Promise.all(["scflow.route", "scflow.actor"].map((schema) => run(mcl, locator, { kind: "query", schema })));
  const taken = new Set(holders.flat().map((r) => String(r.name ?? "").trim()));
  let n = 1;
  while (taken.has(n === 1 ? base : `${base} ${n}`)) n++;
  return n === 1 ? base : `${base} ${n}`;
}

/** "Road: A → B → C": the default name of a route through actors. */
export function routeName(typeName: string, actorNames: string[], bidirectional = false): string {
  const unique = actorNames.filter((n, i) => n && n !== actorNames[i - 1]);
  return `${typeName}: ${unique.join(bidirectional ? " ↔ " : " → ")}`;
}

/**
 * Creates a route of a type with one stop per actor, in order (an actor may
 * come back, as the end of a round trip), and returns its id. A single actor
 * gives a route with its first stop, to which more stops are dropped.
 */
export async function createRouteThroughActors(mcl: MclAccess, locator: string, routeTypeId: string, actorIds: string[], language: string): Promise<string> {
  const typeName = await nameOf(mcl, locator, "scflow.route_type", routeTypeId, language);
  const names: string[] = [];
  for (const a of actorIds) names.push(await nameOf(mcl, locator, "scflow.actor", a, language));
  const route = await executeModelAction<Row>(mcl, locator, "scflow/create_route", {
    name: await freeRouteName(mcl, locator, routeName(typeName || "Route", names)),
    route_type: routeTypeId,
  });
  await addRouteStops(mcl, locator, String(route.id), actorIds);
  return String(route.id);
}

/** Creates a route of a type with no stop and no flow, named after its type, and returns its id. */
export async function createEmptyRoute(mcl: MclAccess, locator: string, routeTypeId: string, language: string): Promise<string> {
  const typeName = await nameOf(mcl, locator, "scflow.route_type", routeTypeId, language);
  const route = await executeModelAction<Row>(mcl, locator, "scflow/create_route", {
    name: await freeRouteName(mcl, locator, typeName || "Route"),
    route_type: routeTypeId,
  });
  return String(route.id);
}

/** Creates a route type of one domain, suffixed " 2", " 3"... while another has its name, and returns its id. */
export async function createRouteType(mcl: MclAccess, locator: string, base: string, domain: string, language: string): Promise<string> {
  const taken = new Set((await run(mcl, locator, { kind: "query", schema: "scflow.route_type" })).map((t) => pick(t.name, language)));
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
  const type = await executeModelAction<Row>(mcl, locator, "scflow/create_route_type", { name: { [language]: name }, domains: [domain] });
  return String(type.id);
}

/** The flow domains of an actor, and those it shares with another: what a route type between them may have. */
export async function linkDomains(mcl: MclAccess, locator: string, source: string, destination: string): Promise<{ common: string[]; source: string[]; destination: string[] }> {
  const of = (from: string, to: string) => getCommonFlowDomains(mcl, locator, { source: from, destination: to } as never);
  const [common, ofSource, ofDestination] = await Promise.all([of(source, destination), of(source, source), of(destination, destination)]);
  return { common, source: ofSource, destination: ofDestination };
}

/**
 * The two actors a link drawn between two nodes of a network graph puts on a new route: two actor nodes that show no
 * held item, plain or closed. Undefined for any other link, which creates what it always does.
 */
export function routeLinkOf(nodes: readonly GraphNodeView[], source: string, target: string): [string, string] | undefined {
  const actorOf = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    if (node?.kind !== "actor" || node.outline) return undefined;
    return nodes.some((n) => n.kind === "held_item" && n.parentId === id) ? undefined : node.actorId;
  };
  const from = actorOf(source), to = actorOf(target);
  return from && to && from !== to ? [from, to] : undefined;
}

/** The route types that may link two actors: those sharing a domain with both. */
export async function routeTypesForLink(mcl: MclAccess, locator: string, source: string, destination: string): Promise<Row[]> {
  const common = await getCommonFlowDomains(mcl, locator, { source, destination } as never);
  const types = await run(mcl, locator, { kind: "query", schema: "scflow.route_type" });
  return types.filter((type) => Array.isArray(type.domains) && (type.domains as string[]).some((domain) => common.includes(domain)));
}

/**
 * The route a new flow between two actors takes: the only one that stops at the source before the destination (at both,
 * in any order, when it is bidirectional) and whose route type has the domain of the item. Undefined with none, or with
 * several: the gesture does not pick one.
 */
export async function routeForFlow(mcl: MclAccess, locator: string, source: string, destination: string, itemId: string): Promise<string | undefined> {
  if (source === destination) return undefined;
  const [routes, types, stops, items, itemTypes] = await Promise.all(
    ["scflow.route", "scflow.route_type", "scflow.route_stop", "scflow.item", "scflow.item_type"].map((schema) => run(mcl, locator, { kind: "query", schema })),
  );
  const itemType = refOf(items!.find((i) => String(i.id) === itemId)?.type);
  const domain = itemTypes!.find((t) => String(t.id) === itemType)?.domain;
  const serving = routes!.filter((route) => {
    const domains = types!.find((t) => String(t.id) === refOf(route.route_type))?.domains;
    if (!Array.isArray(domains) || !domains.includes(domain)) return false;
    const stopsOf = (actor: string) => stops!.filter((s) => refOf(s.route) === String(route.id) && refOf(s.actor) === actor).map((s) => Number(s.sequence));
    const from = stopsOf(source), to = stopsOf(destination);
    if (!from.length || !to.length) return false;
    return route.bidirectional === true || Math.min(...from) < Math.max(...to);
  });
  return serving.length === 1 ? String(serving[0]!.id) : undefined;
}

/** Appends one stop per actor to a route, after its last stop. */
export async function addRouteStops(mcl: MclAccess, locator: string, routeId: string, actorIds: string[]): Promise<void> {
  for (const actor of actorIds) await executeModelAction(mcl, locator, "scflow/add_route_stop", { route: routeId, actor });
}

/**
 * Turns the flows of a grouped edge into one route of a type. Flows going both
 * ways give a bidirectional route: the flows of the main direction create it
 * with two stops, the others join it.
 */
export async function createRouteFromGroup(mcl: MclAccess, locator: string, flowIds: string[], routeTypeId: string, language: string): Promise<string> {
  const flows = await run(mcl, locator, { kind: "query", schema: "scflow.flow", filters: { or: flowIds.map((id) => ({ id })) } });
  if (!flows.length) throw new Error("no flow to put on a route");
  const directions = new Map<string, Row[]>();
  for (const f of flows) {
    const key = `${refOf(f.source)}>${refOf(f.destination)}`;
    (directions.get(key) ?? directions.set(key, []).get(key)!).push(f);
  }
  const [main, ...others] = [...directions.values()].sort((a, b) => b.length - a.length);
  const both = others.length > 0 || flows.some((f) => f.bidirectional === true);
  const first = main![0]!;
  const typeName = await nameOf(mcl, locator, "scflow.route_type", routeTypeId, language);
  const names = [await nameOf(mcl, locator, "scflow.actor", refOf(first.source), language), await nameOf(mcl, locator, "scflow.actor", refOf(first.destination), language)];
  const route = await executeModelAction<Row>(mcl, locator, "scflow/create_route_from_flows", {
    flows: main!.map((f) => String(f.id)),
    route_type: routeTypeId,
    name: await freeRouteName(mcl, locator, routeName(typeName || "Route", names, both)),
    ...(both ? { bidirectional: true } : {}),
  });
  for (const f of others.flat()) await executeModelAction(mcl, locator, "scflow/set_flow_route", { id: String(f.id), route: String(route.id) });
  return String(route.id);
}

/** Puts flows on a route, or takes them off with null. */
export async function setFlowsRoute(mcl: MclAccess, locator: string, flowIds: string[], routeId: string | null): Promise<void> {
  for (const id of flowIds) await executeModelAction(mcl, locator, "scflow/set_flow_route", { id, route: routeId });
}

/** The stops, lead times and flows of a route, as scflow/inspect_route describes them. */
export function inspectRoute(mcl: MclAccess, locator: string, routeId: string): Promise<InspectRouteResult> {
  return executeModelAction<InspectRouteResult>(mcl, locator, "scflow/inspect_route", { id: routeId });
}

/** One row of the flow table of a grouped edge or a route in the property panel. */
export interface EdgeFlowRow {
  id: string;
  /** "A → B", or "A ↔ B" for a bidirectional flow: the real ends, the held items behind them included. */
  direction: string;
  item: string;
  lead_time?: string;
  reverse_lead_time?: string;
  [key: string]: unknown;
}

/** Rows of the flow table: direction and item of each flow, with lead times when known. */
export async function edgeFlowRows(
  mcl: MclAccess, locator: string, flowIds: string[], language: string,
  leadTimes: Map<string, { lead_time: string | null; reverse_lead_time?: string | null }> = new Map(),
): Promise<EdgeFlowRow[]> {
  if (!flowIds.length) return [];
  const [flows, actors, items, held] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.flow", filters: { or: flowIds.map((id) => ({ id })) } }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
    run(mcl, locator, { kind: "query", schema: "scflow.held_item" }),
  ]);
  const heldName = new Map(held.map((h) => [String(h.id), pick(h.name, language)]));
  /** An end of a flow: its actor, and its held item when that one has a name of its own. */
  const endName = (actor: unknown, heldId: unknown) => {
    const name = heldName.get(refOf(heldId));
    return `${actorName.get(refOf(actor)) ?? ""}${name ? ` (${name})` : ""}`;
  };
  // The reference of an actor: its name, qualified when two actors share it.
  const references = await namedReferences(mcl, locator, nameScopesOf([SCFLOW_MODULE as never]));
  const actorName = new Map(actors.map((a) => [String(a.id), references.get(String(a.id))?.reference ?? pick(a.name, language)]));
  const itemName = new Map(items.map((i) => [String(i.id), references.get(String(i.id))?.reference ?? pick(i.name, language)]));
  return flows.map((f): EdgeFlowRow => {
    const lead = leadTimes.get(String(f.id));
    return {
      id: String(f.id),
      direction: `${endName(f.source, f.from_held_item)} ${f.bidirectional === true ? "↔" : "→"} ${endName(f.destination, f.to_held_item)}`,
      item: itemName.get(refOf(f.item)) ?? "",
      ...(lead ? { lead_time: lead.lead_time ?? "", reverse_lead_time: lead.reverse_lead_time ?? "" } : {}),
    };
  }).sort((a, b) => a.direction.localeCompare(b.direction) || a.item.localeCompare(b.item));
}
