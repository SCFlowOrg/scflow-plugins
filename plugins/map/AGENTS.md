# Map view engine

- `plugins/map` registers the `"type": "map"` view engine (Leaflet bundled in that plugin only, CSS injected as text, markers as CSS `divIcon`s so no image assets); pure logic in `packages/map-core` — one map library instance, testable without the shell.
- The map engine is MCL-independent: it resolves `{ ref }` against the declaring plugin's `values` bindings (or `{ from: "slice" }`) and emits configured events; MCL feeding comes later through a core-plugin source, like `tableRows`.
