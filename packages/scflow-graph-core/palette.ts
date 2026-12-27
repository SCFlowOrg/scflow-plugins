/**
 * What the palettes list for the active graph: what can be used in it, whether or not it is drawn there yet. With no
 * active graph, everything.
 */
export type GraphKind = "network" | "actor" | "route" | "product";

export interface PaletteContext {
  kind: GraphKind;
  /** The flow domains the graph shows. */
  domains: readonly string[];
  /** Graph of an actor or of a route: the domains of its type. */
  actorDomains?: readonly string[];
}

export type PaletteSchema =
  | "actor" | "actor_type" | "item" | "item_type" | "transformation_type" | "flow_type" | "route" | "route_type"
  | "scope" | "scope_type" | "tag_node_style" | "tag_edge_style";

const ABSENT: Record<GraphKind, readonly PaletteSchema[]> = {
  network: [],
  actor: ["actor", "actor_type", "route", "route_type", "scope", "scope_type"],
  route: ["actor", "actor_type", "route", "route_type", "scope", "scope_type"],
  product: ["route", "route_type", "scope", "scope_type"],
};

/** Whether the palettes of a graph have entries of a schema at all. */
export function paletteLists(context: PaletteContext | undefined, schema: PaletteSchema): boolean {
  return !context || !ABSENT[context.kind].includes(schema);
}

/** Whether an entry is listed. What has no domain always is, where its schema is. */
export function paletteShows(context: PaletteContext | undefined, schema: PaletteSchema, domains: readonly string[] | undefined): boolean {
  if (!paletteLists(context, schema)) return false;
  if (!context || !domains?.length) return true;
  if (!domains.some((domain) => context.domains.includes(domain))) return false;
  // An actor holds only items of the domains of its type.
  if ((schema === "item" || schema === "item_type") && context.actorDomains?.length) return domains.some((domain) => context.actorDomains!.includes(domain));
  return true;
}
