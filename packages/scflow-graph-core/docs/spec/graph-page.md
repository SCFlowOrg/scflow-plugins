# What A Graph Draws

This specification describes what a graph of the module `scflow:graph` draws with [`scflow:core` 4](../../../module-scflow-core/docs/spec/flow-model.md): an actor holds no actor, a scope only classifies actors, and a flow links two held items. The gestures are in [Interactions](graph-interactions.md). Routes, and the flows that travel on them, are in [Routes On Graphs](routes.md).

A graph shows the business model and stores only what the user decided about its look: its geometry and its settings. Everything else is read from the model each time the graph is drawn.

## The Contexts Of A Graph

*Definition.*

A graph shows the **network**, the **inside of one actor** or the [inside of one route](routes.md#the-graph-of-a-route).

- `flow_graph` has an optional relation `actor`, to a `scflow.actor`. It is empty for a graph of the network and of a route.
- A **network graph** draws every actor it was given, with the scopes as lanes.
- The **graph of an actor** draws what the actor holds and transforms, and the flows between its own held items. The actor itself is not drawn: the graph is its inside.
- Several graphs may have the same context: they differ by their domains, their orientation and their geometry.
- **Changing the direction of a graph mirrors its drawing**: lanes, nodes and curved edges swap sides, and changing it again gives the drawing back. The graph of a product is computed in its new direction.
- When the actor of a graph is deleted, the graph is deleted with it, with its nodes and edges. A graph never falls back to another context.

## Lanes

*Definition.*

A **lane** of a network graph is drawn for a scope. **An actor is never drawn as a lane**, and a lane holds no lane. The graph of an actor has no lane.

- `graph_lane` holds the group and the order of a lane, as `group` and `group_index`. A group only draws lanes together: it is not part of the business model.
- A lane holds the nodes of the actors of its scope, with their held items and transformations.
- A graph has at most one lane per scope, as it has at most one node per actor.
- A new lane is placed along the flows between its scope and the others.
- A lane that grows pushes the lanes it would newly cover, with their nodes: a lane that was entirely below a vertical lane goes further down, the others go further right. Horizontal lanes are the transpose.
- A lane has the look of its scope: the facet `graph_lane_style` of the scope gives the color, and the icon is the one of its scope type, when it has one.
- When a scope is deleted, its lanes leave with it; its actors stay, outside every lane.

## Nodes

*Definition.*

| Node | Drawn for | Where |
| --- | --- | --- |
| Actor | an actor, on a network graph | in the lane of its scope, or outside every lane |
| Held item | an `item_at_actor`, as many nodes as the user dropped | in its actor on a network graph, free on the graph of the actor |
| Transformation | a transformation of a drawn actor | in its actor on a network graph, free on the graph of the actor |

- **An item is drawn only as a held item.** There is no node of an item alone, and a flow always ends at held items.
- An actor node is never inside another actor node, and there is no node of a scope: a scope is only a lane.

## Open Actors

*Definition.*

On a network graph, an actor node is **open** when it shows content in its box, and **plain** otherwise.

- An actor opens when it transforms items (it has a transformation), or when it is **given** a held item: a person drops an item on it, or a held item is created for it other than by a flow alone.
- **An assistant opens no actor**: an actor that its change would open is [closed](#closed-actors) instead, and one already open stays open. When that change adds a transformation, or an input or an output of one, the [graph of the actor](#the-graph-of-an-actor) opens below the network, for the last actor changed. The network stays the graph in use. Nothing opens when the user works on the graph of an actor, a route or a product.
- An open actor shows every held item used by a flow or a transformation line, however it came to be: a gesture, an action, an assistant or an import. The order in which the model was described does not matter.
- A held item a person dropped stays shown even when nothing uses it yet.
- Any other actor stays a plain node: a flow that only carries an item from or to it reaches the actor itself.
- A graph already saved is not changed: an open actor gets what it lacks when a gesture, an action or an import next changes what it holds, or its flows.

## Content Of A Box

*Definition.*

A box **first drawn**, when its actor opens or its content is shown again, places what it holds in columns, **along the flows**, in the direction of the graph: a chain reads inputs, transformations, outputs.

- The order comes from the transformation lines of the actor, and from its flows with the outside. A flow with no level (depth 0) gives none; a reverse one is read backwards.
- What only comes in goes in the first column, what only goes out in the last, and what both comes in and goes out without a line in the middle.
- What nothing orders takes the free places. A box with nothing to order is a grid, as square as possible.
- **Nothing outside the box moves.** What would cover a node of its lane goes further down; the nodes of the other lanes do not count, as a lane that grows pushes them away. It stays under the header of its lane. Its lane grows to hold it; where another lane lies beyond a vertical lane, that lane keeps its width and the columns wrap, in reading order.
- A box already drawn is not laid out again: what is added to it takes the first free place.

## Closed Actors

*Definition.*

A user **closes** an actor on one graph with **Hide content**, and opens it again with **Show content**, to choose the level of detail of that graph. The choice is `graph_node.closed`: it belongs to the graph and changes nothing in the model.

- A closed actor draws no held item and no transformation, whatever adds one to it afterwards: a gesture, an action, an import or an assistant. Its flows reach the actor itself, and no transformation line is drawn.
- **Show content** draws its transformations and every item it holds: the ones its flows and transformation lines use, and the ones it was given.
- The plain node takes the middle of the box it had.
- Showing by name an item or a transformation of a closed actor (`graph/show`) opens it.
- An actor removed from a graph and shown again is not closed.
- The graph of a product closes its actors too: the box keeps its place and its flows reach the actor.
- **Nothing marks a closed actor**: every actor holds items, so a mark would only load the drawing.
- **Closing gives back the room.** The lanes and the nodes go back to where they were before the opening, as long as nothing on the graph was moved, added or removed since; with other actors still open, they are opened again from there. The places are remembered in memory only, not after a reload.

## The Graph Of An Actor

*Feature.*

- Its held items are ordinary held item nodes, with the look of their item type, and the name of the held item in their label so that two held items of one item stay apart.
- Its transformations are free nodes, linked to the held items by their lines.
- The flows between two of its held items are drawn between their nodes.
- A flow between the actor and another actor is **not drawn**, since its other end is not on the graph.
- The graph follows the model: what the actor comes to hold or transform is added to it, where the placement puts it.
- A position once set stays. Nothing pins a held item.
- Empty, it shows no message, nor do the graphs of a product and of a route: only the network graph does.

### Marks of the links to other actors

On the graph of an actor, a held item tells where it comes from and where it goes without the other actors being drawn. A mark stands on its upstream side for its entries and on its downstream side for its exits, with a dashed link to it.

- **Other actors**: a flow to or from another actor gives a mark with the name of that actor. With several actors, the mark shows their count then their names, which the tooltip gives in full when the mark cuts them. A click opens the graph of the named actor, or asks which one.
- **Source and demand**: each declaration has a mark of its own, distinct from that of another actor, so several on one held item are told apart. Selecting one shows its properties, and Delete removes it from the model, without confirmation.
- **Gap**: a side with no entry or no exit, judged on the whole model, is marked as missing.
- A mark is derived from the model, never stored: it keeps no position, is not resized or removed, and it follows the domain filters.
- **Redirecting**: a mark of other actors or of routes dropped on another held item of the same item moves the end of each of its flows there, in one undo step, with `scflow/update_flow`; a flow its route no longer serves leaves it. Dropped on a held item of another item it is refused, and anywhere else it goes back to its place. A mark of a source, a demand or a gap does nothing when dragged.
- **Moving an end of a link**: the selected edge of a flow or of a flow group has a handle near each end that another node may take: an actor, or a held item of the item of all its flows; a flow whose other end is on a route goes to the actors of its stops only. Every flow of the edge moves with `scflow/update_flow`, in one undo step.
- **Place**: level with the held item. When a link to the content of the graph would run through the marks of a side, they stand above or below that level, away from the way the link goes, so a mark is never read as a step of that link.

## Edges

*Definition.*

A flow is drawn, unless [its route stands for it](routes.md#route-edges), between the two nodes where its ends **fall back**: the held item, else its actor. An end that reaches no node is not drawn.

- A flow whose two ends fall on the same node is internal to it and is not drawn.
- The flows between the same two nodes, in either direction, of one flow type, or of one domain when they have none, make one edge. All the flows of an edge have the same type, so its look comes from that type.
- **What an edge shows**: its arrows, one when every flow goes the same way and two otherwise; its label, as its flow type chose, unless the graph hides labels; and, when it holds more than one flow, their number, such as `Delivery ×12`. With the items as label, the names of the first two or three, then `+n`. One edge may override the choice of the graph (`label_content`), and then also show the description of its flows or route: its first line, shortened, when they all have the same.
- **The label of an edge and the icon of a route leg** follow the first choice that applies: that of the record of the edge (`label_content`, `route_icon`); hidden on the graph (`flow_labels` or `route_labels` at `none`, `route_icons` off); that of its flow type or route type (the `graph` facet, same names), by default the type name and the icon.
- An edge has a record, with its geometry, only after the first edit of its geometry.
- **An edge with no record takes its shape from the positions**, and follows the nodes. Transformation lines are straight. Any other edge is first given a shape by the places of its two nodes (straight when they are aligned or when it goes against the direction of the graph, else a taxi). It then takes another one, straight or a taxi turning at the source, halfway or at the target, only if that one **crosses fewer lanes and nodes**, its ends and their lanes not counted. The edges between the same two nodes keep one shape.
- **The routing of the selected edges is set from the toolbar**: straight, taxi, curved or automatic. Automatic gives the shape back to the positions and keeps the rest of the geometry of the edge; shaping it by hand again fixes the path it is drawn with.

## Tag Groups

*Definition.*

A graph of the network or of an actor keeps the tags that group, in the order they were marked (`group_tags`). The graphs of a route and of a product group nothing.

- The nodes of one scope, or of one actor, whose first grouping tag is the same are drawn in one **box**, from two of them. A held item counts its own tags and those of its item.
- An edge that every member of a box has, to or from one end, is drawn once, to the box. An edge ending inside a member counts for it. Edges merge only with the same direction, flow type, route type and missing route; the others stay on their members.
- A member linked to every member of another box has one edge to that box. Two boxes linked in full have one edge between them.
- Boxes and merged edges are computed, never stored. A merged edge has no geometry record of its own: shaping it writes on every edge it stands for, and it is drawn with what their geometry has in common, the path only when each was shaped by hand. It selects and deletes what it stands for.
- Grouping moves nothing. Placement and arranging keep the actors of a group side by side.
- A box stands for its members: selecting or removing it selects or removes them, a drop on it is a drop on what holds it, and no link is drawn from or to it.

## Domain Filters

*Feature.*

A graph shows some flow domains. The choice is `flow_graph.domains`, saved with the graph; empty, it is every domain, or the domains of its items for the graph of a product. A new network graph is created showing the physical domain only; the graphs of an actor, of a route and of a product are created with no choice.

- **The toolbar** has one toggle button per flow domain, whether or not the model has something in it. The last domain shown cannot be turned off.
- A domain off hides its flows, routes and held items, with their transformation lines.
- **A transformation** stays while one of its lines is shown; one with no line stays.
- **An actor** with nothing in the shown domains is hidden: no held item, flow or [route edge](routes.md#domains-of-a-route-edge) in them. An actor with none of these is judged on the domains of its type. A lane the filter empties is hidden too; a lane with no node at all stays. In the graph of a product, an actor stays while its box shows something.
- **Changing the domains shown moves nothing that was visible.** What a domain brings back keeps its place; where it would cover something visible, it goes further down, to the first free place (not the graph of a product, which computes its layout). Projecting a graph moves nothing. The graph of a product is placed with every domain, so that its nodes keep their places.
- The network graph, the graph of an actor and the graph of a product are filtered alike. `graph/set_domains` writes the choice, and `graph/describe_graph` describes what is shown.

## The Palettes

*Feature.*

The palettes list what can be used in the active graph, whether or not it is drawn there yet. Those of the graph of a route are in [Routes On Graphs](routes.md#toolbar-palettes-and-domains).

| Section | Network | Actor | Product |
| --- | :-: | :-: | :-: |
| Actors and actor types | yes | no | yes |
| Items and item types | yes | yes | yes |
| Transformation types | yes | yes | yes |
| Flow types | yes | yes | yes |
| Routes and route types | yes | no | no |
| Scopes and scope types | yes | no | no |
| Tag styles | yes | yes | yes |

- Only the domains the graph shows are listed. What has no domain (transformation types, scope types, tags) is always listed.
- On the graph of an actor, only the items of the domains of its type are listed.
- An actor, item or route the graph draws stays listed, with a mark.
- On the graph of an actor, of a route or of a product, the palette of entities still lists every actor and route, whatever their domains, for a double-click to open their graph. Dropping one on the graph of an actor or of a route is refused.
- With one domain visible, a new type takes it. The item types are one section per domain shown, whose "+" creates a type of that domain: the domain of an item type is set at its creation.
- The palette of entities renames with F2. A scope dropped from it becomes a lane. Dropping an actor the model already has opens no name editor; creating one from a type does.
- With no graph open, the palettes list everything.

## Placement

*Feature.*

Nodes are placed before lanes, and lanes are fitted around what they receive.

- **The chain gives the levels.** Once the graph has a physical flow and no main domain is chosen, only the physical and service edges give levels and order the new lanes, because information and money flow both ways. An actor on none of them takes the mean level of those it exchanges with.
- **Lanes beside the chain.** A lane whose actors move nothing physical sits below the chain when it mostly exchanges money, above when it mostly exchanges information, over the column of its level. Horizontal lanes are ordered above, chain, below. A lane of a group stays in the chain. The creation of the first network also puts the lanes of the chain in one group, when there are several and a lane sits beside them. The arrange command does this, and so does the creation of the first network of a graph; what is added afterwards goes through the ordinary placement.
- A lane takes the nodes of its scope, and is sized to hold them.
- **The graph of an actor is one network.** Its held items and transformations are laid out together, along the edges between them. What receives nothing stands in the first column. A graph with a physical or service flow follows its direction; one without reads the other way, because information goes back up the chain. This applies when the graph is first filled and on the arrange command without cells.
- A position once set stays, as before. The placement of a created node writes nothing in the business model.
- A spreadsheet import places what it created, and only that, in the last selected graph of the network, created when there is none, in the transaction of the import: one undo removes it. Its preview offers both to place and not to, and proposes the placement first when that graph has no node and no lane. A plan that fails before the first write leaves the import in place, unplaced, with a warning; a failed write cancels the whole transaction.

## Reading A Graph

*Feature.*

`graph/describe_graph` describes a graph for someone who cannot see it. It gets:

- the `actor` of the graph, for the graph of an actor;
- the lanes, each with its scope;
- the nodes, with the lane of each;
- the edges, with the number of flows of each.

The description keeps its rule that keys are in the vocabulary of the actions, never ids of graph records.

## Transformations

- A transformation with inputs and outputs and a single one on either side is drawn as edges from each input to each output, joined at a junction: one arrow per output. With one input and one output it is one edge, whose junction shows on hover or selection.
- A transformation with several inputs and several outputs, or with none on one side, is a node.
- A graph may show any transformation as a node; the choice belongs to the graph. The model holds nothing about the drawing.

## Bill Of Materials Of A Product

*Feature.*

The graph of a product is drawn along its flows, or as the **bill of materials** of its items: `flow_graph.product_layout`, set by one toolbar button, pressed for the bill of materials (`graph/set_product_layout`).

- **A tree from the top**: each followed item, and below it what the transformations that make it consume, those of routes included. A component used in two places is repeated under each. An item already among its ancestors is shown once more and not opened again.
- **Flows are not drawn.** They tell where a consumed item is made or comes from, however many steps it takes.
- **Each item tells who makes it**, the actor or the route, or where it comes from when nothing makes it. The link to a component made or coming from elsewhere than where it is consumed is dashed.
- **Variants**: an item obtained with different sets of components, coming as it is among them, has one branch node per set, naming who does it.
- Physical items only, whatever domains the graph shows; upstream or downstream does not apply. No quantity: the model has none.
- **Read only**: no link, drop, move or deletion. A click selects the item or the transformation.
- Positions are computed at each read, as for the flows.

