/**
 * The content of a graph: what is shown in it. Showing adds the nodes and lanes
 * of business entities and places them; hiding removes them. Neither changes the
 * business model.
 */
import type { MclAccess } from "@scfloworg/core";
import { graphGridOf, snapPoint } from "./grid";
import { LANE_GAP } from "./placement";
import { addScopeLanes, laneOrientationOf, placeInGraph, placeActors, projectNodes, refId, removeLanes, removeNodes } from "./index";
import { runRecords as run } from "./modelActions";
import { containerOf } from "./hierarchy";
import type { NodeTarget } from "./targets";

type Row = Record<string, unknown>;

export interface HeldTarget {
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
  const found = held.find((row) => refId(row.actor) === target.actor && refId(row.item) === target.item);
  if (!found) throw new Error("this actor does not hold this item: hold it first (scflow/hold_item)");
  return String(found.id);
}

/**
 * Adds entities to a graph and places them; what is there already stays where it
 * is. A held item or a transformation brings its actor. Returns the new nodes.
 */
export async function showEntities(mcl: MclAccess, locator: string, graphId: string, entities: ContentEntities): Promise<string[]> {
  const [actors, held, transformations, scopes] = await Promise.all(["scflow.actor", "scflow.item_at_actor", "scflow.transformation", "scflow.scope"].map((schema) => rowsOf(mcl, locator, schema))) as [Row[], Row[], Row[], Row[]];
  const heldIds = await Promise.all((entities.items ?? []).map((target) => heldIdOf(mcl, locator, held, target)));
  const transformationIds = entities.transformations ?? [];
  const owners = [
    ...(entities.items ?? []).map((target) => target.actor),
    ...transformationIds.flatMap((id) => refId(transformations.find((row) => row.id === id)?.actor) ?? []),
  ];
  const before = await graphNodes(mcl, locator, graphId);
  const shown = new Set(before.flatMap((node) => refId(node.actor) ?? []));
  const wanted = [...new Set([...(entities.actors ?? []), ...owners])].filter((id) => !shown.has(id));
  const containers = containerOf(actors, scopes);
  const parentOf = (id: string) => containers.get(id);
  // An actor whose parent is in the graph goes inside it; the others are placed by their flows.
  const nested = wanted.filter((id) => {
    const parent = parentOf(id);
    return !!parent && (shown.has(parent) || wanted.includes(parent));
  });
  await addScopeLanes(mcl, locator, graphId, entities.scopes ?? [], await freeCorner(mcl, locator, graphId));
  await placeInGraph(mcl, locator, graphId, { actors: wanted.filter((id) => !nested.includes(id)) });
  for (const id of nested) {
    const container = (await projectNodes(mcl, locator, graphId, "en")).find((node) => node.actorId === parentOf(id));
    if (!container) continue;
    const snapped = snapPoint({ x: container.x + 50, y: container.y + 50 }, await graphGridOf(mcl, locator, graphId));
    await placeActors(mcl, locator, graphId, [id], snapped);
  }
  await placeInGraph(mcl, locator, graphId, {
    held: held.filter((row) => heldIds.includes(String(row.id))),
    transformations: transformations.filter((row) => transformationIds.includes(String(row.id))),
  });
  const old = new Set(before.map((node) => String(node.id)));
  return (await graphNodes(mcl, locator, graphId)).map((node) => String(node.id)).filter((id) => !old.has(id));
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
  const held = await rowsOf(mcl, locator, "scflow.item_at_actor");
  const items = await Promise.all((entities.items ?? []).map(async (target) => ({ target, id: await heldIdOf(mcl, locator, held, target) })));
  const heldIds = new Set(items.flatMap(({ target, id }) => (target.occurrence === undefined ? [id] : [])));
  // An occurrence counts among the nodes as they are before anything is removed.
  const occurrences = new Set(items.flatMap(({ target, id }) => {
    const node = target.occurrence === undefined ? undefined : before.filter((entry) => refId(entry.item_at_actor) === id)[target.occurrence - 1];
    return node ? [String(node.id)] : [];
  }));
  const actorIds = new Set(entities.actors ?? []);
  const transformationIds = new Set(entities.transformations ?? []);
  const transformations = await rowsOf(mcl, locator, "scflow.transformation");
  const contentOf = (node: Row) => refId(held.find((row) => row.id === refId(node.item_at_actor))?.actor)
    ?? refId(transformations.find((row) => row.id === refId(node.transformation))?.actor);
  const doomed = before.filter((node) => actorIds.has(refId(node.actor) ?? "")
    || heldIds.has(refId(node.item_at_actor) ?? "")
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

/** The node record a target names in a graph, shown first when it is not there. */
export async function ensureNodeRecord(mcl: MclAccess, locator: string, graphId: string, target: NodeTarget): Promise<Row> {
  const forms = [target.actor && !target.item, target.actor && target.item, target.transformation && !target.actor && !target.item].filter(Boolean);
  if (forms.length !== 1 || (target.item && !target.actor) || (target.transformation && target.actor)) {
    throw new Error("name the node by one of: actor; actor and item (a held item); transformation");
  }
  const find = async (): Promise<Row[]> => {
    const nodes = await graphNodes(mcl, locator, graphId);
    if (target.transformation) return nodes.filter((node) => refId(node.transformation) === target.transformation);
    if (!target.item) return nodes.filter((node) => refId(node.actor) === target.actor);
    const heldId = await heldIdOf(mcl, locator, await rowsOf(mcl, locator, "scflow.item_at_actor"), { actor: target.actor!, item: target.item });
    return nodes.filter((node) => refId(node.item_at_actor) === heldId);
  };
  let found = await find();
  if (!found.length) {
    await showEntities(mcl, locator, graphId, target.transformation ? { transformations: [target.transformation] }
      : target.item ? { items: [{ actor: target.actor!, item: target.item }] } : { actors: [target.actor!] });
    found = await find();
  }
  const node = found[(target.occurrence ?? 1) - 1];
  if (!node) throw new Error("this graph cannot draw this node (content of a nested actor is hidden), or it has fewer occurrences");
  return node;
}
