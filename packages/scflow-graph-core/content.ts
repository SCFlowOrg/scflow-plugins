/**
 * The content of a graph: what is shown in it. Showing adds the nodes and lanes
 * of business entities and places them; hiding removes them. Neither changes the
 * business model.
 */
import type { MclAccess } from "@scfloworg/core";
import { graphGridOf, snapPoint } from "./grid";
import { edgeDrawn, nodeTransformations } from "./transformations";
import { LANE_GAP } from "./placement";
import { productItemsOf } from "./productGraph";
import { graphActorOf, graphRouteOf } from "./context";
import { placeRouteContent, routeStopActors } from "./routeGraph";
import { arrangeGraph } from "./arrange";
import { addScopeLanes, laneOrientationOf, placeInGraph, refId, removeLanes, removeNodes } from "./index";
import { runRecords as run } from "./modelActions";
import type { NodeTarget } from "./targets";

type Row = Record<string, unknown>;

export interface HeldTarget {
  /** The holder of the item: an actor, or the route of a graph of a route. */
  actor: string;
  item: string;
  /** `graph/hide` only: one of the nodes of the held item, from 1; every one of them when absent. */
  occurrence?: number;
}

/** The business entities a content action names. */
export interface ContentEntities {
  scopes?: string[];
  actors?: string[];
  items?: HeldTarget[];
  transformations?: string[];
}

const rowsOf = (mcl: MclAccess, locator: string, schema: string) => run(mcl, locator, { kind: "query", schema });
const graphNodes = (mcl: MclAccess, locator: string, graphId: string) => run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });

async function heldIdOf(mcl: MclAccess, locator: string, held: readonly Row[], target: HeldTarget): Promise<string> {
  const found = held.find((row) => refId(row.holder) === target.actor && refId(row.item) === target.item);
  if (!found) throw new Error("this actor does not hold this item: hold it first (scflow/hold_item)");
  return String(found.id);
}

/**
 * Adds entities to a graph and places them; what is there already stays where it
 * is. A held item or a transformation brings its actor. Returns the new nodes.
 */
export async function showEntities(mcl: MclAccess, locator: string, graphId: string, entities: ContentEntities): Promise<string[]> {
  const [held, transformations] = await Promise.all(["scflow.held_item", "scflow.transformation"].map((schema) => rowsOf(mcl, locator, schema))) as [Row[], Row[]];
  const heldIds = await Promise.all((entities.items ?? []).map((target) => heldIdOf(mcl, locator, held, target)));
  const transformationIds = entities.transformations ?? [];
  const owners = [
    ...(entities.items ?? []).map((target) => target.actor),
    ...transformationIds.flatMap((id) => refId(transformations.find((row) => row.id === id)?.holder) ?? []),
  ];
  const before = await graphNodes(mcl, locator, graphId);
  const shown = new Set(before.flatMap((node) => refId(node.actor) ?? []));
  // Showing what a closed actor holds opens it.
  const reopened = before.filter((node) => node.closed === true && owners.includes(refId(node.actor) ?? ""));
  for (const node of reopened) await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: node.id }, input: { closed: false } });
  const wanted = [...new Set([...(entities.actors ?? []), ...owners])].filter((id) => !shown.has(id));
  await addScopeLanes(mcl, locator, graphId, entities.scopes ?? [], await freeCorner(mcl, locator, graphId));
  await placeInGraph(mcl, locator, graphId, { actors: wanted });
  await placeInGraph(mcl, locator, graphId, {
    held: held.filter((row) => heldIds.includes(String(row.id))),
    transformations: transformations.filter((row) => transformationIds.includes(String(row.id))),
    open: reopened.map((node) => refId(node.actor)!),
  });
  const old = new Set(before.map((node) => String(node.id)));
  return (await graphNodes(mcl, locator, graphId)).map((node) => String(node.id)).filter((id) => !old.has(id));
}

/**
 * Shows on the graph of a route what it lacks of its inside, and on the graph of an actor what the actor holds and transforms. A graph that draws nothing is arranged; with
 * `complete`, a graph that draws something gets what it lacks, where the placement puts it, and what is there stays
 * where it is. Otherwise such a graph keeps what the user chose. A graph of the network starts empty.
 */
