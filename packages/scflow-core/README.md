# @scfloworg/scflow-core

Business package of the supply chain flow model: MCL schemas and pure domain logic.
The model is stated in the `scflow_model` document of the `core` dataset.

## Exports

- `SCHEMAS`: the scalar types and schemas, compiled from `src/schemas.yaml`.
- `createActor(mcl, locator, { display_name, type, scope?, description? })`: creates an
  actor and returns it. The actor takes `scope` when given, otherwise the `default_scope`
  of its type, and no scope when the type has none; the default is applied at creation
  only. It throws when the type or the given scope does not exist.
- `getCommonFlowDomains(mcl, locator, { source, destination })`: read-only; returns the flow
  domains common to the two actors. An interface uses it to accept or refuse a drag and
  drop: an empty list refuses it, and the list gives the domains of the flows a drop would
  create. It throws when an actor does not exist.
- `createFlowsBetween(mcl, locator, { source, destination })`: creates one flow per
  flow domain common to the two actors (the intersection of the `domains` of their
  types), in one command, and returns the created flows. It returns an empty list
  when the actors share no domain and throws when an actor does not exist. It creates
  no item on flow, so each flow violates `flow_carries_item` until items are added.
