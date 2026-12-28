---
id: framework/graph-views
title: "Graph views and automatic layouts"
summary: "Work on any open graph through ctx.graphs: fit all, automatic layouts and cross-plugin references."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Graph views and automatic layouts

`Graph` accepts `fitRequest?: number` (declaratively `fitRequest: ValueSource<number>`). Each time the value changes, the shell frames every node and swimlane. The shell adds no command: the plugin owns it. Example in graph-lab: command `graph-lab.fitAll` (graph toolbar) increments a per-document counter (`FitRequests` in `model.ts`) bound to `fitRequest` as `graphFit`.

# Graph views and automatic layouts (`ctx.graphs`)

A plugin can work on any open graph without knowing who owns its data:

- `ctx.graphs.snapshot({ tabId })` returns `{ viewId, params, nodes, edges, lanes }`, with node positions and sizes as rendered.
- `ctx.graphs.applyPositions({ tabId }, nodePositions)` sends absolute positions to the view's `positionsEvent` (declared in the graph config). While the view's grid is on (see [[framework/graphs]]), nodes are snapped to it first, staying in their lane; positions given for containers are sent as given. The owner applies them in the current transaction, so one undo reverts them.
- `ctx.graphs.provide(capability, viewId, impl)` / `providers(capability)` let plugins exchange per-view-type capabilities without `dependsOn`.
- `ctx.graphs.subscribeTopology(listener)` reports structural changes after rendering; position-only writes never notify.
- `ctx.graphs.subscribeNodeMoves(listener)` reports a released user node drag after dispatching the owner's move event. Layout position writes never notify.

The `flow-layout` plugin uses this, so on a graph with a grid its columns and rows fall on grid points (the algorithm does not know the grid). Its pure algorithm (`packages/flow-layout-core`, `flowLayout` for one region, `layoutLanes` per lane) gets the direction and the edge depths from a `"flow-layout"` provider (`{ direction(view), edgeDepth(view, edgeId) }`). graph-lab provides one: direction = a toolbar toggle kept per document, depth = the edge "Layout depth" field (1 default, 0 ignored, >1 longer, negative reversed). A provider may also give `applies({ tabId, params })`: `false` hides the two flow layout buttons on that view. Nodes outside lanes never move; edges between lanes are ignored. A node that no edge links to another node of its lane (a depth 0 edge does not count) is not placed: it is left out of `applyPositions`, so it is not snapped to the grid either, and it takes no slot among the other nodes.

The automatic toggle is per tab. It reruns after topology changes (including edge creation), released node drags and changes to layout inputs. A provider may expose `subscribe(listener): () => void` to signal possible parameter changes; flow-layout compares the actual direction and edge depths before scheduling. graph-lab subscribes to its graphs and its direction, so editing depth in either the table or Properties, undo/redo and direction changes all work without putting domain attributes in the graph shell. Color, routing and layout-generated position updates do not retrigger it. Notifications are coalesced until the next frame so the owner's data and rendered geometry are available; disabling automatic mode cancels queued runs. An automatic run is a follow-up of the change that triggered it, so one undo reverts the change and the layout; a run from the button, or the one made when switching automatic mode on, is its own undo step.

# Cross-plugin refs and view context

A data ref may name another plugin with `"<pluginId>:<name>"`, e.g.
`"rows": { "ref": "base-model:schemaRows" }`. It resolves lazily to the
`ctx.ui.define` binding of that plugin (values, tables, graph nodes/edges/lanes),
so a satellite plugin can declare one table view per schema with no code.
Declare the providing plugin as a dependency. Every declared view's context
carries `viewId` (the view id as written in `ui.json`) and `pluginId`, so the
shared source reads `context.viewId` as the schema name in `get(context)`, and
table events receive it in `payload.context`.
