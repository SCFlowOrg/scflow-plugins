/**
 * The nodes and edges the shell graph draws, built from the projected views once
 * per refresh and cached, so that a read of the graph returns the same objects.
 */
import type { GraphEdgeView, GraphNodeView, TagBox } from "scflow-graph-core";

/** The box of a grouping tag: drawn around its members, it holds nothing of the model. */
export function toShellBox(box: TagBox): ReturnType<typeof toShellNode> {
  return {
    id: box.id,
    label: `#${box.tag}`,
    kind: "tag_box",
    color: box.color,
    position: { x: box.x, y: box.y },
    laneId: box.laneId,
    parentId: box.parentId ?? null,
    payload: {},
    // A box has no look of its own beyond its color.
  } as unknown as ReturnType<typeof toShellNode>;
}

export function toShellNode(n: GraphNodeView) {
  return {
    // A junction is a point of the drawing: the shell places it from what it joins.
    ...(n.kind === "junction" ? { junction: n.junctionEdge ? { edgeId: n.junctionEdge } : {} } : {}),
    id: n.id,
    label: n.label,
    kind: n.kind,
    color: n.style.color,
    shape: n.style.shape,
    icon: n.style.icon ? { name: n.style.icon, variant: n.style.iconVariant } : undefined,
    labelPosition: n.style.labelPosition,
    position: { x: n.x, y: n.y },
    width: n.width,
    height: n.height,
    fontSize: n.fontSize,
    laneId: n.laneId,
    parentId: n.parentId ?? null,
    payload: { actorId: n.actorId, heldItemId: n.heldItemId, transformationId: n.transformationId ?? n.junctionOf },
  };
}

export function toShellEdge(e: GraphEdgeView) {
  return {
    ...(e.kind === "route_leg" && !e.merged ? { chainId: `route:${e.routeId}` } : e.chainId ? { chainId: e.chainId } : {}),
    arrows: e.noArrow ? ("none" as const) : e.bidirectional ? ("both" as const) : ("forward" as const),
    id: e.id,
    source: e.source,
    target: e.target,
    kind: e.kind,
    label: e.label || undefined,
    icon: e.icon ? { name: e.icon, variant: e.iconVariant } : undefined,
    routing: e.routing,
    color: e.color,
    lineStyle: e.lineStyle,
    variant: e.variant,
    width: e.width,
    outlineColor: e.outlineColor,
    gap: e.gap,
    labelPlacement: e.labelPlacement,
    fontSize: e.fontSize,
    parallelIndex: e.parallelIndex,
    taxiDirection: e.taxiDirection,
    taxiTurn: e.chainId && !(e.merged ? e.shaped : e.recordId && !e.autoRouting) ? undefined : e.taxiTurn,
    curveDistance: e.chainId && !(e.merged ? e.shaped : e.recordId && !e.autoRouting) ? undefined : e.curveDistance,
    reconnect: e.reconnect,
    payload: { flowId: e.flowId, flowIds: e.flowIds, routeId: e.routeId, transformationId: e.transformationId, transformationLineId: e.transformationLineId },
  };
}
