# plugins/scflow

- Register the `flow-layout` capability for `scflow:graph`; the integrated plugin owns its layout button and persists positions through `positionsEvent`, so only lane members move.
- Read per-graph orientation and flow layout_depth through cached MCL projections; edge selection maps to `core-plugin:flow` so the shared properties panel edits the native flow extension across graphs.
- Graph drop and selection activate their target tab via `shell/tab.activate`, because shared properties follow the active tab, not the last canvas clicked in another split group.
- Graph projections omit nodes with deleted actors and edges with missing endpoints/flows without background writes, preserving undo and saved positions.
