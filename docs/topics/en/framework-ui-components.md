---
id: framework/ui-components
title: "Shell UI components"
summary: "Which shell component (toolbar, tree, table, graph, form) a plugin declares for what, and where each is documented."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Shell UI components

The shell provides the UI; a plugin declares what it wants. This is only an
index — each component is documented in its own section, which stays the single
source of truth.

| `ctx.ui.*`    | Declarative form in `ui.json` | What it is                                     | Section                                          |
| ------------- | ----------------------------- | ---------------------------------------------- | ------------------------------------------------ |
| `Toolbar`     | `toolbars` + `placements`     | Command bar (global, per tab, per panel)       | [[framework/menus-toolbars]] |
| `ContextMenu` | `menus` (`contextMenu`)       | Right-click menu bound to a context            | [[framework/menus-toolbars]] |
| `Tree`        | `panel.tree`                  | Reactive tree fed by a slice path              | [[framework/trees-and-panels]] |
| `List`        | `panel.list`                  | Backward-compatible one-level tree alias       | [[framework/trees-and-panels]] |
| `Table`       | `panel.table` / view tables   | Typed columns using registered value types     | [[framework/tables]]                                |
| `Graph`       | `panel.graph` / view graphs   | Positioned nodes, directed edges and swimlanes | [[framework/graphs]]                                |
| `Form`        | `panel.form`                  | Property editor for the current selection      | [[framework/property-panels]]              |

Menus in the top bar, settings forms and value editors are rendered by the
shell too, from declarations only — see [[framework/settings]] and
[[framework/value-types]].
