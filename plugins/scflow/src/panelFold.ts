/**
 * The fields of a property panel folded until asked: the panel of an actor selected on a graph, and
 * the geometry of an edge. The shell folds a whole section only, and never by default, so a
 * checkbox of the section shows the rest of its fields. The choice is kept while the application runs.
 * A panel on a graph also leaves out the tables of what a graph draws.
 * The panel of a flow has no route field anywhere: a flow is put on a route on a graph.
 */
import type { FormField, PluginContext } from "@app/kernel/plugin-api";

export type FoldedPanel = "actor" | "edge";

export interface Fold {
  isOpen(panel: FoldedPanel): boolean;
  set(panel: FoldedPanel, open: boolean): void;
  subscribe(listener: () => void): () => void;
}

export function createFold(): Fold {
  const open = new Set<FoldedPanel>();
  const listeners = new Set<() => void>();
  return {
    isOpen: (panel) => open.has(panel),
    set(panel, value) {
      if (value === open.has(panel)) return;
      if (value) open.add(panel);
      else open.delete(panel);
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The key of the checkbox, among the values of its section. */
export const DETAILS_KEY = "details";
export const ADVANCED_KEY = "advanced";

const FOLDS = {
  actor: { form: "actor", toggle: DETAILS_KEY, label: "panel.details", visible: ["name", "type", "scope", "tags"] },
  edge: { form: "edge_geometry", toggle: ADVANCED_KEY, label: "panel.advanced", visible: ["routing", "label_placement", "font_size"] },
} as const;

/** What the graph of an actor or of a route draws: their panels on a graph have no table of it. */
const DRAWN = ["held_items", "transformations"];

/** The visible fields, the checkbox, then the folded fields when it is checked. */
export function foldFields(fields: readonly FormField[], panel: FoldedPanel, open: boolean): FormField[] {
  const { toggle, label, visible } = FOLDS[panel];
  const shown = fields.filter((field) => (visible as readonly string[]).includes(field.key));
  const after = Math.max(0, ...shown.map((field) => field.order ?? 0)) + 1;
  const folded = fields.filter((field) => !shown.includes(field) && !(panel === "actor" && DRAWN.includes(field.key))).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return [
    ...shown,
    { key: toggle, type: "boolean", label, order: after },
    ...(open ? folded.map((field, index) => ({ ...field, order: after + 1 + index })) : []),
  ];
}

type Row = Record<string, unknown>;
type Selection = { context?: Row } | undefined;
interface Source {
  subscribe(listener: () => void): () => void;
  get(context: unknown): unknown;
}
type Form = { id: string; fields: unknown; values?: unknown; event?: string };

/** An actor is folded where it is selected on a graph; a table keeps all its fields beside it. */
const onGraph = (context: unknown) => Array.isArray((context as { selection?: Selection } | undefined)?.selection?.context?.["graphNodeIds"]);

/**
 * A copy of a UI manifest whose panels of an actor and of an edge are folded, and the sources it
 * then reads. `selectedRows` gives the rows of the actor form, `sources` the lists already bound.
 */
export function foldPanels<T extends object>(
  ctx: PluginContext,
  ui: T,
  fold: Fold,
  selectedRows: Source,
  sources: Record<string, unknown> = {},
): { ui: T; values: Record<string, Source> } {
  const out = structuredClone(ui) as T & { propertyForms: Form[] };
  const values: Record<string, Source> = {};
  const both = (...subscribers: Array<Source | Fold>) => (listener: () => void) => {
    const offs = subscribers.map((subscriber) => subscriber.subscribe(listener));
    return () => offs.forEach((off) => off());
  };

  for (const panel of ["actor", "edge"] as const) {
    const form = out.propertyForms.find((entry) => entry.id === FOLDS[panel].form);
    if (!form) continue;
    const bound = Array.isArray(form.fields) ? undefined : (sources[(form.fields as { ref: string }).ref] as Source);
    const list = Array.isArray(form.fields) ? (form.fields as FormField[]) : undefined;
    // The shell reads on every render: the same list gives the same result.
    const cache = new WeakMap<readonly FormField[], FormField[][]>();
    const ref = `foldedFields_${form.id}`;
    values[ref] = {
      subscribe: both(fold, ...(bound ? [bound] : [])),
      get: (context) => {
        const all = list ?? (bound!.get(context) as FormField[]);
        if (panel === "actor" && !onGraph(context)) return all;
        let results = cache.get(all);
        if (!results) cache.set(all, (results = [foldFields(all, panel, false), foldFields(all, panel, true)]));
        return results[fold.isOpen(panel) ? 1 : 0];
      },
    };
    form.fields = { ref };
  }

  // A route dropped on a flow, and the menu of its edge, replace the field.
  const flow = out.propertyForms.find((entry) => entry.id === "flow");
  if (flow) flow.fields = (flow.fields as FormField[]).filter((field) => field.key !== "route");

  // A route has no checkbox: on a graph, its panel only leaves out what its graph draws.
  const route = out.propertyForms.find((entry) => entry.id === "route");
  if (route) {
    const all = route.fields as FormField[];
    const undrawn = all.filter((field) => !DRAWN.includes(field.key));
    values["foldedFields_route"] = {
      subscribe: () => () => {},
      get: (context) => ((context as { selection?: Selection } | undefined)?.selection?.context?.["fromGraph"] ? undrawn : all),
    };
    route.fields = { ref: "foldedFields_route" };
  }

  // The checkbox of the actor is a value of its form, and no property of the actor.
  const actor = out.propertyForms.find((entry) => entry.id === FOLDS.actor.form);
  if (actor) {
    let memo: { key: string; rows: Row[] } | undefined;
    values["actorPanelValues"] = {
      subscribe: both(fold, selectedRows),
      get: (context) => {
        const rows = selectedRows.get(context) as Row[];
        if (!fold.isOpen("actor") || !onGraph(context)) return rows;
        const key = JSON.stringify(rows);
        if (memo?.key !== key) memo = { key, rows: rows.map((row) => ({ ...row, [DETAILS_KEY]: true })) };
        return memo.rows;
      },
    };
    actor.values = { ref: "actorPanelValues" };
    actor.event = "scflow/actorPanel.set";
    ctx.registerHandler<Row>("scflow/actorPanel.set", ({ payload }) => {
      if (payload?.["key"] === DETAILS_KEY) fold.set("actor", payload["value"] === true);
      else if (payload) ctx.emit("core-plugin/property.set", payload);
    });
  }
  return { ui: out, values };
}
