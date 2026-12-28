---
id: scflow-plugin/graph-pages
title: "The network and the graph of an actor"
summary: "The graph of the network and the graph of an actor, lanes, opening an actor, moving actors, and what the assistant knows of the graph."
kind: how-to
audience: user
locale: en
context: []
uses: []
generated: false
---
# The network and the graph of an actor

A graph shows either the **network**, with its actors and the flows between
them, the **inside of one actor**, or the **inside of one route**
([[scflow-plugin/graph]]). A new graph shows the network. The general
gestures (palette, edges, routes) are in [[scflow-plugin/graph]].

The tab of a graph of detail carries an icon of its kind: a factory (indigo)
for an actor, a package (amber) for an item, a truck (green) for a route. The
graph of the network has none.

## Scopes and actors

- A **scope** classifies actors: a process, a region, a market, a partner. An
  actor has at most one scope, and may have none. Scopes are not nested.
- An actor **holds no other actor**. What a site holds, transforms or moves
  between its own stocks belongs to that actor. A site that needs a network of
  its own, with its lines as actors, is another document.

## Creating a scope from a type

A scope has a **scope type**, which says what a lane means. The palette lists the
**types of scope**, as the other palettes list their types.

- A model starts without a type: the palette is empty until you create the
  first one with "+". Rename a type with a double-click.
- Drop a type on a graph of the network: it creates a scope of that type, drawn
  as a lane, and opens its name for editing.
- The color and the icon of a type are shared by the lanes of all its scopes, in
  every graph. To give one scope another color, set the color of the scope.

## Lanes and actors

The network draws a **lane** for each scope shown on the graph.

- A lane has the color and the icon of its **scope type**. A scope can have a
  color of its own, which wins over the one of its type.
- Actors are nodes, in the lane of their scope or outside every lane, each
  closed or open on the items it holds and its transformations.

## Opening the graph of an actor

A graph opens as a tab **only when you ask**. Importing a model or asking the
assistant never opens a tab.

1. Select an actor and choose **Open**.
2. The tab opens beside the one you came from, titled with the name of the
   actor. The network stays visible.
3. Opening a graph that is already open gives its tab the focus.

The graph of an actor is created the first time you open it, with the items the
actor holds, its transformations, its conversions and the flows between its own
stocks. Its flows with other actors are not drawn. If you delete the actor, its
graph is deleted and its tab closes.

## Creating and moving

- An actor created in a lane takes the scope of the lane. Outside every lane it
  has none.
- Drag an actor into another lane to change its scope, or out of every lane to
  remove it.
- A flow joins two held items of the same item. Drag from an actor to another
  that shows held items, and the missing held items are created. Between two
  actors that show none, the gesture creates a route.
- On the graph of an actor, drop an item anywhere to make the actor hold it.
  It takes no actor and no scope.

## What the assistant knows of the graph

The assistant works on the active graph: the network, or the inside of one
actor or of one route, with what you have selected, by name. The graph is its default, never its
limit: ask about another actor or scope, and it does.

- It tells you where it created what it created.
- On the graph of a route, it knows its stops, what it holds and transforms, the
  held items of its stops that the route touches, and its flows.
- It never sets coordinates.

## Example

### A plant and its stocks

1. Create the actor `Plant` and a supplier, drag from the supplier to `Plant` to
   create a route, then drop `Part` on its edge.
2. Select `Plant` and choose **Open**: its graph opens with the item it holds.
3. Add a transformation that consumes `Part` and produces `Product`, and link
   it to the two items.
4. Go back to the network: `Plant` is one node, open on what it holds and
   transforms.
