import { graphlib, layout } from "@dagrejs/dagre";
import type { MclAccess } from "@scfloworg/core";
import { executeModelAction } from "scflow-graph-core/modelActions";

/** Arrange an unlaned graph using rendered node sizes, without changing MCL. */
export function automaticLayout(
  nodes: Array<{ id: string; width: number; height: number }>,
  edges: Array<{ source: string; target: string }>,
) {
  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir: "LR", nodesep: 48, ranksep: 80, marginx: 40, marginy: 40 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const node of nodes) graph.setNode(node.id, { width: node.width, height: node.height });
  for (const edge of edges) {
    if (graph.hasNode(edge.source) && graph.hasNode(edge.target)) graph.setEdge(edge.source, edge.target);
  }
  if (nodes.length === 0) return [];
  layout(graph);
  return nodes.map(({ id }) => {
    const node = graph.node(id);
    return { id, position: { x: node.x, y: node.y } };
  });
}

type Row = Record<string, unknown>;
const DEFAULT_SIZE = { width: 160, height: 60 };
const idOf = (ref: unknown) => String((ref as { id?: unknown } | null)?.id ?? ref ?? "");

/**
 * Arranges the nodes of a graph that sit in no lane, and writes their positions
 * through the action of the module. Returns the nodes it moved.
 */
export async function layoutGraph(
  mcl: MclAccess,
  locator: string,
  graph: string,
  sizes: ReadonlyMap<string, { width: number; height: number }> = new Map(),
): Promise<string[]> {
  const read = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema, filters: { graph } } as never)).after as Row[];
  const nodes = (await read("graph.graph_node")).filter((node) => !node.lane).map((node) => ({ id: String(node.id), ...(sizes.get(String(node.id)) ?? DEFAULT_SIZE) }));
  const edges = (await read("graph.graph_edge")).map((edge) => ({ source: idOf(edge.source), target: idOf(edge.target) }));
  const placed = automaticLayout(nodes, edges);
  for (const { id, position } of placed) await executeModelAction(mcl, locator, "graph/update_graph_node", { id, ...position });
  return placed.map(({ id }) => id);
}
