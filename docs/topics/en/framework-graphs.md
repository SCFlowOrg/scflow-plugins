---
id: framework/graphs
title: "Graphs"
summary: "Declare graphs: positioned nodes, directed edges, swimlanes, annotations, legend, grid, guides and orientation."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Graphs

A graph is a shell-rendered view of positioned nodes, directed edges and
optional swimlanes. The graph does not write state: dragging a node, selecting a
node or drawing an edge reports a user gesture, and the plugin handler decides
what to store.

```tsx
const { Graph } = ctx.ui;

<Graph
  nodes={[{
    id: "a", label: "A", position: { x: 120, y: 120 }, laneId: "todo",
    shape: "diamond", icon: { name: "check" }, labelPosition: "below",
  }]}
  edges={[{
    id: "a-b", source: "a", target: "b", kind: "primary",
    color: "#16a34a", routing: "taxi", arrows: "both", taxiTurn: 0.6,
  }]}
  lanes={[{ id: "todo", title: "To do", x: 40, y: 40, width: 320, height: 480 }]}
  onNodeMove={(nodeId, position) => ctx.emit("tasks/move", { nodeId, position })}
  onEdgeCreate={({ source, target }) => ctx.emit("tasks/link", { source, target })}
  onEdgeRouteChange={(edgeId, route) => ctx.emit("tasks/route", { edgeId, ...route })}
/>
```

- Nodes have `id`, `label`, optional `position` (or `x`/`y`), `laneId`, `kind`,
  `payload`, `shape` and `icon`. Standard shapes are `round-rectangle` (default),
  `rectangle`, `ellipse`, `diamond` and `hexagon`; `none` displays the icon
  without a geometric body. `labelPosition` is `inside` (default), `above` or
  `below`, and is set independently on every node. An icon is either a shared
  shell icon (`{ name: "check" }`) or an image (`{ url: "https://…" }`); an
  unknown or empty icon is ignored.
- Edges have `source`, `target`, optional `id`, `label`, `kind`, `payload`,
  `color`, `routing` (`straight` or `taxi`), `arrows` and `taxiTurn`. The
  optional CSS `color` applies to the line and both arrowheads. With no
  routing the existing Bézier rendering remains the default. `taxiTurn` is a
  proportion from `0` to `1`, defaulting to `0.5`.
