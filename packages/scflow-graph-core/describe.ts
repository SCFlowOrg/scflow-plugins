/**
 * What a graph shows, for someone who cannot see it: its reading settings, its
 * lanes, nodes and edges, each with the business key the graph actions take,
 * from the same projection as the graph. Entities are named by their reference,
 * the others given by their id.
 */
import type { MclAccess } from "@scfloworg/core";
import { namedReferences, nameScopesOf } from "names-core";
import { graphDomains, projectShown } from "./domains";
import { type GraphEdgeView } from "./edges";
import { graphActorOf, graphRouteOf } from "./context";
import { graphGridOf } from "./grid";
import { projectLanes, refId, type GraphNodeView } from "./index";
import { runRecords as run } from "./modelActions";
import { SCFLOW_MODULE } from "./scflowModule";
import { edgeTargetOf, nodeTargetOf } from "./targets";
import { withoutJunctions } from "./transformations";

type Row = Record<string, unknown>;

export interface GraphDescription {
  graph: Row;
  lanes: Row[];
  nodes: Row[];
  edges: Row[];
}

/**
 * The index of each value among the groups of close values, in order: two values
 * closer than `gap` to the first of a group are in the same column or row.
 */
function ranks(values: number[], gap: number): (value: number) => number {
  const starts: number[] = [];
  for (const value of [...values].sort((a, b) => a - b)) {
    if (!starts.length || value - starts[starts.length - 1]! > gap) starts.push(value);
  }
  return (value) => starts.filter((start) => start <= value).length - 1;
}

/** The nodes and edges a graph draws, as `projectNodes` and `projectEdges` give them. */
export async function describeGraph(mcl: MclAccess, locator: string, graphId: string): Promise<GraphDescription> {
  // Labels are in the first language of the document; a name without it falls back to another.
  const [dataset] = await run(mcl, locator, { kind: "query", schema: "dataset" });
  const language = Array.isArray(dataset?.languages) && dataset.languages.length ? String(dataset.languages[0]) : "en";
  const scopes = nameScopesOf([SCFLOW_MODULE as never]);
  const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
  if (!graph) throw new Error("there is no such graph");
  const drawing = await projectShown(mcl, locator, graphId, language);
  // A junction is a point of the drawing: the description links what it joins.
  const { nodes, edges } = withoutJunctions(drawing.nodes, drawing.edges);
  const references = await namedReferences(mcl, locator, scopes);
  const named = (id: string) => references.get(id)?.reference ?? id;
  const namedKey = (key: object) => Object.fromEntries(Object.entries(key).map(([name, value]) => [name, typeof value === "string" ? named(value) : value]));

  const rightToLeft = graph.orientation === "right-to-left";
  const roots = nodes.filter((node) => !node.parentId);
  const columnOf = ranks(roots.map((node) => (rightToLeft ? -node.x : node.x)), 60);
  const rowOf = ranks(roots.map((node) => node.y), 40);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const keyOfNode = (node: GraphNodeView) => namedKey(nodeTargetOf(node, nodes) ?? {});
  const laneViews = await projectLanes(mcl, locator, graphId, language);
  const scopeOfLane = new Map(laneViews.map((lane) => [lane.id, lane.scopeId]));

  const grid = await graphGridOf(mcl, locator, graphId);
  const actorId = await graphActorOf(mcl, locator, graphId);
  const routeId = await graphRouteOf(mcl, locator, graphId);
  const others = (await run(mcl, locator, { kind: "query", schema: "graph.flow_graph" })).filter((row) => row.id !== graphId);
  const nameOf = (row: Row) => (typeof row.name === "object" && row.name ? (row.name as Record<string, string>)[language] ?? Object.values(row.name as Record<string, string>)[0] : row.name);
  return {
    graph: {
      id: graphId, name: nameOf(graph), orientation: graph.orientation, lane_orientation: graph.lane_orientation,
      main_domain: graph.main_domain || "all", flow_labels: graph.flow_labels, route_labels: graph.route_labels, route_icons: graph.route_icons !== false,
      domains: await graphDomains(mcl, locator, graphId),
      grid: grid.enabled, ...(actorId ? { actor: named(actorId) } : {}), ...(routeId ? { route: named(routeId) } : {}),
      ...(others.length ? { other_graphs: others.map((row) => ({ id: row.id, name: nameOf(row) })) } : {}),
    },
    lanes: laneViews.map((lane) => ({
      scope: lane.scopeId ? named(lane.scopeId) : lane.title, ...(lane.group ? { group: lane.group } : {}),
      color: lane.color, x: lane.x, y: lane.y, width: lane.width, height: lane.height,
    })),
    nodes: nodes.map((node) => {
      const parent = node.parentId ? byId.get(node.parentId) : undefined;
      const scope = node.laneId ? scopeOfLane.get(node.laneId) : undefined;
      return {
        key: keyOfNode(node), label: node.label, ...(node.outline ? { outline: true } : {}),
        ...(parent ? { inside: keyOfNode(parent) } : { cell: { column: columnOf(rightToLeft ? -node.x : node.x), row: rowOf(node.y) } }),
        ...(scope ? { lane: named(scope) } : {}),
        position: { x: node.x, y: node.y },
        ...(node.width ? { width: node.width } : {}), ...(node.height ? { height: node.height } : {}),
      };
    }),
    edges: edges.map((edge: GraphEdgeView) => {
      const from = byId.get(edge.source), to = byId.get(edge.target);
      return {
        kind: edge.kind, key: namedKey(edgeTargetOf(edge)), label: edge.label,
        ...(edge.transformationId ? { transformation: named(edge.transformationId) } : {}),
        from: from ? keyOfNode(from) : undefined, to: to ? keyOfNode(to) : undefined,
        ...(edge.memberFlowIds?.length ? { flows: edge.memberFlowIds } : {}),
        ...(edge.bidirectional ? { bidirectional: true } : {}),
        ...(edge.missingRoute ? { missing_route: true } : {}),
        layout_depth: edge.depth,
        ...(edge.color ? { color: edge.color } : {}), line_style: edge.lineStyle,
        ...(edge.outlineColor ? { outline_color: edge.outlineColor } : {}),
        ...(edge.correction !== "normal" ? { layout_correction: edge.correction, layout_levels: edge.levels } : {}),
        ...(edge.labelContent ? { label_content: edge.labelContent } : {}),
        ...(edge.icon ? { icon: edge.icon } : {}),
        ...(edge.routeIcon ? { route_icon: edge.routeIcon } : {}),
        ...(edge.recordId ? { shaped: true } : {}),
      };
    }),
  };
}
