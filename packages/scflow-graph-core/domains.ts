/**
 * The flow domains a graph shows. The choice is `flow_graph.domains`; empty, a graph shows every domain and the graph
 * of a product those of its items. Filtering is applied to what is projected: it writes and moves nothing by itself.
 */
import type { MclAccess } from "@scfloworg/core";
import { projectEdges, type GraphEdgeView } from "./edges";
import { nodeLanes } from "./context";
import { routeDomains } from "./edgeGroups";
import { optionalGraphRows, projectNodes, refId, type GraphNodeView } from "./index";
import { runRecords as run } from "./modelActions";
import { productItemsOf } from "./productGraph";

type Row = Record<string, unknown>;

export const FLOW_DOMAINS = ["physical", "information", "financial", "service"] as const;
export type FlowDomain = (typeof FLOW_DOMAINS)[number];

const query = (mcl: MclAccess, locator: string, schema: string) => run(mcl, locator, { kind: "query", schema });
const ordered = (domains: Iterable<string>): FlowDomain[] => {
  const set = new Set(domains);
  return FLOW_DOMAINS.filter((domain) => set.has(domain));
};

/** The domains the model has: those of its item types, flow types and route types. */
export async function modelDomains(mcl: MclAccess, locator: string): Promise<FlowDomain[]> {
  const rows = await Promise.all(["scflow.item_type", "scflow.flow_type", "scflow.route_type"].map((schema) => query(mcl, locator, schema)));
  return ordered(rows.flat().flatMap((row) => (Array.isArray(row.domains) ? (row.domains as string[]) : [String(row.domain ?? "")])));
}

/** The domains of items, through their item types. */
export async function domainsOfItems(mcl: MclAccess, locator: string, itemIds: readonly string[]): Promise<FlowDomain[]> {
  const [items, types] = await Promise.all([query(mcl, locator, "scflow.item"), query(mcl, locator, "scflow.item_type")]);
  const domainOfType = new Map(types.map((type) => [String(type.id), String(type.domain ?? "")]));
  return ordered(items.filter((item) => itemIds.includes(String(item.id))).map((item) => domainOfType.get(refId(item.type) ?? "") ?? ""));
}

/** What a graph shows when its choice is empty. */
async function defaultDomains(mcl: MclAccess, locator: string, graphId: string): Promise<FlowDomain[]> {
  const items = await productItemsOf(mcl, locator, graphId);
  const own = items.length ? await domainsOfItems(mcl, locator, items) : [];
  return own.length ? own : [...FLOW_DOMAINS];
}

/** The domains a graph shows. */
export async function graphDomains(mcl: MclAccess, locator: string, graphId: string): Promise<FlowDomain[]> {
  const graph = (await optionalGraphRows(mcl, locator, "graph.flow_graph")).find((row) => row.id === graphId);
  const chosen = ordered(Array.isArray(graph?.domains) ? (graph.domains as string[]) : []);
  return chosen.length ? chosen : defaultDomains(mcl, locator, graphId);
}

/**
 * The choice to write when a domain is turned on or off: empty when it is the default again, so a graph that shows
 * everything also shows a domain added later. Undefined when no domain would be left.
 */
export async function toggledDomains(mcl: MclAccess, locator: string, graphId: string, domain: FlowDomain): Promise<FlowDomain[] | undefined> {
  const [shown, fallback] = await Promise.all([graphDomains(mcl, locator, graphId), defaultDomains(mcl, locator, graphId)]);
  const next = ordered(shown.includes(domain) ? shown.filter((other) => other !== domain) : [...shown, domain]);
  if (!next.length) return undefined;
  return next.join() === fallback.join() ? [] : next;
}

export interface Drawing {
  nodes: GraphNodeView[];
  edges: GraphEdgeView[];
}

/**
 * What is left of a drawing in the domains a graph shows: the flows and held items of the other domains go, a
 * transformation stays while one of its lines is shown, and an actor with nothing in the shown domains goes. An actor
 * with nothing at all is judged on the domains of its type. In the graph of a product, an actor stays while its box
 * shows something.
 */
