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
- A spreadsheet import shows its preview with **Import and place in the graph**,
  proposed first when the graph is empty, and **Import**, proposed first when it
  already shows something. Placing adds what the import created to the graph, and
  one undo removes it.
- Drag from an actor to another when **neither shows a held item** to create a
  **route** between them: see [Flows between two actors, and routes](#flows-between-two-actors-and-routes).
- From or to a held item, or with an actor box that shows held items, the same
  gesture creates a flow. A flow links two held items and always carries an item:
  the gesture uses an item of the two actors, and does nothing when there is none.
- Every change is one undo step.

## Arrange and read

- Move a node to place it; the layout button arranges the lanes for you.
- Lanes follow the orientation of the graph. A new horizontal lane is 1200 long;
  horizontal lanes share one left edge and one length, and a lane that grows
  pushes the lanes below it down. The lanes of one group always touch.
- A new graph has its grid on, with cells of 20.
- An actor never contains other actors. **Open** on an actor shows its inside on
  a graph of its own: see [[scflow-plugin/graph-pages]].
- An actor **opens** when it transforms items, or when you drop an item on it:
  its box then shows every item it holds that a flow or a transformation uses.
  An item you dropped stays even when nothing uses it yet. Other actors stay
  plain nodes, and their flows reach the actor itself.
- A box drawn for the first time, or shown again, reads along the flows, in the
  direction of the graph: what comes in, then the transformations, then what goes
  out. Items with no link take the free places. The other nodes do not move: the
  content goes down if it needs room, and in a narrow lane with another lane beyond
  it, the chain wraps onto several rows. What you add to a box already drawn takes
  the first free place.
- The eye button of the toolbar, or **Show content** in the properties of the actor, hides and shows that content on this graph. **Hide content** closes its box:
  its flows then reach the actor, and what you add to it later is not drawn.
  **Show content** draws its transformations and every item it holds. The model
  does not change, and other graphs keep their own choice.
- Select a node or an edge to edit its properties in the right panel. A click on
  a node selects one object, and a product in an actor also shows its item.
- What belongs to this graph only is on the **In this graph** tab, next to
  **Properties**: the text size of a node (and whether an actor shows its
  content), and the line of an edge, its label placement, text size, elbow
  direction, order among parallel edges, gap and layout correction. The bend
  and the curve are set by dragging the handle of the edge.
- The panel of an actor shows its name, type, scope and tags. Check **Details**
  for its description, location, held items and transformations.

## Palettes

Both palettes, **Types** and **Entities**, follow the active graph: they list
what can be used in it, in the domains it shows. A graph of an actor lists no
actor, scope or route, and only the items of the domains of its type. A graph of
a route does the same with the domains of its route type. The graph
of a product lists no route and no scope type. An actor, item or route already
drawn has a **✓**. With one domain visible, a new type takes it. With no graph
open, the palettes list everything.

## The toolbar and removing

A graph has the buttons of its kind. **Remove from graph** (network only, and the
Delete key) takes the selected actors, items or lanes off this graph: the model
keeps them. **Delete from model** (trash) removes them everywhere, after a
confirmation; on the graph of an actor, of a route or of a product, the Delete
key does that.
**Rearrange** lays the graph out again.

**The marks of an actor's graph** say where each item comes from and goes to:
another actor (its name, or a count and the names; click to open its graph), a
source or a demand, or a red gap when nothing brings it in or takes it out. When
a link to the content of the graph would run through them, the marks move above or
below the level of their item.

**To redirect flows**, drag the mark of an actor or of a route onto another held
item of the same item: every flow of the mark then ends there, and keeps its
notes. One Undo takes it back. A flow that its route no longer serves leaves it.

You can also **move an end of a link**: click a link that draws flows, then drag
the round handle near one of its ends onto another actor, or onto a held item of
the same item. Only a node that can take the end lights up. A grouped link moves
all its flows. An actor that does not hold the item starts holding it. A link
too short on screen shows no handle: zoom in.

**The marks of routes** say that a flow takes a held item into a route, or brings
it from one: the mark names the route, and a click opens its graph. On the graph
of an actor, every such flow has one. On the network, they stand in the box of an
actor when the route is not drawn.

## Flow domains

The toolbar of a graph has one button per flow domain of the model: **physical**,
**information**, **financial**, **service**. All are on at first; turn one off to
hide its flows and held items. A transformation stays while one of its links is
shown, an actor with nothing in the shown domains is hidden, and the lanes stay.
Nothing moves: only arranging the graph again lays out what is shown. The choice
is saved with each graph. The graph of a product starts with the domain of its
items only.

## Flows between two actors, and routes

- The flows without a route of **one flow type** between two actors are drawn as
  **one edge** (flows without a type are grouped by domain). It has one arrow when
  they all go one way, two when some go the other way. Select it to see all its
  flows in the right panel, where a row opens one flow. A flow drawn between two
  item boxes keeps its own line.
- A flow between two actors with no route is **missing its route**: its label
  starts with **⚠**, and the panel of its edge says so.
- A **route** says how flows travel (a shuttle, a weekly round trip). It is drawn
  as its legs, one edge per pair of consecutive stops; selecting a leg selects
  the route. Its schedule is edited in the right panel; its stops and its flows are
  those of its graph.
  A route whose flows are all drawn from or to held items is hidden: its flows
  are drawn between them.
- Drag from an actor to another, neither showing a held item, to create a route
  with these two stops. It takes the route type selected in the type palette,
  else the one that shares a domain with both actors, or the one you pick.
  When no type fits, or from **New type…** at the end of the list, you give the
  name and the domain of a new one. Actors with no domain in common are not
  linked.
- Drop a **route type** on the background of the network to create a route with
  no stop and no flow: its graph opens.
- Create a route by dropping a **route type** from the type palette on an actor:
  the route starts with a stop there. Select several actors first (Ctrl-click,
  in order) and drop on one of them to create a round trip through them. Drop
  a route from the entity palette on an actor to add a stop.
- Drop an item, or an item type to create a new item, on an edge to create a flow carrying it between the same
  actors, on the route for a leg, whose type must allow the domain of the item. Drop a route type on a grouped edge to put all
  its flows on a new route.
- Drop a **route** from the entity palette on a flow or a grouped edge to put
  all its flows on it. A route that cannot take one of them is refused and
  changes none.
- Drop a **flow type** on an edge to give it to its flows. While a flow type is
  selected in the type palette, a new flow takes it. A type of another domain is
  refused, with the reason.
- Right-click a grouped edge to **turn it into a route**, and a flow that
  travels on a route to **remove it from the route**: the flow is kept.

## Transformations

What happens inside one actor or one route is a transformation.

- Drag from one of its held items to another: the item you end on is what the
  transformation produces. If one transformation already produces it, the item
  you start from becomes one more of its inputs; else a new one is created.
- A transformation with a single input or a single output is drawn as arrows
  that meet at a junction; with one of each, a single arrow. With several on
  both sides, it is a node.
- Drop on the junction to add an input, or drag from it to add an output.
- Click an arrow to select its transformation. **Delete** removes the input or
  output the arrow draws.
- **Show the transformation as a node** (toolbar, or the **In this graph** tab)
  draws it as a node in this graph only.
- The properties of a transformation list its inputs and outputs: add, remove,
  or move one to another transformation.
- **Align** (two nodes or more) and **Space evenly** (three or more) tidy the
  selected nodes.

## The graph of a route

**Open** on a selected route edge shows the inside of the route: what it holds and
transforms in the middle, and around it the actors of its stops, **in outline**,
with only the held items the route touches.

- Drag between two held items, one in an actor box at least, to create a flow of
  the route. Between two held items of the route, it creates or completes a
  transformation.
- Drop an item outside every box to have the route hold it, or on a box to have
  that actor hold it. A transformation type goes outside the boxes.
- Click a box to see the stop of its actor: its rank, which orders the stops, and
  its times. Delete on a box takes the actor off the route, with all its stops;
  the actor stays in the model.
- Drop an actor of the entity palette to add a stop at the end of the route; the
  graph is then arranged again.
- Click in an empty place to select the route. On the graph of an actor or of a
  product, it selects the actor or the item.
- Changing the flow direction arranges the graph again.

## How edges look

- The color, line style, arrow style and width of an edge come from its **flow
  type** or **route type**: select the type in the type palette and edit it.
  Tag styles come on top. The legend lists the types shown, then the tags.
- A route type also has an **icon**, shown on the cards of its routes and types
  in the palettes. Without one, its domains give it: a truck (physical), a server
  (information), a banknote (financial) or a handshake (service).
- An edge is drawn from the model: it leaves a graph only with its nodes. What
  you change on one edge in one graph is its **geometry**: line, bend (with the
  handle of the edge), label placement, and the **layout correction** (on the
  **In this graph** tab) that moves a node to the same level, against the flow, or further
  away.
- **Graph settings** (toolbar) show or hide the edge labels and the route type
  icons, choose the domain that gives the levels of the layout, and a **grid** the
  nodes snap to.
- One edge can have its own label: **Label**, on the **In this graph** tab. A
  flow has no name, so choose **Description** to label it: the first line of its
  description, shortened. An edge that stands for several flows shows it when
  they all have the same.
- A route leg also shows the **icon of its route type**, the one chosen for the
  type, else the one of its domains. Say it for one leg with **Route type icon**
  on the **In this graph** tab. Route edges grouped together show it when they
  have the same.
- **What edges show is chosen on their type**, for every graph: **Edge labels**
  on the flow type or the route type (the type name by default), and **Route type
  icon** on the route type (shown by default). A graph only follows the types or
  hides: **Flow labels**, **Route labels** and **Route type icons** in its
  settings. One edge can still choose its own, even on a graph that hides.

## Group by tag

In the **Tags** panel, the button next to a tag makes it group in the active
graph, of the network or of an actor.

- The nodes of one scope, or of one actor, that carry the tag are drawn in one
  box. A held item counts its own tags and those of its item. A node with
  several grouping tags goes with the tag marked first.
- An edge that every member of a box has is drawn once, to the box: same
  direction, same flow type, same route type. The other edges stay on the
  members. Between two boxes there is one edge when every member of one is
  linked to every member of the other; failing that, a member linked to every
  member of the other box has one edge to that box.
- A merged edge selects, and deletes, all its flows. Shaping it (straight,
  taxi, curved, automatic, its handle or its form) shapes every edge it stands
  for, which keep that shape once the tag no longer groups. It is drawn with the
  shape they share, automatic when they differ.
- Drag a box by its title to move it with its members.
- Grouping moves nothing: actors placed afterwards go next to the other members,
  those already there stay where they are, so two boxes may overlap until you
  move one.

## The graph of a product

The **New graph of a product…** button of the Documents panel asks for an item
and creates its graph: where the product comes from and where it goes, through
flows and transformations. Co-products and the other uses of a
component are left out. Actors are boxes around what they hold.

The list of the toolbar picks **Upstream**, **Downstream** or both. The cut is
where the product appears: where it is made, where a source brings it in or,
with neither, where nothing does.

A red marker shows what is missing: **Missing source** for a held product with
no entry, **Missing destination** with no exit. It goes once the model says where
the product comes from or goes to: a flow, a transformation, or a declared
source or demand, drawn in grey.

Each declared source and demand has its own grey marker: several on one held
item show side by side. Click a grey marker to open the properties of **that
one** (tags and description); Delete removes it, and **Undo** brings it back. A
click on a red marker selects the held item. Add them from the properties of a
held item, in any graph, with the buttons of **Outside the network**; each press
of **Add** declares one more, and the number in brackets counts those there are.

With a product selected at an actor, in any graph, **Open** (the magnifier) opens
the graph of that product, or returns to the one there is.

Its content and layout follow the model: edit the model, not this drawing, whose
nodes do not move.

**Add a product** and **Remove a product** change the items the graph follows.
**Hide content** closes a box of actor in place.

## With the assistant

- The AI assistant changes the looks of types and tags, the reading of a graph
  (orientations, labels, main domain, grid) and what it shows. It
  does not set coordinates or bend edges: that stays with you.
- Ask it to rearrange a graph, or to put an actor above or beside another: it
  lays the graph out again by columns and rows, each actor in the lane of its
  scope. This moves the nodes you had placed by hand; undo brings them back.
- A flow it creates between two actors gets a **route**: one that serves them
  already, or a new one. After its changes it lists the flows still missing a
  route and proposes to give them one. Ask it for no route to keep bare flows.
- Ask it what a route holds in transit (a stock in a truck, a queue) or
  transforms. On the graph of a route, what you ask for applies to that route.

The graph of an actor, lanes and examples are in [[scflow-plugin/graph-pages]].
See [[scflow/concepts]] for what actors, flows, items and scopes mean.
