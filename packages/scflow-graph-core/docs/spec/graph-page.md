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

A **lane** of a page is drawn for each of these, and for nothing else:

- a scope whose container is the scope of the graph (`parent_scope`), which is a **lane of a scope**;
- an actor that is in the scope of the graph and owns an interior, which is a **lane of an actor**. The lane shows the content of the interior.

The actors of the scope of the graph itself, those that own no interior, are nodes outside every lane.

- `graph_lane` gets the group and the order that `scope.group` and `scope.group_index` held in the previous model, as `group` and `group_index`. A group only draws lanes together: it is not part of the business model.
- The lane of an actor and the lane of a scope are alike in what follows. A lane holds the nodes of the actors that are in its scope and own no interior, the transformations of those actors and their held items, and the [scope nodes](#closed-scopes) of the scopes just below it.
- A graph has at most one lane per scope, as it has at most one node per actor.
- The order and the groups of the lanes are stored on the lanes. A new lane is placed along the flows between its scope and the others, as before.

### Look of a lane

- **A lane of a scope** has the look of its scope: the facet `graph_lane_style` of the scope gives the color, and the lane has no icon.
- **A lane of an actor** has the look of its actor and never a style of its own: the interior has no `graph_lane_style`, and the palette of the scopes lists only the scopes that are lanes. The header shows the icon of the actor type before the name, on the color of the type (`graph_node_style`), then of the first styled tag of the actor, as for the node of that actor on the page above. The body is a light tint of that color, computed when drawing and never stored.
- An actor type without an icon takes the default icon, so the header of a lane of an actor always has one.
- The lane of an actor has the same header gestures as the lane of a scope.

## Nodes

*Definition.*

A graph draws these nodes, each at most once per graph unless said otherwise:

| Node | Drawn for | Where |
| --- | --- | --- |
| Actor | an actor of the scope of the graph or of a lane, that owns no interior at this level | in the lane of its scope, or outside every lane |
| Held item | an `item_at_actor`, as many nodes as the user dropped | in the actor, as today |
| Transformation | a transformation of a visible actor | in its actor |
| Scope | a closed scope, see below | in the lane of its container |

- An actor that owns an interior below the first level of the page is drawn as an actor node, closed: its interior is opened on its own page.
- **An item is drawn only as a held item.** There is no node of an item alone, and a flow always ends at held items.
- The containers of actors are removed. An actor is never inside another actor node, `graph_node.collapsed` and the action `graph/fold_actor` are removed, and the parent of a node is no longer derived from `parent_actor`, which the model no longer has.
- `graph_node_kind` gets `scope`.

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
- **Look.** The color of the `graph_lane_style` of its scope, the icon of its scope type (none when the type has no icon), the standard size (`NODE_SIZE`, 120 by 60), and a label with the name and the number of actors it holds at any depth, such as `MAKE (7)`. A scope node always draws a scope that is a lane. An interior is drawn as an actor node, never as a scope node.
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

A page draws only the flows between its own nodes. On the page of an interior, the flows that reach the held items of the owner from the level above are **not drawn**, and nothing else leaves the page: by the rule `flow_stays_in_level` of the model, a flow joins two actors of one level, or an owner and an actor of the level of its interior. A page of the global scope or of a lane therefore has no flow beyond it, since the actors of the lanes below are reached by [scope nodes](#closed-scopes) and the lanes of actors.

- `show_external` of `flow_graph` is removed with `context_actor`: no page shows the actors of another level.
- The only trace of those flows is the mark of [Held Items Of The Owner](#not-yet-specified), for a later version.

## Placement

*Feature.*

Nodes are placed before lanes, as today, and lanes are fitted around what they receive.

- The levels of the placement are computed on the nodes of the page after the fall back above, so a scope node takes part with the edges that reach it.
- A lane takes the nodes of its scope, and is sized to hold them. The step between two levels no longer takes the width of the widest container, which no longer exists.
- A held item of the owner is placed with the others and then put in a lane as [Held Items Of The Owner](#held-items-of-the-owner) says.
- A position once set stays, as before. The placement of a created node writes nothing in the business model.

## Reading The Page

*Feature.*

`graph/describe_graph` describes the page for someone who cannot see it. It gets:

- the `scope` of the graph and, for an interior, its owner;
- the lanes, each with its scope or actor and its kind (`scope` or `actor`);
- the nodes, with the lane of each, and the `scope` nodes with their number of actors;
- the edges, with the number of flows of each and the real ends of the flows of an edge to a scope node.

The description keeps its rule that keys are in the vocabulary of the actions, never ids of graph records.
