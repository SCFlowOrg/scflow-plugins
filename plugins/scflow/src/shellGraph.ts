/**
 * The nodes and edges the shell graph draws, built from the projected views once
 * per refresh and cached, so that a read of the graph returns the same objects.
 */
import type { GraphEdgeView, GraphNodeView } from "scflow-graph-core";

export function toShellNode(n: GraphNodeView) {
  return {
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
    collapsed: n.collapsed,
    payload: { actorId: n.actorId, itemAtActorId: n.itemAtActorId, transformationId: n.transformationId },
  };
}

export function toShellEdge(e: GraphEdgeView) {
  return {
    ...(e.kind === "route_leg" ? { chainId: `route:${e.routeId}` } : {}),
    arrows: e.bidirectional ? ("both" as const) : ("forward" as const),
    id: e.id,
    source: e.source,
    target: e.target,
    kind: e.kind,
    label: e.label || undefined,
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
    taxiTurn: e.taxiTurn,
    curveDistance: e.curveDistance,
    payload: { flowId: e.flowId, flowIds: e.flowIds, routeId: e.routeId, conversionId: e.conversionId, transformationLineId: e.transformationLineId },
  };
}
