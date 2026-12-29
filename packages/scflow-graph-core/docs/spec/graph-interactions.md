# Interactions On A Graph

This specification describes how a user, and an assistant, move between graphs and change what they show. What a graph draws is in [What A Graph Draws](graph-page.md). The gestures on routes and on the graph of a route are in [Routes On Graphs](routes.md). The model rules it relies on are in the [flow model](../../../module-scflow-core/docs/spec/flow-model.md).

## Opening The Graph Of An Actor

*Feature.*

A graph opens as a tab **only on an explicit command**.

- **The command "Open"**, a magnifying glass, is active on a selected actor. It opens the graph of that actor. A double-click on the node of an actor does the same, on a held item it opens the graph of its item, and on the edge of a route the graph of that route; on any other node it edits the text, as F2 does. A double-click on the card of an actor, a route or an item in the palette of entities opens its graph too. A double-click never renames a card of a palette or a lane: F2 does.
- **First opening.** The graph of the actor, with its view, is created at the first opening and never in advance. The view key is derived from the actor, so opening a graph that is already open gives the focus to its tab and creates nothing.
- **The content.** A graph of an actor that draws nothing shows the held items and the transformations of the actor when it is prepared or opened, placed as by the arrange command. The command "Open" also adds to a graph that draws something what the actor holds and the graph lacks, and leaves what is there where it is; preparing a graph again adds nothing, so what the user hid stays hidden until the next "Open".
- **Another graph of the same actor**, with other domains or another orientation, is made by a separate command. "Open" goes to the first graph of the actor.
- **The tab** takes the name of its actor as its title. There is one detail tab: a graph opened with "Open" takes the place of the one opened before it, and the first one opens under the tab it was opened from. A tab the user moved elsewhere stays, and the next "Open" makes a new detail tab. A graph already in a tab only takes the focus.
- A graph survives the closing of its tab.
- When the actor of a graph is deleted, its graph is deleted with it, and an open tab of that graph closes.

## The Content Of An Actor

*Feature.*

**Hide content** and **Show content** act on the selected actors of a graph, as [Closed Actors](graph-page.md#closed-actors) says. They are not **Open**, which opens the graph of the actor. Each is one undo step (`graph/set_actor_content`), from one toolbar button with an eye: it shows while a selected actor has content it does not show, and hides, with a crossed eye, once all of them show theirs. It is off otherwise, and its title names the action. The properties of an actor selected on a graph also offer **Show content**, among the look of its node, when the actor has content. The graph has no context menu on nodes.

## The Toolbar Of A Graph

*Feature.*

Each kind of graph has its own buttons, grouped by what they act on, in this order:

1. What the graph shows: context badge, add or remove a product, upstream or downstream, domain filters.
2. Layout: rearrange, flow direction, lane orientation.
3. Screen: fit all, settings.
4. Selection: open, hide or show content, remove from graph.
5. Model: delete from model.

A button that does not apply to the kind is absent. The graph of a route is in [Routes On Graphs](routes.md#toolbar-palettes-and-domains).

| Button | Network | Actor | Product |
| --- | :-: | :-: | :-: |
| Context badge, domain filters, fit all, rearrange, flow direction, open, settings | yes | yes | yes |
| Hide or show content | yes | no | yes |
| Lane orientation | yes | no | no |
| Upstream, downstream, both; add or remove a product | no | no | yes |
| Remove from graph | yes | no | no |
| Delete from model | yes | yes | yes |

- **Rearrange** is the layout of the application, which moves the nodes inside their lanes; the graph of an actor, which has no lane, has a button of its own that runs the arrange command. The graph of a product is computed, so it is always arranged.
- **Remove from graph**, and the Delete key, take the selected nodes and lanes off the graph of the network; the model is unchanged.
- **Delete from model** asks for a confirmation with what goes with it. In the graph of an actor and of a product, the Delete key runs it.
- The graph of a product follows at least one item.

## Moving Actors

*Feature.*

A move changes the `scope` of an actor: into a lane it takes its scope, out of every lane it has none. No move is refused because of flows. An actor dropped on another actor lands beside it.

## Creating

*Feature.*

- **An actor created in a lane** takes the scope of the lane; one created outside every lane has no scope.
- **The graph of an actor takes no actor and no scope**: a gesture that would create one is refused.
- **A flow** is created between two held items. The gesture between two actors [that show no held item creates a route instead](routes.md#linking-two-actors). Another gesture between two actors, or between two held items of two actors, uses `scflow/create_flow` with the actors and the item, which holds the missing held items. Two held items of one actor are not linked by a flow: [the gesture creates or completes a transformation](#linking-two-held-items-of-one-holder).
- **A flow type** dropped on an edge is given to its flows (a line, a group, or the flows of a route leg), in one undo step. While a flow type is selected in the type palette, a flow drawn on the graph or created by dropping an item on an edge takes it; a gesture without an item then picks an item of its domain. A type of another domain is refused with the reason.
- **An item dropped on the graph of an actor** is held by that actor. On a network graph, an item dropped outside every actor is refused.
- Deleting a scope from the model asks the impact; removing its lane from the graph of the network does not.

## Selection And Properties

*Feature.*

- **A click on a node selects one object**: the actor, the transformation or, for a product, the item held at the actor. The item of a product is a section of its properties, not a second selection.
- **What the graph alone keeps is on its own tab, In this graph**, next to Properties, with no checkbox to unfold it: the text size of a node and whether an actor shows its content; the routing, label placement, font size, turn direction, parallel rank, gap, layout correction and levels of an edge. The bend and the curve have no field: the handle of the edge sets them. The settings of the graph as a whole stay among the properties.
- **The panel of an actor shows first what changes often.** The rest is behind a checkbox of its section, unchecked at first and kept while the application runs. An actor selected on a graph shows its name, type, scope and tags; **Details** adds its other properties. Its held items and transformations have no table there: the graph of the actor draws them. An actor selected in a table keeps all its fields. In the same way, a route selected on a graph has no table of its held items and transformations, which its graph draws; it keeps its stops.
- The tables, forms and the spreadsheet designate a held item by its actor, its item and its name when it has one. A flow is designated by its two held items.

## The Assistant On The Page

*Feature.*

The assistant works on the page of the graph that is active. The details of its context are in [the context of the assistant](../../../ai-assistant-core/docs/spec/assistant-context.md). The graph of an actor changes the default actor of what it reads and creates, and never limits it.

## Linking Two Held Items Of One Holder

What happens inside one actor or one route is a transformation. The produced side decides, as in a bill of materials.

| Gesture | Effect |
| --- | --- |
| A to B, no transformation of the holder producing B | a new transformation from A to B |
| A to B, exactly one producing B | A is added to its inputs |
| A to B, several producing B | a new transformation |
| A to a junction or a transformation node | A is added to its inputs |
| A junction or a transformation node to C | C is added to its outputs |

- A new transformation is named after the item produced, numbered when the name is taken, and has the type of the latest transformation of the holder.
- Another way to make a product starts by moving an input in the properties of the transformation, which list its inputs and outputs.
- An edge of a transformation selects the transformation and lights all its edges. Deleting it removes its line; a transformation left without input or output is deleted.
