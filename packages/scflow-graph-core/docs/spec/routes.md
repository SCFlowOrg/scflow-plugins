# Routes On Graphs

This specification describes how a graph of `scflow:graph` draws routes, and the graph of a route. It relies on the model of [SCFlowOrg/scflow-core#69](https://github.com/SCFlowOrg/scflow-core/issues/69): `actor` and `route` are both a `holder`, which owns held items (`held_item`) and transformations, and a route type has one or more domains. It takes precedence over [What A Graph Draws](graph-page.md) and [Interactions](graph-interactions.md) for routes, for the flows that travel on them and for the graph of a route.

## Vocabulary

*Definition.*

- A **flow of a route** travels on that route. It is **transported** when both its ends are held by actors, and a **route-end flow** when one end is held by the route and the other by the actor of one of its stops. A flow with both ends held by the route is inside it.
- On a network graph, a flow is **shown on items** when an end it has at an actor falls on a held item node. An actor whose box shows none of the held items of its flows, plain or closed, receives them on its node.

## Route Edges

*Definition.*

Routes are drawn on network graphs and on graphs of a product, never on the graph of an actor.

- A route is drawn as **one line through its stops**: an edge between two actors for a route with two stops, and one edge (a leg) per pair of consecutive drawn stops otherwise, highlighted together. Two routes between the same two actors are two edges. A route with fewer than two drawn actors has no edge.
- A route is **hidden** when it has flows and all of them are shown on items. Its flows are then drawn between their nodes.
- Otherwise the route is **drawn**, all its legs together: a route with no flow, and a route with at least one flow that is not shown on items.
- A transported flow is drawn as its own line when it is shown on items, else it is behind the edge of its route. A route that stays drawn for one flow still has the lines of the others.
- A route-end flow and a flow inside a route have no line on a network graph. A route-end flow is behind the edge of its route, or, when it is shown on items, told by a [mark](#marks-of-route-end-flows) on its held item.
- The edge keeps what a route edge has today: its look from the route type then the tags, its label from `flow_graph.route_labels`, the icon of its route type (`routeTypeIcon`) as `flow_graph.route_icons` says, both of which [its type or its record may change](graph-page.md), its arrows from the `bidirectional` flag of the route, and its geometry per route and stop (`route_leg` records).
- Selecting it selects the route. The graph of the route draws its flows.
- On the graph of a product, only a route that carries a flow of the lineage is drawn or considered, so a route with no flow is not drawn there.

### Domains of a route edge

- The domains of a route edge are **those of the flows the route transports**. A route that transports none has the domains of its route type.
- The edge is shown while one of its domains is shown. The flows of the other domains are still hidden.
- For the levels of the layout, the edge counts as physical or service when one of its domains is.
- An actor is judged on the domains of the edges of the routes that stop at it, in place of the single domain of a route type.

## Flows Without A Route

*Rule.*

A flow between two different actors that has no route is **missing its route**. The model accepts it and reports it.

- It is drawn as any flow, grouped or as a line on an item, with the look of its flow type and tags.
- Its label starts with `⚠`, whatever `flow_graph.flow_labels` says; with no label, the label is `⚠` alone. A grouped edge holds only flows without a route, so one sign stands for all of them.
- The properties of the edge say that the route is missing. **Turn into a route** on the edge, a route type and a route [dropped on it](#dropping-on-a-flow) give it one.
- A flow inside one holder needs no route and is never marked.

## Marks Of Route-End Flows

*Feature.*

A held item that an open actor shows, on a network graph or on the graph of an actor, tells with a mark that a flow takes it into a route, or brings it from one.

- The mark names the route. It stands on the downstream side for a flow into the route and on the upstream side for a flow out of it, with a dashed link, as the [marks](graph-page.md#marks-of-the-links-to-other-actors) of the graph of an actor. Several routes on one side give one mark with their count then their names.
- A click opens the graph of the named route, or asks which one.
- On a network graph, the mark is in the box of the actor, and only route-end flows have one. When the route is drawn, the flow is behind its edge and has no mark.
- A mark is derived, never stored, and follows the domain filters.
- A transported flow keeps the mark of the other actor on the graph of an actor: its route is not named there.

## Icon Of A Route Type

*Feature.*

- `graph_route_style` has an `icon`, one of the icons of the other types, set by `graph/style_route_type` and in the properties of the route type. The look of a flow type has none.
- With none chosen, the domains of the type give it: `truck` for physical, which wins over the others, then `server` (information), `banknote` (financial), `handshake` (service).
- It is shown on the cards of routes and route types in the palettes. Edges have no icon yet.

## Gestures On A Network Graph

*Feature.*

### Linking two actors

- **A link drawn between two actor nodes that show no held item**, plain or closed, **creates a route** with two stops, from the first to the second, named as a route through actors is today. It creates no flow and no held item. The route is selected.
- Its route type is the one selected in the type palette. With none selected, it is a route type sharing a domain with both actors: the only one, or the one the user picks from a list that ends with **New type…**.
- **A new route type is offered** when no type shares a domain with both actors, or when the selected one shares none. The dialog asks for a name and one of the domains common to both actors, both pre-filled: *Transport*, *EDI*, *Payment* or *Service* after the domain. A suggested name left as it was follows the chosen domain. A name another route type has is numbered. One undo step covers the type, the route and its stops; a cancelled dialog writes nothing.
- With no domain common to both actors, the gesture is refused with the domains of each, because no flow can link them.
- Routes that already link the two actors do not refuse it.
- A selected flow type does not apply.
- Every other link keeps what it creates today: from or to a held item, or with an actor box that shows held items.
- **A flow created between two actors takes the route that already links them**, whether from a link or from an item dropped on a flow line or a grouped edge: the only route that stops at the source before the destination (at both, in any order, when it is bidirectional) and whose route type has the domain of the item. With none, or with several, the flow has no route.

### Dropping on the background

- **A route type dropped on the background** of the network, a lane included, creates a route of this type with no stop and no flow, named after the type, selects it and opens [its graph](#the-graph-of-a-route). A route with fewer than two stops has no edge: it stays in the entity palette.
- The graph of an actor refuses it.

### Dropping on a flow

- **A route dropped on a flow line or a grouped edge** puts all its flows on the route. When the model refuses one of them (its ends are not stops of the route in the right order, or its domain is not one of the route type), none changes and the reason is told.
- A route dropped on the edge of another route does nothing.

### Taking a flow off its route

- The menu of a flow line or of a grouped edge whose flows are all on a route has **Remove from route**: the flows are kept, on no route. It is offered on the graph of a route too. A refusal of the model is told.

No panel puts a flow on a route: the panel of a flow has no route field, the panel of a grouped edge has no Route section, and the panel of a route has no table of its flows. The column of the flow table view stays.

### Dropping on a route edge

- **An item dropped on a route edge creates a flow** carrying it on that route, between the two actors of the leg, in the order of the stops. The item must be in a domain of the route type, else the gesture is refused with the reason. A selected flow type applies as on any edge.
- **An item type dropped on a route edge** creates an item of this type, named after it, then the flow carrying it, as an item does. It is refused on the same conditions, and then no item is created.
- A flow type dropped on a route edge types the flows of the route that are of its domain; with none, it is refused.
- A route type dropped on an actor, and a route dropped on an actor, stay as today.

## The Graph Of A Route

*Feature.*

A graph shows the network, the inside of one actor, or the **inside of one route**.

- `flow_graph` has an optional relation `route`, to a `scflow.route`. At most one of `actor` and `route` is set.
- **Open** on a selected route edge, and a click on a mark, open it. It behaves as [the graph of an actor](graph-interactions.md#opening-the-graph-of-an-actor): created at the first opening, one view key per route, the route name as the tab title, **Open** adding what it lacks and leaving what is there, and deleted with its route.

### What it draws

| Drawn | For |
| --- | --- |
| Held item, free node | each held item of the route |
| Transformation, free node | each transformation of the route |
| Actor box, in outline | each actor of a stop, once, even when it has several stops |
| Held item, in an actor box | each held item of a stop actor that the route **touches**: the end of a flow of the route, or on a line of one of its transformations |
| Edge | each flow of the route, and each line of its transformations |

- The route itself is not drawn: the graph is its inside, and its stops are around it.
- A box **in outline** has the name and the icon of its actor, in a neutral color. It has none of the other content of the actor: no other held item, transformation or flow. A stop actor the route touches nowhere is a plain node, in the same color.
- A transported flow goes from box to box. A route-end flow goes between a box and the content of the route.
- There is no lane.
- Source, demand and gap marks stand on the held items of the route, as on the graph of an actor. The held items in the boxes have no mark.

### Placement

- The arrange command lays out along the edges, in the direction of the graph: the actors that only give stand upstream, the content of the route in the middle, the actors that only receive downstream. An actor that does both, or that the route touches nowhere, takes its place by the order of the stops, the first ones upstream.
- A position once set stays, until the direction of the graph changes: its button arranges the graph again.

### Gestures

| Gesture | Result |
| --- | --- |
| Item dropped outside every box | held by the route; refused when its domain is not one of the route type |
| Item dropped on a stop box | held by that actor, and shown even before the route touches it |
| Transformation type dropped outside every box | a transformation of the route |
| Transformation type dropped on a box | refused |
| Link between two held items, one in a box at least | a flow of this route |
| Link between two held items of the route | a transformation, [as for an actor](graph-interactions.md#linking-two-held-items-of-one-holder) |
| Link between a held item (of the route or of a box) and a transformation | a line of the transformation |
| Actor dropped | a new last stop of the route, then the graph is arranged again; an actor already a stop changes nothing |
| Link between two boxes, an actor type, a scope or a route dropped | refused |
| Click on a box | selects the stops of its actor: rank, times and tags |
| Click in an empty place | selects the route, as it selects the actor or the item on their graphs |
| Delete on a box | takes its actor off the route, every stop of it, after confirmation; the actor stays in the model |

Stops are added here or from the network graph; the properties of the route do not list them. The menu of a flow takes it [off the route](#taking-a-flow-off-its-route).

### Toolbar, palettes and domains

- The toolbar has the buttons of the graph of an actor: context badge, domain filters, fit all, rearrange (the arrange command), flow direction, open, settings and delete from model. **Open** acts on a selected stop. Delete from model, and the Delete key, act on the model, after the usual confirmation, except on a box, as above.
- The palettes list items and item types of the domains of the route type, transformation types, flow types and tag styles.
- Domain filters work as on the other graphs.

### Reading it

`graph/describe_graph` gives the `route` of the graph of a route, and marks the actor nodes that are stops in outline. For every graph it says which edges are missing their route.

## Open Questions

- **The model is not published.** This note assumes that `route` of a flow is set on route-end flows too, and that a transformation between two held items of a route is allowed. If the module decides otherwise, the rows above that use them change.
- **Where a flow travels on a route with several stops** is not used to hide it leg by leg: a route is drawn or hidden as a whole. A route with many stops and one open actor may then draw its whole line for one flow. To revisit if models show it.
- **A missing route** is told by a sign in the label. A dedicated look (a badge or a tooltip on an edge) would need a change of the framework.
- **The assistant** on the graph of a route (current context, reading scope) is specified in [the context of the assistant](../../../ai-assistant-core/docs/spec/assistant-context.md).
