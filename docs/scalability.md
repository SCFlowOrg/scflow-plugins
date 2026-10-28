# Scalability assessment

This document records the main scalability risks of the SCFLOW application and
who owns each one: the framework (shell, graph view, core engine) or the plugins.

## Summary

- The **framework** sets the hard ceiling: graph rendering, engine memory,
  transaction and undo cost.
- The **plugins** control how fast that ceiling is reached: how much data they
  query, project and send to the graph or to the AI.
- Practical guideline: keep each individual graph below roughly 100–200 visible
  nodes and split large models into several graph views.

## 1. Graph rendering (main bottleneck)

| Risk | Owner |
|------|-------|
| Cytoscape cost of compound (nested) nodes, layout and edge routing grows quickly beyond a few hundred elements. | Framework (graph view, flow-layout) |
| Full element replacement on every projection refresh instead of incremental diffs. | Framework |
| Too many nodes/edges projected into a single graph. | Plugin (use multiple views, actor folding) |

Mitigations on the plugin side: independent graph views, actor folding
(`graph_node.collapsed`), per-item edges only when items are visible.

## 2. Model engine and MCL queries

| Risk | Owner |
|------|-------|
| The whole dataset lives in browser memory; one engine instance holds every open document. | Framework / core |
| Each transaction and undo step copies or rebases deltas; large batches are slower. | Framework / core-plugin |
| Projections re-read whole schemas (`actor`, `item`, `flow`…) without filters on each refresh. | Plugin |

Plugin mitigations: filter queries by graph, cache projections per view,
debounce refreshes during continuous gestures (drag, handle moves).

## 3. Reactive UI (tables, palettes, properties)

| Risk | Owner |
|------|-------|
| Large tables without virtualization. | Framework (table view) |
| Palettes and panels rebuilt on every model change (cf. the former React #185 loop). | Plugin (memoization) |

## 4. AI assistant

| Risk | Owner |
|------|-------|
| `describe_dataset` dumps the entire dataset into the prompt, exhausting the context window on large models. | Plugin (ai-assistant) |
| Large `actions_batch` calls run as one transaction. | Framework / core-plugin |

Plugin mitigation: make `describe_dataset` selective (by scope, domain or graph).

## Recommended next steps

1. Framework: incremental graph updates, table virtualization, profiling of
   transactions on large datasets.
2. Plugins: filtered projection queries, refresh debouncing, selective AI reads.
3. Add a volume test script (generated models of 1k / 10k entities) to measure
   load, projection and undo times.

## Glossary: `view_key`

`view_key` is a field of `flow_graph` (scflow-graph-core schema). It stores the
**stable key of the document view** (graph tab) that displays this graph, e.g.
`<doc>:1`, `<doc>:2`. The documents model gives each view a key that survives
reloads, unlike the transient tab id.

- Each graph view of a document maps to its own `flow_graph` through `view_key`,
  so several views share the business model but not node placements.
- `ensureGraph` / `findGraph` look up the graph by `view_key`; the first view
  (`:1`) adopts a legacy graph saved without a key.
- AI-created entities go to the graph of the active view
  (`activeViewKey` in the documents model).