export async function filterByDomains(mcl: MclAccess, locator: string, graphId: string, drawing: Drawing): Promise<Drawing> {
  const shown = new Set<string>(await graphDomains(mcl, locator, graphId));
  // A bill of materials lists physical items only, whatever the graph shows.
  if (shown.size === FLOW_DOMAINS.length || drawing.nodes.some((node) => node.bom)) return drawing;
  const [actors, actorTypes, held, items, itemTypes, flows, flowTypes, routes, routeTypes, stops, lines, product] = await Promise.all([
    ...["actor", "actor_type", "held_item", "item", "item_type", "flow", "flow_type", "route", "route_type", "route_stop", "transformation_line"]
      .map((schema) => query(mcl, locator, `scflow.${schema}`)),
    productItemsOf(mcl, locator, graphId),
  ]) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], string[]];
  const byId = (rows: Row[]) => new Map(rows.map((row) => [String(row.id), row]));
  const actorById = byId(actors), actorTypeById = byId(actorTypes), heldById = byId(held), itemById = byId(items), itemTypeById = byId(itemTypes);
  const flowTypeById = byId(flowTypes), routeById = byId(routes), routeTypeById = byId(routeTypes);
  const domainOfItem = (itemId: string | undefined) => String(itemTypeById.get(refId(itemById.get(itemId ?? "")?.type) ?? "")?.domain ?? "");
  const domainOfHeld = (heldId: string | undefined) => domainOfItem(refId(heldById.get(heldId ?? "")?.item));
  /** What has no domain is always shown. */
  const visible = (domain: string) => !domain || shown.has(domain);

  /** The domains of what each actor holds and of the flows and routes that reach it. */
  const reached = new Map<string, string[]>();
  const reach = (actorId: string | undefined, domain: string) => {
    if (actorId) reached.set(actorId, [...(reached.get(actorId) ?? []), domain]);
  };
  for (const row of held) reach(refId(row.holder), domainOfItem(refId(row.item)));
  for (const flow of flows) {
    const domain = String(flowTypeById.get(refId(flow.type) ?? "")?.domain ?? domainOfItem(refId(flow.item)));
    reach(refId(flow.source), domain);
    reach(refId(flow.destination), domain);
  }
  // An actor is judged on the domains of the edges of the routes that stop at it.
  for (const stop of stops) {
    const routeId = refId(stop.route) ?? "";
    const types = routeTypeById.get(refId(routeById.get(routeId)?.route_type) ?? "")?.domains;
    const transported = flows.filter((flow) => refId(flow.route) === routeId && refId(flow.source) !== routeId && refId(flow.destination) !== routeId)
      .map((flow) => String(flowTypeById.get(refId(flow.type) ?? "")?.domain ?? domainOfItem(refId(flow.item))));
    for (const domain of routeDomains(transported, Array.isArray(types) ? (types as string[]) : [])) reach(refId(stop.actor), domain);
  }
  const actorShown = (actorId: string) => {
    const own = reached.get(actorId);
    if (own) return own.some(visible);
    const types = actorTypeById.get(refId(actorById.get(actorId)?.type) ?? "")?.domains;
    return !Array.isArray(types) || !types.length || (types as string[]).some(visible);
  };

  const linesOf = new Map<string, Row[]>();
  for (const line of lines) {
    const transformation = refId(line.transformation) ?? "";
    linesOf.set(transformation, [...(linesOf.get(transformation) ?? []), line]);
  }
  const nodeShown = (node: GraphNodeView): boolean => {
    if (node.kind === "held_item") return visible(domainOfHeld(node.heldItemId));
    if (node.kind === "transformation") {
      const own = linesOf.get(node.transformationId ?? "") ?? [];
      return !own.length || own.some((line) => visible(domainOfHeld(refId(line.held_item))));
    }
    return true;
  };
  const content = drawing.nodes.filter((node) => node.kind !== "actor" && node.kind !== "boundary" && node.kind !== "junction" && nodeShown(node));
  const holders = new Set(content.map((node) => node.parentId));
  const roots = drawing.nodes.filter((node) => node.kind === "actor" && (product.length ? holders.has(node.id) || (node.closed === true && actorShown(node.actorId!)) : holders.has(node.id) || actorShown(node.actorId!)));
  const kept = new Set([...roots, ...content.filter((node) => !node.parentId || roots.some((root) => root.id === node.parentId))].map((node) => node.id));
  for (const node of drawing.nodes) if (node.kind === "boundary" && kept.has(node.boundaryOf!)) kept.add(node.id);
  const edgeShown = (edge: GraphEdgeView) => (edge.domains?.length ? edge.domains.some(visible) : visible(edge.domain));
  // A junction stays while a box is left on each of its sides.
  for (const node of drawing.nodes) {
    if (node.kind !== "junction") continue;
    const own = drawing.edges.filter((edge) => edgeShown(edge) && (node.junctionEdge === edge.id
      ? kept.has(edge.source) && kept.has(edge.target)
      : (edge.source === node.id && kept.has(edge.target)) || (edge.target === node.id && kept.has(edge.source))));
    if (node.junctionEdge ? own.length : own.some((edge) => edge.source === node.id) && own.some((edge) => edge.target === node.id)) kept.add(node.id);
  }

  const hadContent = new Set(drawing.nodes.flatMap((node) => node.parentId ?? []));
  const nodes = drawing.nodes.filter((node) => kept.has(node.id))
    // A box whose whole content is filtered out has nothing to show or hide.
    .map((node) => (hadContent.has(node.id) && !holders.has(node.id) ? { ...node, hasContent: false } : node));
  return { nodes, edges: drawing.edges.filter((edge) => edgeShown(edge) && kept.has(edge.source) && kept.has(edge.target)) };
}

/**
 * The lanes the domain filter empties: they hold nodes and it shows none of them. A lane with nothing in it stays.
 */
export async function lanesFilteredOut(mcl: MclAccess, locator: string, graphId: string, shown: readonly GraphNodeView[]): Promise<Set<string>> {
  if ((await graphDomains(mcl, locator, graphId)).length === FLOW_DOMAINS.length) return new Set();
  const { laneOf } = await nodeLanes(mcl, locator, graphId);
  const visible = new Set(shown.map((node) => node.id));
  const kept = new Set([...laneOf].filter(([node]) => visible.has(node)).map(([, lane]) => lane));
  return new Set([...laneOf.values()].filter((lane) => !kept.has(lane)));
}

/** The nodes and edges a graph draws, in the domains it shows. */
export async function projectShown(mcl: MclAccess, locator: string, graphId: string, language: string): Promise<Drawing> {
  const nodes = await projectNodes(mcl, locator, graphId, language);
  return filterByDomains(mcl, locator, graphId, { nodes, edges: await projectEdges(mcl, locator, graphId, language, nodes) });
}
