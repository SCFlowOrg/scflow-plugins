# The Context Of The Assistant

This specification describes what the AI assistant of the application knows about the graph the user is looking at, and how it reads a model by scope. The pages of a graph are in [The Page Of A Graph](../../../scflow-graph-core/docs/spec/graph-page.md).

The assistant works on **the page** of the active graph. The scope of the page is its default, never its limit: it can read and create anywhere in the model when the request asks for it.

## Context Provider

*Feature.*

The plugin `ai-assistant` holds no business content. A business plugin gives it context the way it already gives guidelines.

- `ai-assistant` exposes `addContext(docTypeId, provider)`, beside `addGuidelines`. A provider is a function that returns the context of the active document of that type, computed when it is called, and a function that removes the provider.
- The plugin `scflow` registers a provider. For the active graph, it gives:
  - the **scope** of the page, by its qualified name, and its **owner** when the scope is an interior;
  - the **lanes**, each with its scope;
  - a **summary of the actors** of the page, and the **held items of the owner** with their names;
  - the **selection**: the nodes, edges and lanes, by their business names, never by the ids of graph records.
- The provider finds the active graph as the graph tabs do. When no graph is active, it gives the global scope and no selection.

## The Tool `current_context`

*Feature.*

- `ai-assistant` offers a read tool `current_context`, which needs no approval and returns the context of the providers of the active document.
- The system prompt, which is built once for a conversation and does not change, tells the assistant to begin each turn with `current_context`, before `describe_model` and `describe_dataset`.
- Besides the provider, the context always carries what lets the current page not be a limit: the **notes of the document**, in full, the **outline of the tree of scopes** (each scope with its kind, its owner when it has one and the number of its actors), and the **shared vocabulary**: the types, items, routes and locations.
- If a model forgets the tool too often, the context moves into the message of the user. The present interface of the model does not allow it.

## Reading By Scope

*Feature.*

- `describe_dataset` takes an optional `scope`, by name. It describes **one level**: the scope itself and its actors, their held items, the transformations and the flows between them, with the limit of fifty instances per schema. The scopes just below are given by name and kind, and read with a new call.
- Without `scope`, it describes the scope of the context, which is the global scope when there is none.
- A read of a scope that does not exist is refused, with the names of the scopes.
- The text of the tool tells that a deeper level is read on demand.

## Writing

*Feature.*

- An actor is created in a given scope, or inside a given actor, through the parameters `scope` and `inside` of `scflow/create_actor`. An explicit scope in the request always wins over the scope of the context.
- A new flow is created between actors, and the action holds the held items that are missing, including those of an owner.
- The assistant says in its answer where it created what it created: its scope and, for an interior, its owner.
- The guidelines of the assistant say **when to open an interior**: an actor is given an interior when it has parts that flow among themselves, not only because it is large. Else the actor stays a node.
- The guidelines say that an actor created outside an interior belongs to a **scope with a meaning**, by default its SCOR process (Plan, Source, Make, Deliver, Return, in English in every language), unless the user asks for no scope. A scope named by the request or given by the page wins.
- The guidelines say that an actor type or an item type created by the assistant gets an **icon**, that an actor type is drawn as its icon alone, and that an item type says what the item is, not only its flow domain.
- The guidelines give the **French words** of the glossary for an answer in French.
- The assistant never sets coordinates, as today.