- Edges take an optional `icon`, declared like a node's (`{ name }` or
  `{ url }`). It is drawn at the middle of the edge, before the label when
  there is one, in the edge's colour, and follows the edge; parallel straight
  and taxi edges with icons spread a little more. `alert` is the shared warning
  icon: with `kind: "danger"` it flags a missing or broken link. See
  [Clicking an edge icon](#clicking-an-edge-icon). graph-lab's *Edge icons*
  example shows them.
- Nodes accept an optional `subtitle`, drawn on a second line under `label`.
  Edges accept `lineStyle`: `solid` (default), `dashed` or `dotted`, and
  `width`, the stroke width in graph pixels (default 2, clamped to 1..12, scaled
  by zoom). Parallel edges spread further apart and a selected edge keeps its colour: a thin dashed line in a contrasting colour is drawn over it;
  the plugin maps its own data to a width. Legend edge items accept
  `width` too.
- **Label size and wrapping.** `fontSize` sets the label size in graph pixels,
  clamped to 8..32: 13 by default on a node, 10 on a line edge, and half the
  width (9..20) on a block arrow. A label inside a node wraps at the node's
  own width less 12 px on each side, so a resized node rewraps it; a label
  above or below wraps at the larger of that width and 96 px. Lines break at
  spaces only.
- **Standard node size.** A node with no declared size is 120 by 60 (6 by 3
  cells of 20), whatever its label, so a placement knows every height in
  advance. A declared `width` or `height` wins and nothing resets it. A label
  that does not fit is cut after two lines at the standard height (as many
  lines as a taller node holds) and ends with an ellipsis; the full text shows
  in the tooltip and stays in the owner's data. `ctx.graphs.nodeSize` gives
  `{ width: 120, height: 60, gap: 60 }`: the standard size and the gap a
  placement keeps between two nodes, edge to edge. `flow-layout` uses them.
- `variant: "block"` draws a filled arrow as wide as `width` (8..64, default
  24) with its label inside, rotated along the edge, and `outlineColor` adds
  a contour. Block arrows are drawn under the nodes; the edge keeps its
  routing, arrows, parallel spreading and selection. `gap` leaves that many
  graph pixels between each end and its node, for every variant.
  `labelPlacement: "along"` rotates the label of a line edge along it, beside
  the line. graph-lab's *Block arrows* example shows them.
- Taxi edges accept `taxiDirection`: `auto` (default), `horizontal` or
  `vertical`. `taxiTurn` strictly between 0 and 1 is a Z route whose break
  sits at that ratio between the node centres; exactly 0 or 1 is an L route
  with one corner (axis x: 1 → corner at (target.x, source.y), 0 → at
  (source.x, target.y); axis y the other way round). The shell resolves the
  drawn route from the rendered node boxes (`resolveTaxiRoute` in
  `src/kernel/graph-taxi.ts`): a Z break is kept inside the free gap between
  the nodes; when no gap exists on that axis an automatic direction uses the
  other axis, otherwise the nearest L is drawn; intersecting nodes get a
  straight line, so a route is never hidden inside a node.
- Shared icons include `alert` (a warning triangle) and business objects (`ship`, `plane`, `train`, `truck`,
  `warehouse`, `factory`, `cpu`, `package`, `container`, `globe`, `store`,
  `shoppingCart`, `handshake`, `banknote`…) and goods (`sack`, `drum`, `barrel`,
  `bottle`, `wheat`, `drop`); silhouettes add `ship`,
  `airplane`, `train`, `chip`, `package`, `shopping-cart`, `globe`,
  `container`, `handshake`, `money`, `document`, `flask`, `sack`, `drum`,
  `barrel`, `bottle` and `drop`.
  A name without the icon of the asked variant is drawn with the other one. With
  `shape: "none"`, the graph, the palette cards and the legend all draw the
  silhouette unless the variant is set.
- Annotations (`GraphAnnotation`) are free texts drawn over the graph:
  `{ id, text, target?, offset, style?, color?, width? }`. `text` supports
  `**bold**`, `*italic*`, line breaks and emoji. `target` is `{ type: "canvas" }`
  (default) or `{ type: "node" | "edge" | "lane", id }`; the text sits at
  `offset` from the anchor (node centre, edge middle, lane top-left corner) and
  follows it when that element moves. An annotation whose target is missing is
  hidden. Dragging one emits `annotationMoveEvent` with
  `{ annotationId, offset }`; the target never changes from the UI, only
  plugin handlers re-attach an annotation. Declare them with `annotations`
  (a value source) on `panel.graph` / graph views.
  A click without dragging emits `annotationSelectEvent` with
  `{ annotationId }` (publish it as a selection to edit it in Properties);
  ids of selected annotations are ringed and sent as `annotationIds` in
  `removeEvent` on Delete.
- Lanes are HTML overlays (`id`, `title`, `x`, `y`, `width`, `height`) aligned
  with the graph viewport; they are visual containers, not graph parents.

**Graph legend.** A graph view's `config` (or `panel.graph`) accepts an optional
`legend`. Plugins define its meaning explicitly; the shell does not infer
categories from nodes or edges. The legend stays fixed in a viewport corner,
independent of zoom and pan. Users can hide/show it, choose any of the four
corners and fold each section. These preferences belong to the individual tab's
view state and are included in `ctx.views.capture()` / `restore()`.
Fit All frames nodes, edges and lanes in an unobstructed region beside or below
the visible legend (above it for bottom corners), choosing the region with the
largest usable scale. Opening, closing, repositioning or resizing the legend
automatically refits the graph; a hidden legend restores the full viewport.

```json
"legend": {
  "title": "legend.title",
  "position": "top-right",
  "defaultVisible": true,
  "sections": [
    {
      "id": "facilities", "title": "legend.facilities",
      "items": [
        { "id": "factory", "label": "legend.factory", "kind": "node",
          "shape": "rectangle", "icon": { "name": "factory" }, "color": "#16a34a" }
      ]
    },
    {
      "id": "flows", "title": "legend.flows", "defaultCollapsed": false,
      "items": [
        { "id": "road", "label": "legend.road", "kind": "edge",
          "lineStyle": "dashed", "color": "#2563eb", "arrows": "both" }
      ]
    }
  ]
}
```

Public contracts: `GraphLegendDefinition`, `GraphLegendSection`,
`GraphLegendItem`, `GraphLegendPosition`, `GraphLegendState`, exported from
`@app/kernel/plugin-api`. `position` is `top-left`, `top-right`, `bottom-left`
or `bottom-right` (default `top-right`); `defaultVisible` defaults to true.
Section `items` may also be `{ "ref": "legendItems" }` or another value selector,
registered under `ctx.ui.define({ values: { legendItems: ... } })`; TypeScript
declarations accept an array or `ValueSource<GraphLegendItem[]>`. Sources receive
the view context, including document parameters. Titles are i18n keys. Static
item labels/descriptions are qualified by the manifest; reactive item text must
use qualified keys, or set `translate: false` on the section for literal text.
The entire section list can also be reactive: `legend: { sections: { ref:
"graphLegendSections" } }` in `ui.json`, or `sections:
ValueSource<GraphLegendSection[]>` in TypeScript. Register the source under
`ctx.ui.define({ values: { graphLegendSections: ... } })`. It receives the same
view context (`tabId`, `viewId`, `pluginId`, document `params`), so the plugin can
project only sections and items relevant to the active graph. Returning `[]`
removes all sections without removing the show/hide and position controls.
Returned sections are runtime contracts, not manifest fragments: use qualified
i18n titles, and item arrays or actual `ValueSource<GraphLegendItem[]>` instances
(not nested `{ ref: ... }` selectors). Keep section IDs stable to preserve collapse
preferences across updates; new IDs start from `defaultCollapsed`.

```ts
ctx.ui.define({ values: {
  graphLegendSections: ctx.states.valueFrom(slice, (state, context) =>
    projectLegendSections(state, context)),
} });
```

An item's `kind` is `node` (default, shape/icon preview), `edge` (stroke and
arrows), or `color` (swatch); `description` is optional. Legend entries are
read-only, not graph elements, and never emit selection or mutation events.
graph-lab draws the legend of the open graph and edits it in a table.
- If `onNodeMove` is present, nodes can be dragged. If `onEdgeCreate` is
  present, the link button lets the user click a source node then a target node.