export async function fillPage(mcl: MclAccess, locator: string, graphId: string, complete = false): Promise<void> {
  const routeId = await graphRouteOf(mcl, locator, graphId);
  if (routeId) {
    if (complete || !(await graphNodes(mcl, locator, graphId)).length) await placeRouteContent(mcl, locator, graphId, routeId);
    return;
  }
  const actorId = await graphActorOf(mcl, locator, graphId);
  if (!actorId) return;
  const drawn = await graphNodes(mcl, locator, graphId);
  const empty = !drawn.length;
  if (!empty && !complete) return;
  const [held, transformations] = await Promise.all(["scflow.held_item", "scflow.transformation"].map((schema) => run(mcl, locator, { kind: "query", schema, filters: { holder: actorId } }))) as [Row[], Row[]];
  const shownHeld = new Set(drawn.flatMap((node) => refId(node.held_item) ?? []));
  // Each held item is drawn, two of one item included: they are given by their rows, not by actor and item.
  await placeInGraph(mcl, locator, graphId, { held: held.filter((row) => !shownHeld.has(String(row.id))), transformations });
  if (empty && (await graphNodes(mcl, locator, graphId)).length) await arrangeGraph(mcl, locator, graphId);
}

/**
 * The held items and transformations of the actor or route of a graph that it does not draw, and for a route the
 * actors of its stops and what its flows touch there; none for a graph of the network.
 */
export async function lackingContent(mcl: MclAccess, locator: string, graphId: string): Promise<string[]> {
  const routeId = await graphRouteOf(mcl, locator, graphId);
  const holder = routeId ?? await graphActorOf(mcl, locator, graphId);
  if (!holder) return [];
  const drawn = new Set((await graphNodes(mcl, locator, graphId)).flatMap((node) => [refId(node.held_item), refId(node.transformation), refId(node.actor)]));
  const rows = await Promise.all(["scflow.held_item", "scflow.transformation"].map((schema) => run(mcl, locator, { kind: "query", schema, filters: { holder } }))) as Row[][];
  // A transformation drawn as edges needs no node.
  const drawnAsEdges = edgeDrawn(await rowsOf(mcl, locator, "scflow.transformation_line"), await nodeTransformations(mcl, locator, graphId));
  const wanted = rows.flat().map((row) => String(row.id)).filter((id) => !drawnAsEdges.has(id));
  if (routeId) {
    const flows = await run(mcl, locator, { kind: "query", schema: "scflow.flow" });
    const stops = await routeStopActors(mcl, locator, routeId);
    const held = await run(mcl, locator, { kind: "query", schema: "scflow.held_item" });
    const atStops = new Set(held.filter((row) => stops.includes(refId(row.holder) ?? "")).map((row) => String(row.id)));
    const touched = flows.filter((flow) => refId(flow.route) === routeId).flatMap((flow) => [refId(flow.from_held_item), refId(flow.to_held_item)]);
    wanted.push(...stops, ...touched.filter((id): id is string => !!id && atStops.has(id)));
  }
  return [...new Set(wanted)].filter((id) => !drawn.has(id));
}

/** Where a new lane goes: right of the lanes of a graph, or below them when they are horizontal. */
async function freeCorner(mcl: MclAccess, locator: string, graphId: string): Promise<{ x: number; y: number }> {
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  if (!lanes.length) return { x: 0, y: 0 };
  if (await laneOrientationOf(mcl, locator, graphId) === "horizontal") {
    return { x: Math.min(...lanes.map((lane) => Number(lane.x))), y: Math.max(...lanes.map((lane) => Number(lane.y) + Number(lane.height))) + LANE_GAP };
  }
  return { x: Math.max(...lanes.map((lane) => Number(lane.x) + Number(lane.width))) + LANE_GAP, y: Math.min(...lanes.map((lane) => Number(lane.y))) };
}

/**
 * Removes entities from a graph: the nodes of the actors with their content, of
 * the held items and transformations, and the lanes of the scopes with the nodes
 * drawn in them. The edges follow their nodes. Returns how many nodes went.
 */
export async function hideEntities(mcl: MclAccess, locator: string, graphId: string, entities: ContentEntities): Promise<number> {
  const before = await graphNodes(mcl, locator, graphId);
  const held = await rowsOf(mcl, locator, "scflow.held_item");
  const items = await Promise.all((entities.items ?? []).map(async (target) => ({ target, id: await heldIdOf(mcl, locator, held, target) })));
  const heldIds = new Set(items.flatMap(({ target, id }) => (target.occurrence === undefined ? [id] : [])));
  // An occurrence counts among the nodes as they are before anything is removed.
  const occurrences = new Set(items.flatMap(({ target, id }) => {
    const node = target.occurrence === undefined ? undefined : before.filter((entry) => refId(entry.held_item) === id)[target.occurrence - 1];
    return node ? [String(node.id)] : [];
  }));
  const actorIds = new Set(entities.actors ?? []);
  const transformationIds = new Set(entities.transformations ?? []);
  const transformations = await rowsOf(mcl, locator, "scflow.transformation");
  const contentOf = (node: Row) => refId(held.find((row) => row.id === refId(node.held_item))?.holder)
    ?? refId(transformations.find((row) => row.id === refId(node.transformation))?.holder);
  const doomed = before.filter((node) => actorIds.has(refId(node.actor) ?? "")
    || heldIds.has(refId(node.held_item) ?? "")
    || occurrences.has(String(node.id))
    || transformationIds.has(refId(node.transformation) ?? "")
    || actorIds.has(contentOf(node) ?? ""));
  await removeNodes(mcl, locator, graphId, doomed.map((node) => String(node.id)));
  if (entities.scopes?.length) {
    const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
    await removeLanes(mcl, locator, lanes.filter((lane) => entities.scopes!.includes(refId(lane.scope) ?? "")).map((lane) => String(lane.id)));
  }
  return before.length - (await graphNodes(mcl, locator, graphId)).length;
}

