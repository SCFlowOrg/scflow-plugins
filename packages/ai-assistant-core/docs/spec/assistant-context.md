# The Context Of The Assistant

This specification describes what the AI assistant of the application knows about the graph the user is looking at, and how it reads a model by scope. What a graph draws is in [What A Graph Draws](../../../scflow-graph-core/docs/spec/graph-page.md).

The assistant works on **the active graph**: the network, or the inside of one actor or of one [route](../../../scflow-graph-core/docs/spec/routes.md). The graph is its default, never its limit: it can read and create anywhere in the model when the request asks for it.

## Context Provider

*Feature.*

The plugin `ai-assistant` holds no business content. A business plugin gives it context the way it already gives guidelines.

- `ai-assistant` exposes `addContext(docTypeId, provider)`, beside `addGuidelines`. A provider is a function that returns the context of the active document of that type, computed when it is called, and a function that removes the provider.
- The plugin `scflow` registers a provider. For the active graph, it gives:
  - on the graph of an actor, the **actor**, its **held items** with their names and its **transformations**;
  - on the graph of a route, the **route**, its route type and domains, its **stops** in order, its **held items** and **transformations**, the held items of its stops that it touches, and its **flows**;
  - on a graph of the network, the **actors**, each with its scope;
  - the **selection**: the nodes, edges and lanes, by their business names, never by the ids of graph records.
- The provider finds the active graph as the graph tabs do. When no graph is active, it gives the network and no selection.

## The Tool `current_context`

*Feature.*

- `ai-assistant` offers a read tool `current_context`, which needs no approval and returns the context of the providers of the active document.
- The system prompt, which is built once for a conversation and does not change, tells the assistant to begin each turn with `current_context`, before `describe_model` and `describe_dataset`.
- Besides the provider, the context always carries what lets the current page not be a limit: the **notes of the document**, in full, the **scopes** (each with the number of its actors), and the **shared vocabulary**: the types (route types included), items, routes and locations.
- If a model forgets the tool too often, the context moves into the message of the user. The present interface of the model does not allow it.

## Reading By Scope

*Feature.*

- `describe_dataset` takes an optional `scope`, by name. It then describes the actors of that scope, their held items, the transformations and the flows between them, with the limit of fifty instances per schema.
- Without `scope`, it describes the whole model, or on the graph of an actor what that actor holds.
- Without `scope` on the graph of a route, it describes the route, its stops and their actors, what it holds and transforms with the lines, the held items of its stops that it touches, and its flows.
- A read of a scope that does not exist is refused, with the names of the scopes.

## Writing

*Feature.*

- An actor is created in a given scope through the parameter `scope` of `scflow/create_actor`. An explicit scope in the request always wins.
- A new flow is created between actors, and the action holds the held items that are missing.
- The assistant says in its answer where it created what it created: the scope of an actor, the actor of what it holds.
- The guidelines say that an actor holds no actor, and that the **level of detail** comes from the request: the finest places or roles it names are actors, and the unit that groups them is a scope. A unit with nothing named inside is one actor. A unit wanted both as one box and in detail has its detail in another document. When a later message names the parts of an actor, the assistant proposes to make it a scope and asks first.
- The guidelines say that an actor belongs to a **scope with a meaning**, by default its SCOR process (Plan, Source, Make, Deliver, Return, in English in every language), unless the user asks for no scope. A scope named by the request or selected wins.
- The guidelines say that an actor type or an item type created by the assistant gets an **icon**, that an actor type is drawn as its icon alone, and that an item type says what the item is, not only its flow domain.
- The guidelines give the **French words** of the glossary for an answer in French.
- The assistant never sets coordinates.

## Routes

*Feature.*

The guidelines of the plugin `scflow` say how the assistant works with routes. A [sample conversation](../samples/routes.md) replays them.

- A flow between two actors that the assistant creates travels on a route, in the same batch: an existing route that serves the two actors, else a new one with its two stops.
- A route holds an item only when something happens to it in transit; a transported item goes from actor to actor on the route. A route can have transformations.
- After a batch that creates or changes flows, the assistant reads `scflow/inspect_missing_routes` and gives a route to the flows it lists, unless the user wants none.
