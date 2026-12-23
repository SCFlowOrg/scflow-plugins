# Interactions On The Pages Of A Graph

This specification describes how a user, and an assistant, move between the pages of a graph and change what they show. What a page draws is in [The Page Of A Graph](graph-page.md). The model rules it relies on are in the [flow model](../../../module-scflow-core/docs/spec/flow-model.md).

## Opening A Page

*Feature.*

A page opens as a tab **only on an explicit command**. Nothing opens by itself: creating an interior, by a gesture, an action, an import or an assistant, opens no tab and creates no graph.

- **The command "Open"**, a magnifying glass, is active on a selected actor, lane or [scope node](graph-page.md#closed-scopes) and, once it exists, offered in the tree explorer of the model. It replaces the command "Open actor detail graph".
- **Opening an actor that has no interior creates it** (the scope of the actor), then opens it. There is no separate command to create an interior. Creating it changes neither the place nor the flows of its owner on any page.
- **First opening.** The graph of the scope, with its view, is created at the first opening and never in advance, so a model with fifty interiors has no fifty graphs. The view key is derived from the scope, so opening a page that is already open gives the focus to its tab and creates nothing.
- **The content.** A page of a scope other than the global one that draws nothing shows the content of its scope when it is prepared or opened: its lanes, their actors, the [scope nodes](graph-page.md#closed-scopes) and the held items of the owner, placed as by the arrange command. The command "Open" also adds to a page that draws something what its scope holds and the page lacks, and leaves what is there where it is; preparing a page again adds nothing, so what the user hid stays hidden until the next "Open".
- **Another graph of the same scope**, with other domains or another orientation, is made by a separate command. "Open" goes to the first graph of the scope.
- **The tab** opens under the tab it was opened from, as detail tabs do today, and takes the qualified name of its scope as its title, such as `France / Lyon`, which tells where the page is. The page above stays visible beside it.
- A graph survives the closing of its tab, as today.
- When the scope of a graph is deleted, its graph is deleted with it, and an open tab of that graph closes. A tab never shows another scope instead.

## The Content Of An Actor

*Feature.*

**Hide content** and **Show content** act on the selected actors of a graph, as [Closed Actors](graph-page.md#closed-actors) says. They are not **Open**, which opens the page of the interior. Each is one undo step (`graph/set_actor_content`), from one toolbar button with an eye: it shows while a selected actor has content it does not show, and hides, with a crossed eye, once all of them show theirs. It is off otherwise, and its title names the action. The properties of an actor selected on a graph also offer **Show content**, among the look of its node, when the actor has content. The graph has no context menu on nodes.

## Moving Actors

*Feature.*

A move changes the `scope` of an actor.

- **Between two lanes of one level**, or out of every lane into a lane, is always allowed: no flow leaves the level.
- **Across levels**, into the interior of an actor or out of one, is refused when it makes a flow of the actor, or a leg of a route, leave its level. The model refuses it at the end of the transaction, with the rule `flow_stays_in_level` and the check of `scflow/update_actor` on the legs, and **the graph does not repeat the rule**.
- The refusal is shown by the existing mechanism of refusals, which names the flows. A sentence is added that says what to do: hold an item at the owner and link the flows through it, or move the flows first.
- A page shows one level, so a drag never crosses it. Such a move is made from the properties of the actor (its `scope`), by dropping the actor on an actor with an interior or on a scope node, or by cut and paste between two tabs.
- **Dropping on a scope node** moves the actor into that scope when the level does not change, and is refused like any move otherwise.
- A gesture that moves an actor and reconnects its flows through held items of the owner, with the choice of one shared held item or one per flow, is for a later version. An assistant does it today in one `actions_batch`: the rule is checked at the end of the transaction.

## Creating

*Feature.*

- **An actor created in a lane** takes the scope of the lane.
- **An actor created outside every lane** takes the scope of the graph.
- **A flow** is created between two held items. The gesture between two actors, or between two held items, uses `scflow/create_flow` with the actors and the item, which holds the missing held items. A gesture from the held item of the owner is the same.
- **A flow type** dropped on an edge is given to its flows (a line, a group, or the flows of a route leg), in one undo step. While a flow type is selected in the type palette, a flow drawn on the graph or created by dropping an item on an edge takes it; a gesture without an item then picks an item of its domain. A type of another domain is refused with the reason.
- **No flow is created on a scope node.** A flow ends at a held item, and a scope node has none: the gesture is refused with the message "Open the scope to link its actors".
- **A held item of the owner** is created by dropping an item on the page of an interior, outside every actor, which holds it at the owner. The page of the global scope, or of a lane, has no owner, and the drop is refused.
- **Deleting** a scope node deletes nothing in the model: the gesture is not offered. Deleting a lane asks the impact on the model, as before.

## Selection And Properties

*Feature.*

- **A click on a node selects one object**: the actor, the scope, the transformation or, for a product, the item held at the actor. What the graph alone keeps of the node (its text size) is a section of its properties, **Look on this graph**, and the item of a product is another. Neither is a second selection.
- **The panel of an actor or of an edge shows first what changes often.** The rest is behind a checkbox of its section, unchecked at first and kept while the application runs. An actor selected on a graph shows its name, type, scope and tags; **Details** adds its other properties, its held items and transformations, and its text size on this graph. An edge shows its routing, label placement and font size; **Advanced** adds its turn direction, parallel rank, gap, layout correction and levels. The bend and the curve have no field: the handle of the edge sets them. An actor selected in a table keeps all its fields.
- Selecting an edge to a scope node selects its flows. Deleting it asks for the impact and gives the number of flows, as for a grouped edge.
- The properties of such an edge list its flows with their real ends, as [The Page Of A Graph](graph-page.md#edges-to-a-closed-scope) says.
- The tables, forms and the spreadsheet designate a held item by its actor, its item and its name when it has one. A flow is designated by its two held items.

## The Assistant On The Page

*Feature.*

The assistant works on the page of the graph that is active. The details of its context are in [the context of the assistant](../../../ai-assistant-core/docs/spec/assistant-context.md). A change of the graph changes the default scope of what it reads and creates, and never limits it.
