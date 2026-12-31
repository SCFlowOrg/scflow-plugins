/**
 * The property form of an edge holds its geometry in the graph, on the tab of what belongs to this
 * graph: its look is edited on its type or its tags. It reads the projected edge, so it shows an
 * edge without a record, and the first edit creates the record. The bend and the
 * curve are set by their handle only. The toolbar of the graph sets the routing of the selected
 * edges, or leaves it automatic.
 */
import type { PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { edgeTargetOf, executeModelAction, geometryWrites, type GeometryInput, type GraphEdgeView } from "scflow-graph-core";

export const EDGE_GEOMETRY_SELECTION = "scflow:edge_geometry";

type Row = Record<string, unknown>;
type Selection = { kind: string; ids: string[]; context?: Row };

export interface EdgeGeometryDeps {
  docOf(source: unknown): string | null;
  keyOf(source: unknown): string;
  edgesOf(key: string): GraphEdgeView[];
  graphOf(docId: string, source: unknown): Promise<string | null>;
  refresh(docId: string): Promise<void>;
  subscribe(listener: () => void): () => void;
  /** Whether the graph of this view keeps a geometry of its edges. */
  shapes(source: unknown): boolean;
}

/** Fields a user can empty: emptying one writes the value that means "not set". */
const NOT_SET: Row = { parallel_index: -1, gap: 0, font_size: 0, layout_levels: 1 };

/** The routing buttons of the graph toolbar. */
const ROUTING_CHOICES = ["straight", "taxi", "curved", "auto"] as const;

/** The button an edge presses: automatic until its shape is written. */
export const routingChoice = (edge: GraphEdgeView): (typeof ROUTING_CHOICES)[number] =>
  (edge.merged ? edge.shaped : edge.recordId && !edge.autoRouting) ? edge.routing : "auto";

/** The values of the form for one edge. */
export function geometryValues(edge: GraphEdgeView): Row {
  return {
    id: edge.id,
    routing: edge.routing,
    taxi_direction: edge.taxiDirection ?? "auto",
    parallel_index: edge.parallelIndex ?? "",
    gap: edge.gap ?? "",
    label_placement: edge.labelPlacement ?? "center",
    label_content: edge.labelContent ?? "graph",
    route_icon: edge.routeIcon ?? "graph",
    font_size: edge.fontSize ?? "",
    layout_correction: edge.correction,
    layout_levels: edge.levels,
  };
}

/** Bindings to merge into the plugin's `ctx.ui.define`, after registering the handler. */
export function registerEdgeGeometry(ctx: PluginContext, core: CorePluginApi, deps: EdgeGeometryDeps) {
  const viewsOf = (selection: Selection | undefined) => {
    const docId = selection?.context ? deps.docOf(selection.context) : null;
    if (!selection || !docId) return { docId: null, views: [] as GraphEdgeView[] };
    const ids = new Set(selection.ids);
    return { docId, views: deps.edgesOf(deps.keyOf(selection.context)).filter((e) => ids.has(e.id)) };
  };

  // Same reference while unchanged, or the shell re-renders forever.
  let memo: { key: string; value: Row[] } | undefined;
  const values = {
    edgeGeometryValues: {
      subscribe: deps.subscribe,
      get: (context: unknown) => {
        const c = context as { selection?: Selection; context?: { selection?: Selection } } | undefined;
        const next = viewsOf(c?.selection ?? c?.context?.selection).views.map(geometryValues);
        const key = JSON.stringify(next);
        if (memo?.key !== key) memo = { key, value: next };
        return memo.value;
      },
    },
  };

  /** Writes a change of geometry on the records of drawn edges. */
  const shape = async (docId: string, graphId: string, views: readonly GraphEdgeView[], input: GeometryInput) => {
    for (const write of views.flatMap((view) => geometryWrites(view, input))) {
      await executeModelAction(core.mcl, core.locatorOf(docId), "graph/shape_edge", { graph: graphId, ...edgeTargetOf(write.edge), ...write.input });
    }
  };

  /** The edges selected in the tab a toolbar stands over. */
  const pickedOf = (context: unknown) => {
    const docId = deps.docOf(context);
    const ids = new Set((ctx.selection.getAll(context as never) as Selection[])
      .filter((entry) => entry.kind === EDGE_GEOMETRY_SELECTION && entry.context?.docId === docId).flatMap((entry) => entry.ids));
    return { docId, views: ids.size && deps.shapes(context) ? deps.edgesOf(deps.keyOf(context)).filter((e) => ids.has(e.id)) : [] };
  };

  /** A routing button: there while an edge is selected, pressed when all of them have its routing. */
  const routingState = (choice: (typeof ROUTING_CHOICES)[number]) => ({
    subscribe: deps.subscribe,
    get: (context: unknown) => {
      const { docId, views } = pickedOf(context);
      if (!docId || !views.length) return { visible: false };
      return { visible: true, checked: views.every((view) => routingChoice(view) === choice), enabled: !core.isReadOnly(docId) };
    },
  });
  const states = Object.fromEntries(ROUTING_CHOICES.map((choice) => [`routing${choice[0]!.toUpperCase()}${choice.slice(1)}State`, routingState(choice)]));

  for (const routing of ROUTING_CHOICES) {
    ctx.registerHandler<Row>(`scflow/graph.edge.routing.${routing}`, async ({ payload }) => {
      const { docId, views } = pickedOf(payload);
      if (!docId || !views.length || core.isReadOnly(docId)) return;
      const graphId = await deps.graphOf(docId, payload);
      if (!graphId) return;
      await shape(docId, graphId, views, { routing });
      await deps.refresh(docId);
    });
  }

  ctx.registerHandler<Row & { key?: string; value?: unknown }>("scflow/edgeGeometry.set", async ({ payload }) => {
    const selection = (ctx.selection.currentAll.get() as Selection[]).find((e) => e.kind === EDGE_GEOMETRY_SELECTION);
    const { docId, views } = viewsOf(selection);
    const field = payload.key;
    if (!docId || !field || !views.length || core.isReadOnly(docId)) return;
    const graphId = await deps.graphOf(docId, selection!.context);
    if (!graphId) return;
    const empty = payload.value === "" || payload.value === null || payload.value === undefined;
    if (empty && !(field in NOT_SET)) return;
    const input = { [field]: empty ? NOT_SET[field] : payload.value };
    await shape(docId, graphId, views, input);
    await deps.refresh(docId);
  });

  return { values, states };
}
