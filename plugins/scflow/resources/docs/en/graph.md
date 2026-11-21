---
id: scflow-plugin/graph
title: "The flow graph"
summary: "Read and edit a supply chain flow on the graph: lanes, actors, flows and the entity palette."
kind: how-to
audience: user
locale: en
context: ["scflow.graph", "scflow.entity_palette"]
uses: []
generated: false
---
# The flow graph

The graph shows a SCFLOW model as **lanes** (scopes), **actors** placed in them
and **flows** drawn between actors. A graph is a view: several graphs can show
the same model, each with its own layout, and a new graph starts empty.

## Add things

- Drag an entry of the entity palette (left sidebar) onto the graph to add the
  actor, scope or flow it stands for. Anything you create while a graph is open
  also joins that graph.
- Drag from an actor to another to create a flow. A flow between a parent actor
  and one of its children carries an item.
- Every change is one undo step.

## Arrange and read

- Move a node to place it; the layout button arranges the lanes for you.
- Fold an actor to hide what it contains. Edges to hidden content attach to the
  folded actor; nothing is deleted.
- Select a node or an edge to edit its properties in the right panel.

## Flows between two actors, and routes

- The flows without a route between the same two nodes, in the same domain, are
  drawn as **one edge**. It has one arrow when they all go one way, two when
  some go the other way. Its **+n** button draws the flows one by one in this
  graph, and the **−** button on the first of them groups them again. Select it
  to see all its flows in the right panel, where a row opens one flow.
- A **route** says how flows travel (a shuttle, a weekly round trip). It is drawn
  as its legs, one edge per pair of consecutive stops; selecting a leg selects
  the route. Its stops, schedule and lead times are edited in the right panel.
- Create a route by dropping a **mode** from the type palette on an actor:
  the route starts with a stop there. Select several actors first (Ctrl-click,
  in order) and drop on one of them to create a round trip through them. Drop
  a route from the entity palette on an actor to add a stop.
- Drop an item on an edge to create a flow carrying it between the same
  actors, on the route for a leg. Drop a mode on a grouped edge to put all
  its flows on a new route.
- On a grouped edge, **Turn into a route** (panel or right-click) puts all its
  flows on a new route, and **Put on a route** moves them onto an existing one of
  the same domain. Deleting a row of the flow table of a route, or **Take this
  flow off its route** on an expanded flow, takes the flow off the route and
  keeps it.

See [[scflow/concepts]] for what actors, flows, items and scopes mean.
