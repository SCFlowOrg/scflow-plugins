---
id: scflow-plugin/graph-pages
title: "The pages of a graph"
summary: "Scopes and interiors, opening a page, lanes, scope nodes, the held items of the owner, moving actors between levels, and what the assistant knows of the page."
kind: how-to
audience: user
locale: en
context: []
uses: []
generated: false
---
# The pages of a graph

A model is a tree of **scopes**, and a graph shows **one level** of it at a
time: this is its **page**. A new graph shows the global scope. This topic
describes what a page draws, how to open another one and what you can do on it.
The general gestures (palette, edges, routes) are in [[scflow-plugin/graph]].

## Scopes and interiors

- A **scope** groups actors. A scope can sit in another scope, which makes a tree
  whose root is the **global scope**.
- An actor can own an **interior**: a scope of its own that holds the actors
  inside it, such as the lines of a plant. The actor is the **owner** of the
  interior.
- A **level** is the global scope or an interior, with the scopes it holds at
  any depth. A flow always joins two actors of one level, or an owner and an
  actor of its interior.
- To give an actor an interior, use the command **Create the interior** on an
  actor that has none. It creates the scope and opens nothing.

## Creating a scope from a type

A scope has a **scope type**, which says what a lane means: a region, a market,
a subsidiary, a partner. The palette lists the **types of scope**, as the other
palettes list their types.

- A model starts without a type: the palette is empty until you create the
  first one with "+". Rename a type with a double-click.
- Drop a type on the graph: it creates a scope of that type on the page, drawn
  as a lane, and opens its name for editing. On the page of an interior, the
  new scope is a lane of that interior. Below the first level of a page, a scope
  is drawn as a scope node.
- The color and the icon of a type are shared by the lanes of all its scopes, in
  every graph. To give one scope another color, set the color of the scope.
- The interior of an actor and the global scope have no type.

## Opening a page

A page opens as a tab **only when you ask**. Creating an interior, importing a
model or asking the assistant never opens a tab.

1. Choose **Open** on an actor that owns an interior, on the header of a lane,
   on a scope node, or on the scope in the tree explorer.
2. The tab opens beside the one you came from, titled with the qualified name of
   its scope, such as `France / Lyon`. The page above stays visible.
3. Opening a page that is already open gives its tab the focus.

The graph of a scope is created the first time you open it, not before. Another
graph of the same scope, with other domains or another orientation, comes from
its own command; **Open** goes to the first one. If you delete a scope, its graph
is deleted and its tab closes.

## Lanes

A page draws a **lane** for each scope just below its own, and for each actor of
the page that owns an interior.

- A **lane of a scope** has the color and the icon of its **scope type**. A scope
  can have a color of its own, which wins over the one of its type.
- A **lane of an actor** shows the content of its interior. Its header has the
  icon of the actor type before the name, on the color of the type; the body is
  a light tint of that color. It has no style of its own.
- Both lanes have the same header gestures, including **Open**.
- Actors of the page that own no interior are nodes, in the lane of their scope
  or outside every lane.

## Scope nodes

A scope below the first level of the page is **closed**: it is drawn as one
**scope node** in the lane of its container, with the name of the scope and the
number of actors it holds at any depth, such as `MAKE (7)`.

- Flows of the actors inside are drawn to the scope node. Flows between actors
  of the same closed scope are not drawn.
- An edge to a scope node shows how many flows it holds, such as `Delivery ×12`.
  Select it to list its flows in the right panel, with their real ends.
- Use **Open** on the node to see inside.
- A scope node holds no item and takes no flow of its own: dragging a flow onto
  it is refused with "Open the scope to link its actors". Deleting the node is
  not offered, since it deletes nothing of the model.

## Held items of the owner

On the page of an interior the owner is not drawn: the page is its inside. The
**held items of the owner** are drawn as ordinary held item nodes, with the look
of their item type and their name in the label. They are where the outer flows
meet the inner ones.

- Drop an item on the page, outside every actor, to make the owner hold it. The
  global scope and the lanes have no owner: the drop is refused there.
- A held item of the owner may sit in a lane. Drop it in a lane to choose.
- The flows from the level above are not drawn on this page.

## Creating on a page

- An actor created in a lane takes the scope of the lane; in a lane of an actor,
  it goes into the interior of that actor. Outside every lane it takes the scope
  of the page.
- A flow joins two held items. Drag from an actor to another, or from the held
  item of the owner to an actor, and the missing held items are created.

## Moving an actor between levels

Moving an actor changes its scope.

- Between two lanes of one level, or out of a lane, a drag is always allowed.
- A page shows one level, so a drag never crosses a level. To move an actor
  **into or out of an interior**, edit its **scope** in the right panel, drop it
  on an actor that has an interior or on a scope node, or cut it and paste it
  into the other tab.
- The move is **refused** when a flow of the actor, or a leg of a route, would
  leave its level. The message names the flows. To go on, give the owner a held
  item and link the flows through it, or move the flows first.

## What the assistant knows of the page

The assistant works on the page of the active graph. It knows its scope and its
owner, its lanes, the actors and the held items of the owner, and what you have
selected, by name. The scope is its default, never its limit: ask about another
scope, or to create something elsewhere, and it does.

- It reads one level at a time and reads a deeper one when needed.
- It tells you where it created what it created.
- It suggests an interior for an actor made of parts that flow among themselves,
  not just because the actor is big.
- It never sets coordinates.

## Examples

### A plant with two lines

1. Create the actor `Plant` and choose **Create the interior** on it.
2. Choose **Open** on `Plant`: the page of its interior opens, titled `Plant`.
3. Create two scopes, `Line 1` and `Line 2`, in the interior: they are lanes.
4. In each lane create actors, such as `Press` and `Assembly`, and link them by
   dragging from one to the other.
5. Drop the item `Part` outside the lanes: `Plant` holds it, and it appears as a
   held item of the owner. Link it to `Press` in each line.
6. Go back to the page above: `Plant` is a lane of an actor, with its two
   lines inside as scope nodes such as `Line 1 (2)`.

### A scope node

1. On the global page, create the scope `MAKE` and two actors in it.
2. Draw flows from a supplier outside to the actors of `MAKE`.
3. Close the view of `MAKE` to one node: place `MAKE` one level below, in
   `Plant`. The page above shows `MAKE (2)` with an edge such as `Delivery ×2`.
4. Select the edge to see the two real ends of its flows, then choose **Open**
   on `MAKE` to see them.
