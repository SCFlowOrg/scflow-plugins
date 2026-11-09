# packages/scflow-graph-layout

- A tool outside the module `scflow:graph`: a calculation is not part of a model. It reads the model and writes through `graph/update_graph_node`, so it is covered by the rules, the write limits and undo like any caller. The module never imports it.
- `@dagrejs/dagre` is used here and nowhere else. `automaticLayout` is pure; `layoutGraph` adds the read and the writes.
- No command calls it yet: the toolbar uses the layout provider of the shell.
