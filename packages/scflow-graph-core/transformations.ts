/**
 * How a graph draws a transformation: as edges between the held items it consumes and produces when it has both and
 * a single one on either side, else as a node; a graph may show any of them as a node (`graph_node.as_node`).
 */
import type { MclAccess } from "@scfloworg/core";
import { graphGridOf, snapPoint } from "./grid";
import { optionalGraphRows, refId } from "./index";
import { runRecords as run } from "./modelActions";

type Row = Record<string, unknown>;

export const junctionViewId = (transformationId: string) => `junction~${transformationId}`;

/** The transformations a graph shows as a node whatever their lines. */
export async function nodeTransformations(mcl: MclAccess, locator: string, graphId: string): Promise<Set<string>> {
  const rows = await optionalGraphRows(mcl, locator, "graph.graph_node");
  return new Set(rows.filter((row) => refId(row.graph) === graphId && row.as_node === true).flatMap((row) => refId(row.transformation) ?? []));
}

/**
 * Shows a transformation as a node in one graph whatever its lines, or as they give it again. A node that appears
 * takes its place between the items it joins.
 */
export async function setTransformationNode(mcl: MclAccess, locator: string, graphId: string, transformationId: string, asNode: boolean): Promise<void> {
  const [nodes, lines] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" }),
  ]);
  const record = nodes.find((node) => refId(node.transformation) === transformationId);
  const own = new Set(lines.filter((line) => refId(line.transformation) === transformationId).map((line) => refId(line.held_item)));
  const around = nodes.filter((node) => own.has(refId(node.held_item)));
  const mean = (axis: "x" | "y") => around.reduce((sum, node) => sum + Number(node[axis] ?? 0), 0) / around.length;
  // Only a node that was edges moves: one already drawn keeps its place.
  const appears = asNode && around.length > 0 && (!record || edgeDrawn(lines, record.as_node === true ? new Set([transformationId]) : new Set()).has(transformationId));
  const place = appears ? snapPoint({ x: mean("x"), y: mean("y") }, await graphGridOf(mcl, locator, graphId)) : {};
  if (record) {
    await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(record.id) }, input: { as_node: asNode, ...place } });
  } else if (asNode || !edgeDrawn(lines).has(transformationId)) {
    await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: { graph: graphId, kind: "transformation", transformation: transformationId, as_node: asNode, ...place } });
  }
}

/** The transformations edges can draw, each with whether this graph shows it as a node all the same. */
export async function transformationDisplays(mcl: MclAccess, locator: string, graphId: string): Promise<Map<string, boolean>> {
  const lines = await run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" });
  const asNode = await nodeTransformations(mcl, locator, graphId);
  return new Map([...edgeDrawn(lines)].map((id) => [id, asNode.has(id)]));
}

/** The transformations among those of `lines` that are drawn as edges. */
export function edgeDrawn(lines: readonly Row[], asNode: ReadonlySet<string> = new Set()): Set<string> {
  const sides = new Map<string, [number, number]>();
  for (const line of lines) {
    const id = refId(line.transformation) ?? "";
    const counts = sides.get(id) ?? [0, 0];
    counts[line.role === "produced" ? 1 : 0] += 1;
    sides.set(id, counts);
  }
  return new Set([...sides].filter(([id, [consumed, produced]]) => !asNode.has(id) && consumed > 0 && produced > 0 && (consumed === 1 || produced === 1)).map(([id]) => id));
}

/**
 * The links the lines give a placement, between held items and transformation nodes: a transformation drawn as edges
 * links what it consumes straight to what it produces.
 */
export function lineLinks(lines: readonly Row[], drawn: ReadonlySet<string>): Array<{ source: string; target: string }> {
  return lines.flatMap((line) => {
    const item = refId(line.held_item) ?? "", transformation = refId(line.transformation) ?? "";
    if (!drawn.has(transformation)) {
      return [line.role === "produced" ? { source: transformation, target: item } : { source: item, target: transformation }];
    }
    if (line.role === "produced") return [];
    return lines.filter((other) => other.role === "produced" && refId(other.transformation) === transformation)
      .map((other) => ({ source: item, target: refId(other.held_item) ?? "" }));
  });
}

interface DrawnNode { id: string; kind: string }
interface DrawnEdge { id: string; source: string; target: string }

/** A drawing without its junctions: the legs through one become direct edges from each input to each output. */
export function withoutJunctions<N extends DrawnNode, E extends DrawnEdge>(nodes: readonly N[], edges: readonly E[]): { nodes: N[]; edges: E[] } {
  const junctions = new Set(nodes.filter((node) => node.kind === "junction").map((node) => node.id));
  const out = edges.filter((edge) => !junctions.has(edge.source) && !junctions.has(edge.target));
  for (const junction of junctions) {
    const outputs = edges.filter((edge) => edge.source === junction);
    for (const input of edges.filter((edge) => edge.target === junction)) {
      for (const output of outputs) out.push({ ...input, id: `${input.id}>${output.id}`, target: output.target });
    }
  }
  return { nodes: nodes.filter((node) => !junctions.has(node.id)), edges: out };
}
