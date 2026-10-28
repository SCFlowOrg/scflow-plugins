# plugins/scflow

- Register the `flow-layout` capability for `scflow:graph`; the integrated plugin owns its layout button and persists positions through `positionsEvent`, so only lane members move.
- Read per-graph orientation, edge layout_depth and routing through cached MCL projections; edge selection publishes a compound selection (flow + graph_edge) so the properties panel shows shared flow fields and per-graph edge fields.
- Graph drop and selection activate their target tab via `shell/tab.activate`, because shared properties follow the active tab, not the last canvas clicked in another split group.
- Creation handlers refresh projections and reuse the click-selection helpers; graph-origin node selections carry graphNodeIds so duplicate representations can be highlighted independently while properties still edit model entities.
- Graph projections omit nodes with deleted actors and edges with missing endpoints/flows without background writes, preserving undo and saved positions.
- Graph drops resolve `targetNodeId` to a container actor (nested actors redirect to their parent); items and transformations are refused outside an actor. Shift-move changes `parent_actor` for actor nodes only.
- scflow-core model actions are registered through `core.registerModelActions(withGraphFollowUp(ACTIONS))` (src/actions.ts); actions share scope/actor/flow/held-item snapshots and graph follow-up so created entities join the graph in the same undo step; the AI sees actions via `useActions`.
- Graph and palette gesture payloads require mapping handlers: graph-core executes business action definitions inside their transaction and places projections explicitly. Do not use direct `action:` events when node ids must become actor/held-item ids or results must select a palette entry; generic table/property editing goes through core-plugin CRUD routing, which runs SCFLOW update/delete actions when they cover the field.
- The Notes panel (src/notes.tsx, rightPanel) follows the most recent selection (tab or type palette); note writes go through handlers that execute scflow note actions, so each edit is one undo step.
- graphViews.ts resolves stable `params.viewKey` and the documents model's active graph; graph creation runs through handlers and caches are per view, while palettes remain document-wide.
