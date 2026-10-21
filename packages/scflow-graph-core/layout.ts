import { graphlib, layout } from "@dagrejs/dagre";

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