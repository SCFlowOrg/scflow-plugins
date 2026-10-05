# Geographic data view: `map` engine plugin

## Goal

A new kind of view, `"type": "map"`, usable from any `ui.json` just like `table` and `graph`. It is independent of MCL and `core`: it receives points and lines through data sources and emits events. Linking it to MCL datasets comes later, the same way `core-plugin:tableRows` feeds tables.

```text
ui.json view { type: "map", config }        plugin "map" (engine)
  markers: { ref: "plugin:binding" }  ───>  resolves sources, renders the map,
  lines:   { ref: "plugin:binding" }        emits moveEvent / createEvent / selectEvent
                                            ───> the declaring plugin's handlers
```

## What the shell already offers (checked)

- `ctx.views.registerEngine({ id, Component, captureState, restoreState, cleanup })`: any plugin can add a view type; views declare `dependsOn` on the plugin providing it.
- The engine gets `config` (raw: the shell only resolves selectors for its own `table`/`graph`), `context` (`tabId`, `params`, `viewId`, `pluginId`) and `bindings` to resolve `{ ref }` itself.
- `ctx.ui.define` already has a `ValueSource` pattern (used by `graphNodes`/`graphEdges`) to reuse for markers and lines.

## The view as declared

```json
{
  "id": "stops", "type": "map", "document": "...",
  "config": {
    "provider": { "id": "osm" },
    "center": [48.85, 2.35], "zoom": 11,
    "markers": { "ref": "my-plugin:stops" },
    "lines":   { "ref": "my-plugin:routes" },
    "editable": true,
    "moveEvent": "my-plugin/stop.move",
    "createEvent": "my-plugin/stop.create",
    "selectEvent": "my-plugin/stop.select"
  }
}
```

Data shapes (owned by the engine, plain JSON):
- marker: `{ id, lat, lng, label?, icon?, color? }`
- line: `{ id, points: [[lat, lng], ...], label?, color?, width? }`

Events (payloads follow the table conventions):
- `moveEvent` `{ rowId, lat, lng }` when a marker is dragged and dropped
- `createEvent` `{ values: { lat, lng } }` on a click in create mode
- `selectEvent` `{ rowId }` / `{ rowIds }`
- Line editing (moving a vertex): `lineEditEvent` `{ rowId, points }`; second step if it gets too large.

Undo/redo comes for free: events go through the shell transaction around handlers, exactly like the table.

## Configurable map providers

`provider` picks an adapter behind one small interface (`mount`, `setMarkers`, `setLines`, `setView`, `on(event)`, `destroy`):
- `osm` (default): Leaflet, free, no key. `provider.tiles` accepts any tile URL template (OSM, IGN, local tiles) plus attribution.
- `google`: Google Maps JavaScript API, loaded on demand. It needs a key; Lovable can provide one through its Google Maps connection. It only works on Lovable domains unless you bring your own key. Implemented in a second step.
- Other adapters (MapLibre vector tiles) can be added without touching views.

## Steps

1. `packages/map-core/`: pure, testable logic. Shapes and validation for markers and lines, config normalisation (defaults, provider resolution), bounds computation (`fitBounds` when no center), event payload builders. `bun test`.
2. `plugins/map/`: registers the `map` engine. It resolves `{ ref }` sources through `bindings` with live updates, renders through the Leaflet adapter (Leaflet bundled in this plugin only, CSS injected once), handles drag/create/select, and saves center and zoom per tab (`captureState`/`restoreState`).
3. `plugins/map-sample/`: a slice-based demo (no MCL). A document type with a few stops and one route, plus handlers for move, create and select, to check the whole flow in the browser, including undo/redo.
4. Documentation: a `docs` section in `PLUGIN-STRUCTURE.md` (or `plugins/map/README.md`) describing the config, the shapes and the events. Rules recorded in `AGENTS.md`.
5. Later, separate plan: the `google` adapter, and a `core-plugin:mapMarkers` source that maps a schema's properties (lat/lng names given in config) to markers, just like `tableRows`.

## Technical details

- React is not bundled (host bridge, `setReact(ctx.react)`). Leaflet is plain DOM, mounted in a `ref`, with no `react-leaflet`.
- Leaflet's default marker images are bundled as data URLs, so no asset path issues in the `dist/` deploy.
- Tiles load from the network; the sandbox browser check needs outside access (available).
- To confirm during step 2: how `bindings` exposes `ValueSource` subscriptions for custom keys (the plan assumes a `ctx.ui.define({ ... })` key such as `values` or `payloads`; otherwise the engine reads `components`/`payloads` refs).
