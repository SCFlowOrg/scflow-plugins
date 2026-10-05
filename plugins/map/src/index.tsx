/**
 * map — the `"type": "map"` view engine, usable from any ui.json like
 * `table` and `graph`. Independent of MCL: markers and lines come from
 * data sources, gestures leave as events. See plugins/map/README.md.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import type { MapViewState } from "map-core";
import leafletCss from "leaflet/dist/leaflet.css" with { type: "text" };
import { setReact } from "../../_runtime/react";
import { captureState, createMapView, viewStates } from "./MapView";

const EXTRA_CSS = `
.map-engine-marker span{display:block;width:18px;height:18px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.map-engine-create{width:30px;height:30px;font-size:18px;line-height:1;border:2px solid rgba(0,0,0,.2);border-radius:4px;background:#fff;cursor:pointer}
.map-engine-create.active{background:#2563eb;color:#fff}
.map-engine{position:relative;isolation:isolate;z-index:0}
.map-engine .leaflet-container{font:inherit}
`;

function injectCss() {
  // Reuse the tag across hot reloads but always refresh its content.
  let style = document.getElementById("map-engine-css") as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = "map-engine-css";
    document.head.appendChild(style);
  }
  style.textContent = leafletCss + EXTRA_CSS;
}

const plugin: PluginDefinition = {
  id: "map",
  name: "Map view",
  version: "0.1.0",
  description: "Geographic view engine (\"type\": \"map\"): markers and lines on configurable tiles.",

  async setup(ctx: PluginContext) {
    setReact(ctx.react);
    injectCss();
    await ctx.ui.load("ui.json");
    ctx.views.registerEngine<unknown, MapViewState>({
      id: "map",
      Component: createMapView(ctx),
      captureState,
      restoreState: (tabId, state) => {
        viewStates.set(tabId, state);
      },
      cleanup: (tabId) => {
        viewStates.delete(tabId);
      },
    });
  },
};

export default plugin;
