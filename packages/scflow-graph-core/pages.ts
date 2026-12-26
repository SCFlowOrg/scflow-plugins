/**
 * The commands that go with the graph of an actor, and the refusals of the gestures it does not take. Nothing here
 * opens a tab or creates a graph by itself: the graph of an actor opens only on the command "Open".
 */
import type { MclAccess } from "@scfloworg/core";
import { runRecords as run } from "./modelActions";
import { refId } from "./index";

/** The message of a gesture that would create an actor or a scope on the graph of an actor. */
export const ACTOR_GRAPH_REFUSAL = "The graph of an actor shows its inside: add actors and scopes on a graph of the network";

export const ROUTE_GRAPH_REFUSAL = "The graph of a route shows its inside: actors, scopes and routes are changed on a graph of the network";

/** The view key of the first graph of a route, when it has one. */
export async function viewKeyOfRoute(mcl: MclAccess, locator: string, routeId: string): Promise<string | undefined> {
  const graphs = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph" });
  const found = graphs.find((graph) => refId(graph.route) === routeId && typeof graph.view_key === "string" && graph.view_key);
  return found ? String(found.view_key) : undefined;
}

/** The view key of the first graph of an actor, when it has one: opening a graph that exists gives it the focus. */
export async function viewKeyOfActor(mcl: MclAccess, locator: string, actorId: string): Promise<string | undefined> {
  const graphs = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph" });
  const found = graphs.find((graph) => refId(graph.actor) === actorId && typeof graph.view_key === "string" && graph.view_key);
  return found ? String(found.view_key) : undefined;
}