- In `ui.json`, `panel.graph` accepts `nodes`, `edges`, optional `lanes`,
  `selectedId`, `readonly`, `emptyText`, `className`, `moveEvent`,
  `createEdgeEvent`, `edgeRouteEvent` and `selectEvent`. Graph data can come from slice paths or
  from named bindings registered with `ctx.ui.define({ graphNodes, graphEdges,
  graphLanes })`. `grid` is a value source, like `laneOrientation`. `emptyText`,
  shown while the graph is empty, is an i18n key or a value source of one, for a
  text that depends on the graph; a source answering `""` shows nothing.
- Try it: install `/plugins/graph-lab/index.js`, create a graph and add nodes
  and lanes from the graph toolbar; drag from a node to link it to another.

## Grid

A graph shows a business model and is not a drawing tool: instead of alignment
tools it has a grid. The owning plugin gives it as `GraphGrid`,
`{ enabled, cellSize, visible }`: the `grid` prop of `Graph`, or a `grid` value source
on `panel.graph` and graph views (`"grid": { "ref": "graphGrid" }`, registered
with `ctx.ui.define({ values: { graphGrid } })`). The owner stores the switch
and the cell size with the graph and offers the control that changes them.
`cellSize` is the side of a square cell in graph units, rounded and clamped to
4..400. A missing source, `enabled: false` or a cell size that is not a positive
number means no grid.

`visible` is optional and `true` when missing. With `visible: false` the grid
still snaps everything below with the same cell size, but draws no dots: a
person gets the alignment without the dots.

Grid points are the multiples of the cell size from the graph origin, on both
axes: the cell in column `i` and row `j` is the point
`(i * cellSize, j * cellSize)`. While the grid is on:

