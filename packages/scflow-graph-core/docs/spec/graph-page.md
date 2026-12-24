# The Page Of A Graph

This specification describes what a graph of the module `scflow:graph` draws once [`scflow:core` 3](../../../module-scflow-core/docs/spec/flow-model.md) is in place: scopes that form a tree, an actor that owns an interior, and flows that link two held items. It replaces the actor containers of the previous model. The gestures on a page are in [Interactions](graph-interactions.md).

A graph shows the business model and stores only what the user decided about its look: its geometry, its settings and the lane of the few nodes that no scope can give. Everything else is read from the model each time the graph is drawn.

## Page

*Definition.*

A graph is the **page** of one scope, its **scope**. The scope of a graph is the global scope unless the graph says otherwise.

- `flow_graph` gets a relation `scope`, to a `scflow.scope`, which is the global scope by default. It replaces `context_actor`. Any scope can be the scope of a graph: a lane of another scope, or the interior of an actor.
- A graph whose scope is the interior of an actor is the page of that actor, the **owner** of the page. A graph of the global scope, or of a scope that is a lane, has no owner.
- Several graphs may have the same scope, as several graphs of the global scope exist today: they differ by their domains, their orientation and their geometry.
- The page shows **one level**: the scope of the graph and the scopes just below it. What is deeper is closed, as [Closed Scopes](#closed-scopes) says.
- When the scope of a graph is deleted, the graph is deleted with it, with its lanes, nodes and edges. A graph never falls back to showing another scope.

## Lanes

*Definition.*

A **lane** of a page is drawn for each scope whose container is the scope of the graph (`parent_scope`), and for nothing else. A lane is always a scope that groups actors: **an actor is never drawn as a lane**.

The actors of the scope of the graph itself are nodes outside every lane, whether or not they own an interior.

- `graph_lane` gets the group and the order that `scope.group` and `scope.group_index` held in the previous model, as `group` and `group_index`. A group only draws lanes together: it is not part of the business model.
- A lane holds the nodes of the actors that are in its scope, the transformations of those actors and their held items, and the [scope nodes](#closed-scopes) of the scopes just below it.
- A graph has at most one lane per scope, as it has at most one node per actor.
- The order and the groups of the lanes are stored on the lanes. A new lane is placed along the flows between its scope and the others, as before.

### Look of a lane

- A lane has the look of its scope: the facet `graph_lane_style` of the scope gives the color, and the icon is the one of its scope type, when it has one.

## Nodes

*Definition.*

A graph draws these nodes, each at most once per graph unless said otherwise:

| Node | Drawn for | Where |
| --- | --- | --- |
| Actor | an actor of the scope of the graph or of a lane, with or without an interior | in the lane of its scope, or outside every lane |
| Held item | an `item_at_actor`, as many nodes as the user dropped | in the actor, as today |
| Transformation | a transformation of a visible actor | in its actor |
| Scope | a closed scope, see below | in the lane of its container |

- An actor that owns an interior is drawn as an actor node, with its held items and their flows. Its interior is opened on its own page; how the actors of an interior appear inside the box of their owner is not specified yet.
- **An item is drawn only as a held item.** There is no node of an item alone, and a flow always ends at held items.
- The containers of actors are removed. An actor is never inside another actor node, `graph_node.collapsed` and the action `graph/fold_actor` are removed, and the parent of a node is no longer derived from `parent_actor`, which the model no longer has.
- `graph_node_kind` gets `scope`.

## Open Actors

*Definition.*

An actor node is **open** when it shows content in its box, and **plain** otherwise.

- An actor opens when it transforms items (it has a transformation or a conversion), or when it is **given** a held item: a person drops an item on it, or a held item is created for it other than by a flow alone.
- An open actor shows every held item used by a flow, a conversion or a transformation line, however it came to be: a gesture, an action, an assistant or an import. The order in which the model was described does not matter.
- A held item a person dropped stays shown even when nothing uses it yet.
- Any other actor stays a plain node: a flow that only carries an item from or to it reaches the actor itself.
- A graph already saved is not changed: an open actor gets what it lacks when a gesture, an action or an import next changes what it holds, or its flows.

## Content Of A Box

*Definition.*

A box **first drawn**, when its actor opens or its content is shown again, places what it holds in columns, **along the flows**, in the direction of the graph: a chain reads inputs, transformations, outputs.

- The order comes from the conversions and transformation lines of the actor, and from its flows with the outside. A flow with no level (depth 0) gives none; a reverse one is read backwards.
- What only comes in goes in the first column, what only goes out in the last, and what both comes in and goes out without a conversion or a line in the middle.
- What nothing orders takes the free places. A box with nothing to order is a grid, as square as possible.
- **Nothing outside the box moves.** What would cover a node goes further down. Its lane grows to hold it; where another lane lies beyond a vertical lane, that lane keeps its width and the columns wrap, in reading order.
- A box already drawn is not laid out again: what is added to it takes the first free place.

## Closed Actors

*Definition.*

A user **closes** an actor on one graph with **Hide content**, and opens it again with **Show content**, to choose the level of detail of that graph. The choice is `graph_node.closed`: it belongs to the graph and changes nothing in the model.

- A closed actor draws no held item and no transformation, whatever adds one to it afterwards: a gesture, an action, an import or an assistant. Its flows reach the actor itself, and no conversion or transformation line is drawn.
- **Show content** draws its transformations and every item it holds: the ones its flows, conversions and transformation lines use, and the ones it was given.
- The plain node takes the middle of the box it had.
- Showing by name an item or a transformation of a closed actor (`graph/show`) opens it.
- An actor removed from a graph and shown again is not closed.
- **Nothing marks a closed actor**: every actor holds items, so a mark would only load the drawing.

## Held Items Of The Owner

*Definition.*

On the page of an actor, the actor is not drawn: its page is its inside. The held items of the owner are drawn as ordinary held item nodes, with the look of their item type, and the name of the held item in their label so that two held items of one item stay apart.

- They are free nodes, not in the node of an actor, since the owner is not a node of the page. They have edges to the actors of the page like any held item, and no more border or frame.
- **Position.** They are placed by the levels of the page like any node: a held item with only outgoing flows is a source, in the first column, and one with only incoming flows is in the last. Nothing pins them.
- **Lane.** When the interior has lanes, a held item of the owner may be in one. The lane is **presentation**, not model: `graph_node` gets an optional relation `lane`, to a `scflow.scope`, that is read only for the held items of the owner and ignored for every other node, whose lane is derived from the model. The placement writes it with the lane of the neighbours of the held item when they all share one, and leaves it empty otherwise, for instance when the item feeds two lanes. A drop of the held item in a lane writes it. The model gives no scope to a held item.
- A page of the global scope, or of a lane, has no held item of an owner.

### Not yet specified

A mark on those held items, derived and never stored, that tells that they are linked to the outside, with a tooltip of where they are linked, and a click to the page above. It is for a later version.

## Closed Scopes

*Definition.*

A scope below the first level of the page is closed, and drawn as a **scope node**: a node of kind `scope`, one per scope and per graph, in the lane of its container.

- A scope node has **no held item and no flow of its own**. The flows of the actors it holds, at any depth, are drawn to it.
- **Look.** The color of the `graph_lane_style` of its scope, the icon of its scope type (none when the type has no icon), the standard size (`NODE_SIZE`, 120 by 60), and a label with the name and the number of actors it holds at any depth, such as `MAKE (7)`. A scope node always draws a scope that is a lane. An interior is never a scope node: its owner is drawn as an actor node.
- **Opening it** opens the page of its scope, with the command of [Interactions](graph-interactions.md#opening-a-page).
- The node is created when the scope appears in the page, by a gesture, an import or an action, and leaves with its scope.

### Edges to a closed scope

A flow is drawn between the two nodes where its ends **fall back**. An end falls back along this chain, and stops at the first node that is visible: the held item, its actor, the closed scope that holds the actor, and so up the containers.

- A flow whose two ends fall on the same node is internal to it and is not drawn.
- **Grouping** keeps its rule on two visible ends, each an actor, a held item or a scope node. The flows between the same two nodes, in either direction, of one flow type, or of one domain when they have none, make one edge. All the flows of an edge have the same type, so its look comes from that type.
- **What an edge shows**: its arrows, one when every flow goes the same way and two otherwise; its label, as the graph chose (the type, the items or nothing); and, when it holds more than one flow, their number, such as `Delivery ×12`. With the items as label, the names of the first two or three, then `+n`.
- **The table of the flows of an edge**, in the properties, gets the two real ends of each flow: the held items hidden in the scope. It is where a user finds out where an edge really goes.
- **A leg of a route** whose stop is hidden falls back the same way. A leg between two stops that fall on the same node is not drawn.
- An edge has a record, with its geometry, only after the first edit of its geometry, as today. The key of an edge to a scope node is the scope node, as for an actor.

## Flows Beyond The Page

*Definition.*

A page draws only the flows between its own nodes. On the page of an interior, the flows that reach the held items of the owner from the level above are **not drawn**, and nothing else leaves the page: by the rule `flow_stays_in_level` of the model, a flow joins two actors of one level, or an owner and an actor of the level of its interior. A page of the global scope or of a lane therefore has no flow beyond it, since the actors of the lanes below are reached by [scope nodes](#closed-scopes).

- `show_external` of `flow_graph` is removed with `context_actor`: no page shows the actors of another level.
- The only trace of those flows is the mark of [Held Items Of The Owner](#not-yet-specified), for a later version.

## Transformations Of The Owner

*Feature.*

The transformations of the owner of an interior are free nodes on its page, as its held items are, linked to them by their lines. Each is placed between the items of its lines, and goes in a lane when they are all in it. Opening the page also draws the transformations of its actors, which opens them; an actor the user closed stays closed.

## Placement

*Feature.*

Nodes are placed before lanes, as today, and lanes are fitted around what they receive.

- The levels of the placement are computed on the nodes of the page after the fall back above, so a scope node takes part with the edges that reach it.
- **The chain gives the levels.** Once the page has a physical flow and no main domain is chosen, only the physical and service edges give levels and order the new lanes, because information and money flow both ways. An actor on none of them takes the mean level of those it exchanges with.
- **Lanes beside the chain.** A lane whose actors move nothing physical sits below the chain when it mostly exchanges money, above when it mostly exchanges information, over the column of its level. Horizontal lanes are ordered above, chain, below. A lane of a group stays in the chain. The creation of the first network also puts the lanes of the chain in one group, when there are several and a lane sits beside them. The arrange command does this, and so does the creation of the first network of a graph; what is added afterwards goes through the ordinary placement.
- A lane takes the nodes of its scope, and is sized to hold them. The step between two levels no longer takes the width of the widest container, which no longer exists.
- **An interior with no lane is one network.** Its actors and the items and transformations of its owner are laid out together, along the edges between them. What receives nothing stands in the first column. A page with a physical or service flow follows the direction of the graph; a page without one reads the other way, because information goes back up the chain. This applies when the page is first filled and on the arrange command without cells.
- A held item of the owner is placed with the others and then put in a lane as [Held Items Of The Owner](#held-items-of-the-owner) says.
- A position once set stays, as before. The placement of a created node writes nothing in the business model.
- A spreadsheet import places what it created, and only that, in the graph of the active view, created when there is none, in the transaction of the import: one undo removes it. Its preview offers both to place and not to, and proposes the placement first when that graph has no node and no lane. A plan that fails before the first write leaves the import in place, unplaced, with a warning; a failed write cancels the whole transaction.

## Reading The Page

*Feature.*

`graph/describe_graph` describes the page for someone who cannot see it. It gets:

- the `scope` of the graph and, for an interior, its owner;
- the lanes, each with its scope;
- the nodes, with the lane of each, and the `scope` nodes with their number of actors;
- the edges, with the number of flows of each and the real ends of the flows of an edge to a scope node.

The description keeps its rule that keys are in the vocabulary of the actions, never ids of graph records.
