# plugins/scflow

- Register the `flow-layout` capability for `scflow:graph`; the integrated plugin owns its layout button and persists positions through `positionsEvent`, so only lane members move.
- Read per-graph orientation and flow layout_depth through cached MCL projections; edge selection maps to `core-plugin:flow` so the shared properties panel edits the native flow extension across graphs.