| What | What snaps |
| --- | --- |
| Dragged node, on release | Its centre, to the nearest grid point. The drag itself is free. On an alignment guide, its Y stays on the guide and only X snaps |
| Dragged container, on release | The centre of every node inside it, each to its nearest grid point |
| Resized node | It resizes around its centre: the centre stays on its grid line (an off-grid node goes to the nearest one), the dragged edge goes to the grid line nearest the pointer and the opposite edge mirrors it. An axis the handle does not move is left as it is. The outline previews the snapped box. Without a grid, the opposite edge stays fixed |
| Lane move, group move, Shift-drag | The top-left corner of the lane being dragged; the lanes of its block move by the same amount. A lane snapped beside a neighbour stays against it |
| Lane resize | The right and bottom edges, never below the minimum lane size |
| Nodes carried by a lane gesture | Each node that moves; a node that stays is not touched |
| `ctx.graphs.applyPositions` | Every node given, containers excepted, so the columns and rows of an automatic layout fall on the grid |

- **Every node, at any depth.** A container is never snapped itself: its box
  follows its content, so its centre may fall between grid points. Since each
  node snaps on its own, moving a container can shift two nodes against each
  other by less than a cell on each axis. A closed container sent without its
  children is an ordinary node and snaps.
- **Lanes.** A node released in a lane (the one under the drop point, or its
  container's) takes the nearest grid point that leaves it, with the frames of
  the boxes around it, inside the lane and below the header. When no grid point
  does, the grid wins.
- **Nothing is stored.** The usual events carry the snapped values and the owner
  stores them as it always does. A graph keeps only `x` and `y`: it stays valid
  without the grid or with another cell size, and switching the grid on moves
  nothing.
- Not snapped: annotations, edge routes, the `position` of a transfer drop and
  positions a plugin computes when it creates elements.
- The grid is drawn as faint dots on the grid points, and left out when they
  would be less than 8 pixels apart on screen.
- The alignment guide stays ([[framework/transfer]]): near a reference the guide
  wins, elsewhere the grid snaps.

graph-lab has a *Snap to grid* button and a cell size button on its graph
toolbar, kept per document for the session.

## Aligning and spacing nodes

`ctx.graphs.arrange(view, nodeIds, mode)` arranges a multi-node selection. The
direction is read from the selection: centres spread wider than tall form a row,
taller than wide a column.

- **`"align"`** (2 nodes or more): the centres of a row take one height, those
  of a column one abscissa, at their mean. When that would pile nodes up and
  the other direction would not, the other one is taken.
- **`"space"`** (3 nodes or more): equal gaps between borders along the row or
  column; the two extreme nodes stay.

The result goes through `applyPositions`, so it is one transaction and falls on
the grid while the grid is on: gaps may then differ by one cell, and an off-grid
node also moves across the direction. A node never leaves its lane, even if
that breaks the alignment. Containers and junctions are left out.

## Moving nodes and keys

What the graph shows is what the owner stores. A release reports
`onNodeMove(nodeId, position, laneId, { parentId, nodePositions })`
(declarative `moveEvent`, payload `{ nodeId, position, laneId, parentId,
nodePositions }`), then the graph is redrawn from the owner's data: a move the
owner did not store, or stored otherwise, shows as stored. The owner stores
`laneId` with the position, or refuses the move by writing nothing or by
throwing. A declarative handler may be asynchronous: the redraw waits for its
transaction. An `onNodeMove` callback that stores later returns a promise.

| Gesture on a node | Effect |
| --- | --- |
| Drag | Moves the node. It joins the lane under the drop point, or none. A node inside a container stays in its box and in the box's lane. Dropped on another node, it joins its box |
| Ctrl+drag (Cmd on macOS) | The same, and a node inside a container leaves its box: it joins the box under the drop point, else none, and takes the lane under the drop point |
| Shift+drag | With `onEdgeCreate`, draws an edge instead of moving. Without it, moves the node with no alignment guide |
| Alt+drag | With a `transfer.export`, takes the node to another view. Without it, a drag with no alignment guide |

On the canvas, Shift+drag draws a selection box.

**Lane selection.** Declare `laneSelectEvent` to receive
`{ laneId, context, ...params }` when a lane header is clicked with less than
5 CSS pixels of pointer movement. Dragging still moves the lane/group and
does not select it. The direct `Graph` callback is `onLaneSelect(laneId)`.
Selection works in read-only graphs too; plugins decide whether properties
are editable. Include lane IDs in the existing `selectedIds` source to
highlight their frames. Publish the owning entity, not shell state:

```ts
ctx.registerHandler<{ laneId: string; docId: string; context: { tabId: string } }>(
  "example/lane.select", ({ payload }) => {
    ctx.selection.set(payload.context, {
      kind: "example:status",
      ids: [payload.laneId],
      context: { docId: payload.docId },
    });
  },
);
```

The existing `propertyForms` for that selection kind then edit the lane's
entity. graph-lab demonstrates this with `graph-lab/lane.select` and its
lane form.

Selecting one node shows eight resize handles, as in draw.io: edges and
corners, the opposite side stays fixed, and an outline previews the new body.
The shell reports the release only, through `onNodeResize(nodeId, { x, y,
width, height })` (`nodeResizeEvent` declaratively, payload `{ nodeId, x, y,
width, height }`); `x`/`y` is the centre, like positions, and the plugin stores
`width`/`height` on the node and moves it. Without the event no handle is
drawn. Containers (their box follows their children) and icon-only nodes
(fixed size) have no handles.

Swimlanes accept an optional `color` for their header and a lighter tint of
the same colour is applied to their body. `onLaneMove` and
`onLaneResize` make the header draggable and expose a resize handle. Declarative
graphs use `laneMoveEvent` and `laneResizeEvent`. A node released in a lane
belongs to it: a plain drag reports `laneId: string | null`, the lane under the
drop point, `null` for none (see [Moving nodes](#moving-nodes-and-keys)). Moving a lane drags its nodes
along live; `onLaneMove(laneId, position, { delta, nodeIds })` (declarative
payload `{ laneId, position, delta, nodeIds }`) lets the plugin shift those
nodes by `delta` to persist their relative positions. Resizing never moves nodes
of the resized lane.

**Lane groups.** A lane may carry `group: { id }`. Lanes sharing a group id
are a block of side-by-side lanes, with no frame or title of their own. A
grouped lane never moves alone: dragging its header moves the whole block and
reports `onLaneGroupMove(groupId, { delta, laneIds, nodeIds })` (declarative
`laneGroupMoveEvent`). **Shift-drag** of a lane edits groups: inside a group the
block splits just left of the dragged lane (nothing splits for the first lane);
near another lane or block (`LANE_SNAP_DISTANCE`) the target is highlighted and
the drop snaps beside it, top-aligned at its height — creating, extending or
merging a group. The pure `laneGroupDrop(lanes, nodes, laneId, delta)` computes
it; `onLaneGroupChange(laneId, layout)` (declarative `laneGroupEvent`, payload
`{ laneId, layout }`) carries `layout: { lanes: (GraphLaneGeometry & { groupId:
string | null })[], nodeMoves }` to apply as-is. Resizing a grouped lane gives
every lane of the group the new height and shifts the lanes on its right;
`onLaneResize(laneId, size, layout)` carries the same kind of layout.
The shell persists nothing; groups are plugin data.
When `onEdgeRouteChange` is present, the selected taxi edge shows a handle:
round on a Z break, square on an L corner. A Z break follows the pointer inside
the gap and stops at the borders; moving 24 screen px past a border switches to
the nearest L corner, and moving 24 px inside the gap switches back to a Z (the
hysteresis avoids jumps). Double-clicking the handle toggles Z ↔ nearest L.
Releasing a drag reports `(edgeId, { taxiTurn })`; a plain click reports nothing.
Declarative graphs emit `{ edgeId, taxiTurn, context, ...params }` through
`edgeRouteEvent`; the plugin remains responsible for storing the new route.

Curved edges (`routing: "curved"`, drawn as a Cytoscape unbundled bezier) carry
`curveDistance`: the signed offset in graph pixels of the single control point
from the chord midpoint (default 40; geometry in `src/kernel/graph-curve.ts`).
The selected edge shows a round handle on the curve's middle; dragging it
reports `(edgeId, { curveDistance })` through the same `edgeRouteEvent`, and a
double-click flips the bend to the other side.

### Junctions

Edges have two ends. The edges of a relation that joins more (two inputs and
one output, a trunk and its branches) meet at a junction: a node with
`junction: {}`, a small dot holding no business object. The owner draws the
legs, from each input to the junction and from the junction to each output,
gives them one `chainId` so they light together, and usually sets
`arrows: "none"` on the input legs.

- **Position.** The graph derives it from the nodes the junction joins and
  follows them: in the free gap between inputs and outputs, level with the side
  that has a single node, so the trunk is straight. Two junctions never
  overlap. `position`, size and `label` of the node are ignored.
- **One input, one output.** Draw one ordinary edge and add a node with
  `junction: { edgeId }`: it sits on that edge, short of its middle, and shows
  only while the edge or the dot is hovered, the edge is selected or a link is
  being drawn, and stays shown once an edge ends on it. A tap on it selects
  the edge.
- **Routes.** A leg with no `taxiTurn` draws an L into or out of the junction;
  a curved leg with no `curveDistance` runs tangent to the trunk.
- **Gestures.** A junction is not moved, selected, resized or renamed. A link
  drawn onto it or from it (a plain drag) is reported by `onEdgeCreate` with
  its id as `target` or `source`.
- **Placement.** `ctx.graphs.snapshot` leaves junctions out and gives direct
  edges from input to output, so layouts and fit ignore them.
  `ctx.graphs.dump` keeps the junction node, without position.

graph-lab's *Junctions* example shows them.

### Moving an end of an edge

An edge with `reconnect: { source?, target? }` lists the nodes each of its ends
may be dropped on. When `onEdgeEndDrop` is present and the edge is selected, a
round handle stands near each end that lists a node, set back from it; an edge
too short on screen shows none. Dragging a handle draws a line from the other
end, and only a listed node is highlighted and takes the drop, reported as
`(edgeId, end, nodeId)`; released anywhere else, nothing is reported.
Declarative graphs emit `{ edgeId, end, nodeId, context, ...params }` through
`edgeEndEvent`; the plugin decides what moving the end means and stores it.

### Editing text in place

A user can change the text of an element directly on the graph: **double-click**
it, or select it and press **F2**. A lane is not renamed by a double-click: click
its header, then press **F2**. A small editor opens over the element;
**Enter** commits (**Ctrl/Cmd+Enter** for a note, where Enter adds a line),
**Escape** cancels, and leaving the field commits. Like every other gesture, the
graph writes nothing: it reports the edited text and the plugin stores it.
Nothing is reported when the text did not change.

| Element | Declarative event | Direct callback | Payload |
| --- | --- | --- | --- |
| Node label | `nodeTextEvent` | `onNodeTextChange(nodeId, text)` | `{ nodeId, text }` |
| Edge label | `edgeTextEvent` | `onEdgeTextChange(edgeId, text)` | `{ edgeId, text }` |
| Note (annotation) | `annotationTextEvent` | `onAnnotationTextChange(annotationId, text)` | `{ annotationId, text }` |
| Lane title | `laneTextEvent` | `onLaneTextChange(laneId, text)` | `{ laneId, text }` |

Declarative payloads also carry the tab's `params` and `context`, like the other
graph events.

**Opening a node.** Declare `nodeOpenEvent` (direct callback
`onNodeOpen(nodeId)`) to learn that a node was double-clicked, for instance to
open its detail. The payload is `{ nodeId }`, with the tab's `params` and
`context`. A double-click on a node then no longer opens the text editor; **F2**
still does. It works on a `readonly` graph too, and edges and notes keep
editing on double-click. The first click of the double-click selects the node as
usual.

**Opening an edge.** `edgeOpenEvent` (direct callback `onEdgeOpen(edgeId)`) does
the same for an edge, with the payload `{ edgeId }`.

#### Clicking an edge icon

`edgeIconEvent` (direct callback `onEdgeIconClick(edgeId)`) reports a click on
the icon of an edge, with the payload `{ edgeId }` (the edge's `id`, or
`source->target`), the tab's `params` and `context`. The click is the icon's
alone: the edge is not selected or opened. It works on a `readonly` graph too.
Without the event the icon is not clickable and lets the pointer through.

**Asking for the editor.** A plugin that has just created an element opens the
editor on it with the event `shell/graph.editText`, payload `{ id, tabId? }`
(the active tab when `tabId` is missing); `id` is the id of a node, a lane, a
note or an edge. The editor opens with the text selected, as after a double-click.
The request is addressed to a view by its tab, like the other graph gestures.
- **Not drawn yet.** A request on an element the view does not have yet, such
  as a node dropped a moment ago, is kept and served when the element appears.
  It is dropped after three seconds, when a newer request comes or when the
  person presses anywhere else.
- **Ignored, without an error**, on a read-only view, on an element whose text
  has no `nodeTextEvent`, `laneTextEvent`, `edgeTextEvent` or
  `annotationTextEvent`, and on an id that never appears.
- Commit and cancel are unchanged: the shell stores nothing and the owner
  updates its data.

- **Opt in per element kind.** Without the event (or callback) the element is
  not editable, and a `readonly` graph is never editable. A plugin enables only
  what it can store. The reported `edgeId` is the edge's `id`, or
  `source->target` when it has none.
- **Node and edge labels are one line**: line breaks typed or pasted become one
  space. Annotations keep their line breaks and their `**bold**` / `*italic*` source
  text while edited; the formatting is drawn again once the plugin stores it.
  Only the label is editable; a node `subtitle` is not.
- **The graph shows what the plugin gives it.** The editor opens on the text the
  graph currently displays and the edit is displayed only when the plugin's data
  changes, so a plugin can refuse a text (an empty name, a duplicate) by not
  storing it. An empty text is reported as `""`; the plugin decides.
- **No language logic in the graph.** A plugin that keeps a text in several
  languages hands the graph the text of the active language, and writes the
  reported text for that language; it renders again with the new text when the
  language changes (`i18n/locale.changed`). Declare the event only for texts
  that are data. A text resolved from a plugin i18n key (a catalogue message) is
  code, not data: leave its event undeclared.
- While the editor is open, Delete, Backspace, copy and paste edit the text and
  never remove or copy the element.
- Edits are plain events: the handler should write in one transaction so one
  undo reverts it, as for a move.

```ts
ctx.registerHandler<{ nodeId: string; text: string; docId: string }>(
  "tasks/node.rename", ({ payload }) => {
    const text = payload.text.trim();
    if (text) renameTask(payload.docId, payload.nodeId, text);
  },
);
```

```json
"graph": { "nodes": { "ref": "nodes" }, "edges": { "ref": "edges" },
  "nodeTextEvent": "tasks/node.rename", "laneTextEvent": "tasks/lane.rename" }
```

### Arrows, chains and parallel edges

The graph knows nothing about what an edge stands for. An owner that draws
several flows as one edge builds that edge itself; these fields let it set
the arrows, draw one route as a chain of legs and keep parallel edges apart.

- `arrows`: `forward` (default), `backward`, `both` or `none`, on edges and
  legend edge items. `bidirectional: true` is deprecated: it still draws two
  arrows when `arrows` is absent, and reading a graph dump turns it into
  `arrows: "both"`.
- `chainId`: a tap or hover on one edge of a chain lights every edge of the
  chain, while the bend or curve handle stays on the tapped edge.
- Straight and taxi edges between the same two nodes, in either direction,
  are spread side by side automatically (curved and Bézier edges already
  were). `parallelIndex` (0-based) sets the slot instead of the order of the
  edges.
- `edgeContextMenu` names a menu opened by a right-click on an edge; its
  commands receive `{ edgeId, edgeIds }`, the selected edges when the clicked
  edge is selected.

Edges with an `id` are selectable: a tap emits `edgeSelectEvent` with `{ edgeId, edgeIds, chainId? }`, and `selectedId` may hold a node or an edge id. Enum `config.options[].label` values in tables, forms and widgets are plugin i18n keys, like field labels.
  (`serializeNoteFile` / `parseNoteFile`). Opening a plain `.txt`/`.md` file
  still works: anything that is not a valid note document is read as text.
