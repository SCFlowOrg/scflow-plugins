# `map` view engine

Adds `"type": "map"` to every `ui.json`, like `table` and `graph`. Independent
of MCL: data comes from sources, gestures leave as events. A plugin using it
declares `dependsOn: ["map"]`.

## Declaring a view

```json
{
  "id": "stops",
  "type": "map",
  "config": {
    "provider": "osm",
    "center": [48.85, 2.35],
    "zoom": 12,
    "markers": { "ref": "stops" },
    "lines": { "ref": "route" },
    "editable": true,
    "moveEvent": "my-plugin/stop.move",
    "createEvent": "my-plugin/stop.create",
    "selectEvent": "my-plugin/stop.select"
  }
}
```

- `provider`: `"osm"` (default), `"osm-fr"`, `"topo"`, or
  `{ "tiles": "https://.../{z}/{x}/{y}.png", "attribution": "...", "maxZoom": 19 }`.
- `center` / `zoom`: optional. Without `center` the map fits all data.
- `markers` / `lines`: `{ "ref": "name" }` (a `values` binding of the declaring
  plugin, `ctx.ui.define({ values })`), `{ "from": "slice", "path": "a.b" }`, or
  a literal array.

## Data shapes

- marker: `{ id, lat, lng, label?, color? }`
- line: `{ id, points: [[lat, lng], ...], label?, color?, width? }`

Invalid entries are ignored (see `packages/map-core`).

## Events

Every payload also carries the tab `params` and `context` (`tabId`, `viewId`,
`pluginId`), as tables do. They are emitted with `origin: "ui"`, so each one
opens a transaction.

| Event | Payload | When |
|---|---|---|
| `moveEvent` | `{ rowId, lat, lng }` | a marker is dragged (needs `editable`) |
| `createEvent` | `{ values: { lat, lng } }` | "+" button, then a click on the map (needs `editable`) |
| `selectEvent` | `{ rowId }` | click on a marker or a line |

Centre and zoom are kept per tab (`captureState` / `restoreState`).
