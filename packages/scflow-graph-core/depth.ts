/**
 * The depth an edge gives to the flow layout. Users never set a number: it is
 * computed from the correction of the edge (geometry), then the role of its
 * domain in the graph (reading), then the direction of its flow type (meaning).
 * For the layout, 1 is the next level, 0 ignores the edge, n > 1 counts as if
 * n - 1 nodes sat in between, and a negative depth is traversed backwards.
 */
export type LayoutCorrection = "normal" | "same-level" | "against" | "longer";
export type FlowTypeDirection = "forward" | "same-level" | "reverse";

export interface DepthInput {
  correction?: LayoutCorrection;
  /** Extra levels of the `longer` correction. */
  levels?: number;
  /** Domain of the edge; `""` or absent when unknown. */
  domain?: string;
  /** Domain that gives the levels in the graph; `""` or absent: every domain does. */
  mainDomain?: string;
  /** Direction of the flow type of the edge, when it has one. */
  direction?: FlowTypeDirection;
}

export function layoutDepth({ correction = "normal", levels = 1, domain, mainDomain, direction }: DepthInput): number {
  if (correction === "same-level") return 0;
  if (correction === "against") return -1;
  if (correction === "longer") return Math.max(1, levels) + 1;
  if (mainDomain && domain && domain !== mainDomain) return 0;
  if (direction === "reverse") return -1;
  if (direction === "same-level") return 0;
  return 1;
}
