/**
 * The property form of an edge holds its geometry in the graph: its look is
 * edited on its type or its tags. It reads the projected edge, so it shows an
 * edge without a record, and the first edit creates the record. The bend and the
 * curve are set by their handle only.
 */
import type { PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { edgeTargetOf, executeModelAction, type GraphEdgeView } from "scflow-graph-core";
import { ADVANCED_KEY, type Fold } from "./panelFold";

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
  /** Whether the advanced fields are shown. */
  fold: Fold;
}

/** Fields a user can empty: emptying one writes the value that means "not set". */
const NOT_SET: Row = { parallel_index: -1, gap: 0, font_size: 0, layout_levels: 1 };

/** The values of the form for one edge. */
export function geometryValues(edge: GraphEdgeView): Row {
  return {
    id: edge.id,
    routing: edge.routing,
    taxi_direction: edge.taxiDirection ?? "auto",
    parallel_index: edge.parallelIndex ?? "",
    gap: edge.gap ?? "",
    label_placement: edge.labelPlacement ?? "center",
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
      subscribe: (listener: () => void) => {
        const offs = [deps.subscribe(listener), deps.fold.subscribe(listener)];
        return () => offs.forEach((off) => off());
      },
      get: (context: unknown) => {
        const c = context as { selection?: Selection; context?: { selection?: Selection } } | undefined;
        const open = deps.fold.isOpen("edge");
        const next = viewsOf(c?.selection ?? c?.context?.selection).views.map((view) => ({ ...geometryValues(view), ...(open ? { [ADVANCED_KEY]: true } : {}) }));
        const key = JSON.stringify(next);
        if (memo?.key !== key) memo = { key, value: next };
        return memo.value;
      },
    },
  };

  ctx.registerHandler<Row & { key?: string; value?: unknown }>("scflow/edgeGeometry.set", async ({ payload }) => {
    if (payload.key === ADVANCED_KEY) return deps.fold.set("edge", payload.value === true);
    const selection = (ctx.selection.currentAll.get() as Selection[]).find((e) => e.kind === EDGE_GEOMETRY_SELECTION);
    const { docId, views } = viewsOf(selection);
    const field = payload.key;
    if (!docId || !field || !views.length || core.isReadOnly(docId)) return;
    const graphId = await deps.graphOf(docId, selection!.context);
    if (!graphId) return;
    const empty = payload.value === "" || payload.value === null || payload.value === undefined;
    if (empty && !(field in NOT_SET)) return;
    const input = { [field]: empty ? NOT_SET[field] : payload.value };
    for (const view of views) await executeModelAction(core.mcl, core.locatorOf(docId), "graph/shape_edge", { graph: graphId, ...edgeTargetOf(view), ...input });
    await deps.refresh(docId);
  });

  return { values };
}