const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;

/**
 * Closes actors on a graph, or shows their content again; an actor the graph lacks is shown first. A closed actor
 * loses the nodes of what it holds and takes no new one. Showing its content draws its transformations and every item
 * it holds: the ones its flows and transformation lines use, and the ones it was given. The box and the
 * plain node share their centre. The model is unchanged. Returns how many nodes went or came.
 *
 * Closing gives back the room opening took: the places are those from before, as long as nothing on the graph was
 * moved, added or removed since the last of these gestures. They are remembered in memory only.
 */
export async function setActorContent(mcl: MclAccess, locator: string, graphId: string, actorIds: readonly string[], shown: boolean): Promise<number> {
  if ((await productItemsOf(mcl, locator, graphId)).length) return setProductContent(mcl, locator, graphId, actorIds, shown);
  const key = `${locator}\n${graphId}`;
  const current = await geometryOf(mcl, locator, graphId);
  const known = openings.get(key);
  const opening = known && sameGeometry(known.after, current) ? known : undefined;
  if (shown) {
    const changed = await toggleContent(mcl, locator, graphId, actorIds, true);
    const next = opening ?? { before: current, after: current, order: [] };
    next.order = [...next.order.filter((id) => !actorIds.includes(id)), ...new Set(actorIds)];
    next.after = await geometryOf(mcl, locator, graphId);
    openings.set(key, next);
    return changed;
  }
  const changed = await toggleContent(mcl, locator, graphId, actorIds, false);
  openings.delete(key);
  if (!opening || !actorIds.every((id) => opening.order.includes(id))) return changed;
  const open = opening.order.filter((id) => !actorIds.includes(id));
  // Those still open are closed too, the places go back to what they were, and they are opened again from there.
  if (open.length) await toggleContent(mcl, locator, graphId, open, false);
  await restoreGeometry(mcl, locator, graphId, opening.before);
  if (open.length) {
    await toggleContent(mcl, locator, graphId, open, true);
    openings.set(key, { before: opening.before, after: await geometryOf(mcl, locator, graphId), order: open });
  }
  return changed;
}

/** Where everything stands on a graph: its lanes by their id, its nodes by what they draw. */
type Geometry = Map<string, Record<string, number>>;
interface Opening { before: Geometry; after: Geometry; order: string[] }

/** By document and graph: every action gets a model access of its own. */
const openings = new Map<string, Opening>();

/** A node is named by what it draws: closing and opening again give it another record. */
const drawnBy = (node: Row) => `${String(node.kind ?? "actor")}:${refId(node.held_item) ?? refId(node.transformation) ?? refId(node.actor) ?? String(node.id)}`;

async function geometryOf(mcl: MclAccess, locator: string, graphId: string): Promise<Geometry> {
  const [nodes, lanes] = await Promise.all([graphNodes(mcl, locator, graphId), run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } })]);
  return new Map([
    ...nodes.map((node) => [drawnBy(node), { x: Number(node.x ?? 0), y: Number(node.y ?? 0) }] as [string, Record<string, number>]),
    ...lanes.map((lane) => [`lane:${String(lane.id)}`, { x: Number(lane.x ?? 0), y: Number(lane.y ?? 0), width: Number(lane.width ?? 0), height: Number(lane.height ?? 0) }] as [string, Record<string, number>]),
  ]);
}

const sameGeometry = (a: Geometry, b: Geometry) => a.size === b.size
  && [...a].every(([key, at]) => Object.entries(at).every(([side, value]) => b.get(key)?.[side] === value));

async function restoreGeometry(mcl: MclAccess, locator: string, graphId: string, geometry: Geometry): Promise<void> {
  for (const lane of await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } })) {
    const to = geometry.get(`lane:${String(lane.id)}`);
    if (to) await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: String(lane.id) }, input: to });
  }
  for (const node of await graphNodes(mcl, locator, graphId)) {
    const to = geometry.get(drawnBy(node));
    if (to) await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(node.id) }, input: to });
  }
}

