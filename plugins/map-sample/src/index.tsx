/**
 * map-sample — a slice-based demo of the `map` engine (no MCL): a few stops
 * and one route around Paris. Dragging a stop, adding one and selecting one
 * go through handlers, like any other view.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";

interface Stop { id: string; lat: number; lng: number; label: string }
interface State { stops: Stop[]; selectedId: string | null; counter: number }

const INITIAL: State = {
  stops: [
    { id: "s1", lat: 48.8584, lng: 2.2945, label: "Tour Eiffel" },
    { id: "s2", lat: 48.8606, lng: 2.3376, label: "Louvre" },
    { id: "s3", lat: 48.853, lng: 2.3499, label: "Notre-Dame" },
  ],
  selectedId: null,
  counter: 3,
};

const VIEW_ID = "map-sample:stops";
const TAB_ID = "map-sample:stops";

const plugin: PluginDefinition = {
  id: "map-sample",
  name: "Map sample",
  version: "0.1.0",
  description: "Sample map view: stops and a route, editable.",
  dependsOn: ["map"],

  async setup(ctx: PluginContext) {
    const slice = ctx.slice<State>({ ...INITIAL, stops: INITIAL.stops.map((s) => ({ ...s })) });
    const { valueFrom } = ctx.states;

    ctx.ui.define({
      slice: slice as never,
      values: {
        stops: valueFrom(slice, (s: State) => s.stops.map((p) => ({ ...p, color: p.id === s.selectedId ? "#2563eb" : "#dc2626" }))),
        route: valueFrom(slice, (s: State) => [
          { id: "route", label: ctx.i18n.t("route"), points: s.stops.map((p) => [p.lat, p.lng]), color: "#16a34a" },
        ]),
      },
    });
    await ctx.ui.load("ui.json");

    // Undo/redo of the slice through the shell's transactions.
    let snapshot: State | null = null;
    ctx.onTransaction({
      begin: () => { snapshot = slice.get(); },
      commit: () => { snapshot = null; },
      rollback: () => { if (snapshot) slice.set(snapshot); snapshot = null; },
    } as never);

    ctx.registerHandler("map-sample/open", () => {
      ctx.emit("shell/tab.open", { id: TAB_ID, title: ctx.i18n.t("tab"), viewId: VIEW_ID });
    });
    ctx.registerHandler<{ rowId?: string; lat?: number; lng?: number }>("map-sample/stop.move", ({ payload }) => {
      const { rowId, lat, lng } = payload ?? {};
      if (!rowId || typeof lat !== "number" || typeof lng !== "number") return;
      slice.set((s: State) => ({ ...s, stops: s.stops.map((p) => (p.id === rowId ? { ...p, lat, lng } : p)) }));
    });
    ctx.registerHandler<{ values?: { lat?: number; lng?: number } }>("map-sample/stop.create", ({ payload }) => {
      const { lat, lng } = payload?.values ?? {};
      if (typeof lat !== "number" || typeof lng !== "number") return;
      slice.set((s: State) => {
        const n = s.counter + 1;
        return { ...s, counter: n, selectedId: `s${n}`, stops: [...s.stops, { id: `s${n}`, lat, lng, label: `${ctx.i18n.t("stop")} ${n}` }] };
      });
    });
    ctx.registerHandler<{ rowId?: string | null }>("map-sample/stop.select", ({ payload }) => {
      slice.set((s: State) => ({ ...s, selectedId: payload?.rowId ?? null }));
    });
  },
};

export default plugin;
