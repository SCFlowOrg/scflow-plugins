# Creating and editing routes: proposal

A proposal, implemented in part: what is in [Routes On Graphs](spec/routes.md) is the behavior in force, and the rest is not implemented. The model is in the flow model of `@scfloworg/core`.

## Creating a route

### From two actors

A link between two actors that has no suitable route type offers to create one, because refusing the gesture leaves the user with no way forward. It applies when the model has no route type, when none shares a domain with both actors, or when the type selected in the palette does not fit. A list of suitable types also ends with **New type…**.

The dialog asks for a name and one domain, both pre-filled: *Transport*, *EDI*, *Payment* or *Service* after the domain. `DialogService.form` gives the text field and the single choice; further domains are added in the properties of the type. One undo step covers the type, the route and its stops.

With no domain common to the two actors, the gesture is refused with the domains of each, because no flow can link them.

### Empty, then built on its graph

- A route type dropped on the background of a network graph creates a route with no stop and no flow, and opens its graph.
- **New route…** in the context menu of the background does the same, and asks for the type.

A route with fewer than two stops has no edge on a network graph. It stays in the entity palette, where a double-click opens its graph.

### Missing routes

A command creates the missing routes of the selection, or of the whole graph. It makes one route per pair of actors and domain, bidirectional when flows go both ways: the goods and the empty packaging between a plant and a customer share a truck, and their orders take an EDI link. It builds no tour with several stops. It shows a preview before applying: the pair of actors, the number of flows, the route reused or created, and its type. One undo step covers it. The logic belongs to an action of `@scfloworg/core`, next to `scflow/inspect_missing_routes`, so that the assistant uses it too.

A route is proposed, never created implicitly, because the model creates no route when a transported flow is created. The proposed route or type is the first of:

1. an existing route that serves the two actors with a compatible type;
2. the type selected in the palette;
3. the type most used in the model for the domain of the item;
4. the only compatible type, else a choice.

The flow type does not choose the route type: it says what the flow means, not how it travels.

A flow created with no route asks nothing: it shows the `⚠`.

## Lead times

Each stop has a time counted from the departure of the route, such as +1 day 4 hours, and the schedule of the route gives the departures. The same form serves a weekly tour, a daily shuttle and a link with no fixed departure. Lead times are the differences between these times and are not entered, so that a change of the itinerary leaves no stale value. A lead time is unknown when one of its two stops has no time.

## Route badge and highlight

A flow shows a badge with the icon of its route type, or `⚠` with no route.

- `icon` is a property of `graph_route_style`, set by `graph/style_route_type` and in the properties of the route type. It takes the icons of the other types. The look of a flow type does not get it.
- With no icon chosen, the domain gives one: `truck` (physical, which wins over the others), `server` (information), `banknote` (financial), `handshake` (service).

A second step adds a highlight on selection: a flow lights its route between its source and its destination, and a route lights its stops and flows. A route hidden because its flows are shown on items is drawn while highlighted.

## Simpler property panels

- The panel of a route has no table of stops, held items, transformations or flows.
- The panel of a flow has no route field.
- The panel of a group of flows has no list to create or set a route.

A flow is put on a route by dropping a route of the palette on it, or through the badge or the context menu: the routes that serve the flow, **New route…** and **Remove from route**. A route that does not serve the flow, or whose domains do not fit, is refused with the reason.

## The graph of a route: an itinerary

The route is built and maintained on its graph. The itinerary is the only view of this graph, with no free layout, because one view is simpler to read and to build.

### Layout

- The stops are in order from left to right, one box per stop. An actor visited twice has two boxes.
- A round trip shows its return to the start as its last stop, as the model stores it.
- The legs are drawn between the boxes, with their lead time, or `?` when unknown. A leg is a thick pale line in the color of the route type, to tell it from a flow. The icon of the route type stands once, at the start.
- Under each stop is the cumulated lead time, unknown after a leg with none.
- Items and flows are drawn under the legs. Held items and transformations of the route are in a band below them.
- The schedule of the route is in the title, and each stop shows its own.

A flow can name the stop where it is loaded and the stop where it is unloaded, so that a route visiting an actor twice says at which visit. This changes the model in `@scfloworg/core`. A flow that names none is loaded at the first stop of its source that a stop of its destination follows, and unloaded at the first such stop.

### Bidirectional routes

A toggle **Outbound / Return**, on bidirectional routes only, shows one direction at a time.

- Return reverses the stops, so time always runs from left to right. The numbers of the stops do not change, and the cumulated lead time starts again from zero.
- Each direction shows its flows, and a bidirectional flow is in both. The toggle tells the number of flows. Held items and transformations tied to no flow are in both.
- Stops are edited in both directions.

### Gestures

| Gesture | Result |
| --- | --- |
| Actor dropped at the end | a new stop |
| Actor dropped on a leg | a stop inserted there |
| Stop dragged along the line | the order changes |
| Delete on a stop | the stop is removed, the actor stays in the model |
| Link between two held items | a flow of the route |
| Delete or menu on a flow | removed from the route, or deleted, as chosen |

A change after which the route no longer serves a flow is refused and names the flow.

### Properties by selection

| Selection | Shown |
| --- | --- |
| Nothing | name, type, schedule, bidirectional, description, tags |
| Stop | actor, rank, schedule, lead time from the previous stop, cumulated time, items loaded and unloaded |
| Leg | its lead times in both directions, read only |
| Flow | item, flow type, stops of loading and unloading |

## Changes to the behavior in force

[Routes On Graphs](spec/routes.md) differs on these points: the graph of a route does not draw the route, shows each stop actor once, takes no stop, and Delete there deletes from the model.

## Open points

- **The time of a stop in the model.** `@scfloworg/core` stores `lead_time` and `reverse_lead_time` on the stop, and no time from the departure.
- **Return times of a bidirectional route.** Proposed: they mirror the outbound ones, in grey, until entered.
- **Waiting at a stop.** One time per stop does not tell the arrival from the departure. Proposed: the time is the arrival, and waiting is not modelled.
- **Badge.** It is a real icon on the edge, which an edge of the graph does not have, so it needs a change of `scflow-framework` first: an icon on `GraphEdge`, drawn at its middle from the shared shell icons, and a click on it reported apart from a click on the edge.
- **New route… on the background.** A graph has no context menu for its background or its nodes. Proposed: a toolbar button, until the framework has one.

## Framework support

Read from the types of `plugin-api` and the framework documentation on graphs, not tried in the application.

| Need | Support |
| --- | --- |
| Select a leg or a flow, menu on edges | yes: `edgeSelectEvent`, `edgeContextMenu` |
| Highlight | yes without a change: `selectedIds` for what is lit, a grey `color` for the rest; `chainId` lights the legs of a route |
| Drag a stop to reorder | yes: the move is reported, and the graph is redrawn from the model |
| Actor dropped on a leg, Delete on a stop | yes: drop on an edge, `removeEvent` |
| One box per stop, held items inside | yes: nodes are identified by the plugin and nest with `parentId` |
| Positions | computed from the order of the stops, so none is stored |
| Direction toggle, form dialog | yes: toolbar button, `dialogs.form` |
| Clickable badge with a shell icon on an edge | no |
| Context menu of the background or of a node | no |