async function toggleContent(mcl: MclAccess, locator: string, graphId: string, actorIds: readonly string[], shown: boolean): Promise<number> {
  const added = new Set(await showEntities(mcl, locator, graphId, { actors: [...actorIds] }));
  const [held, transformations] = await Promise.all([rowsOf(mcl, locator, "scflow.held_item"), rowsOf(mcl, locator, "scflow.transformation")]);
  const snapGrid = await graphGridOf(mcl, locator, graphId);
  let changed = 0;
  for (const actorId of new Set(actorIds)) {
    const nodes = await graphNodes(mcl, locator, graphId);
    const root = nodes.find((node) => refId(node.actor) === actorId);
    if (!root) throw new Error("this graph cannot draw this actor");
    const ownHeld = held.filter((row) => refId(row.holder) === actorId);
    const ownTransformations = transformations.filter((row) => refId(row.holder) === actorId);
    const heldIds = new Set(ownHeld.map((row) => String(row.id))), transformationIds = new Set(ownTransformations.map((row) => String(row.id)));
    const content = nodes.filter((node) => heldIds.has(refId(node.held_item) ?? "") || transformationIds.has(refId(node.transformation) ?? ""));
    const move = (at: { x: number; y: number }) => run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: root.id }, input: { closed: !shown, ...snapPoint(at, snapGrid) } });
    const at = { x: Number(root.x), y: Number(root.y) };
    if (!shown) {
      // The plain node stays where its box was.
      await move(content.length ? { x: middle(content.map((node) => Number(node.x))), y: middle(content.map((node) => Number(node.y))) } : at);
      await removeNodes(mcl, locator, graphId, content.map((node) => String(node.id)));
      changed += content.length;
      continue;
    }
    await move(at);
    // An actor this call added drew only what its flows use: its box is laid out again with all it holds.
    const partial = added.has(String(root.id)) ? content.map((node) => String(node.id)) : [];
    if (partial.length) await removeNodes(mcl, locator, graphId, partial);
    // The box grows around the place of the plain node.
    await placeInGraph(mcl, locator, graphId, { held: ownHeld, transformations: ownTransformations, open: [actorId], centred: content.length ? [] : [actorId] });
    changed += (await graphNodes(mcl, locator, graphId)).length - nodes.length + partial.length;
  }
  return changed;
}

/**
 * The same on the graph of a product, whose nodes are computed: a record there only says that an actor is closed.
 * Returns how many actors changed.
 */
async function setProductContent(mcl: MclAccess, locator: string, graphId: string, actorIds: readonly string[], shown: boolean): Promise<number> {
  const records = await graphNodes(mcl, locator, graphId);
  let changed = 0;
  for (const actorId of new Set(actorIds)) {
    const record = records.find((node) => refId(node.actor) === actorId);
    if (shown === !record) continue;
    if (record) await removeNodes(mcl, locator, graphId, [String(record.id)]);
    else await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: { graph: graphId, kind: "actor", actor: actorId, closed: true } });
    changed += 1;
  }
  return changed;
}

/** The node record a target names in a graph, shown first when it is not there. */
export async function ensureNodeRecord(mcl: MclAccess, locator: string, graphId: string, named: NodeTarget): Promise<Row> {
  // A held item of a route is named by its route and item.
  const target = named.route && named.item ? { ...named, actor: named.route } : named;
  const forms = [target.actor && !target.item, target.actor && target.item, target.transformation && !target.actor && !target.item].filter(Boolean);
  if (forms.length !== 1 || (target.item && !target.actor) || (target.transformation && target.actor)) {
    throw new Error("name the node by one of: actor; actor and item (a held item); transformation");
  }
  const find = async (): Promise<Row[]> => {
    const nodes = await graphNodes(mcl, locator, graphId);
    if (target.transformation) return nodes.filter((node) => refId(node.transformation) === target.transformation);
    if (!target.item) return nodes.filter((node) => refId(node.actor) === target.actor);
    const heldId = await heldIdOf(mcl, locator, await rowsOf(mcl, locator, "scflow.held_item"), { actor: target.actor!, item: target.item });
    return nodes.filter((node) => refId(node.held_item) === heldId);
  };
  let found = await find();
  if (!found.length) {
    await showEntities(mcl, locator, graphId, target.transformation ? { transformations: [target.transformation] }
      : target.item ? { items: [{ actor: target.actor!, item: target.item }] } : { actors: [target.actor!] });
    found = await find();
  }
  const node = found[(target.occurrence ?? 1) - 1];
  if (!node) throw new Error("this graph cannot draw this node, or it has fewer occurrences");
  return node;
}
