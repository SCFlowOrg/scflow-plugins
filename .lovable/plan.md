# Notes: a Notes panel and notes shown on the graph

## What exists today
- scflow-core has a `note` entity attached to any entity that can carry notes (actors, flows, items, scopes, types, transformations). It has localized Markdown content and four actions: `add_note`, `update_note`, `remove_note` and `find_notes`. `find_notes` is the only read action.
- The graph view can draw annotations. Each one is a text card attached to a node, an edge, a lane or the canvas, with an offset from what it is attached to. When the user drags one, the view sends `annotationMoveEvent`.
- Nothing in SCFLOW uses either feature yet.

## Where to edit notes: the options

| Option | How it works | Pros | Cons |
|---|---|---|---|
| A. Inside the properties panel | gen-tables turns the `notes` inverse into a sub-table field in every property form | No code to write | Every form gets more cluttered. Long Markdown is cramped in table cells. No place for a per-graph checkbox. Writes go through generic MCL, not the note actions |
| B. A separate Notes panel (recommended) | A right-side panel that follows the current selection and lists that entity's notes | Clean split from properties. Room for Markdown editing and the "show in graph" checkbox. Every change goes through the note actions, so each one is a single undo step | Needs one small React panel, because a list of editable notes with a checkbox can't be declared in ui.json |

Recommendation: B. Keep notes out of the generated property forms (mark the field `generated:false`, or exclude it in gen-tables).

## Notes panel (option B)
- A new panel `scflow:notes` in the right sidebar, titled "Notes".
- It follows the shell selection: actor, flow (from the compound edge selection), item, transformation, scope or lane, and a type from the palette. It resolves the selection to the entity's id.
- For each note it shows:
  - the content in the current language, rendered as Markdown, with click-to-edit (`update_note`)
  - a delete button (`remove_note`)
  - a "Show in graph" checkbox, enabled only when a graph tab is active and the entity has a node, edge or lane in that graph
- An "Add note" button calls `add_note`, with the current shell language as the key.
- With no selection, or a selection that can't carry notes, it shows an empty state.
- It loads the list through `find_notes`, which is a read action, so it runs with no transaction. It refreshes when the model changes.

## Notes on the graph
- Showing a note is per graph and purely visual, so it lives in scflow-graph-core and not in the scflow-core schemas. It follows the same rule as `graph_node`, `graph_edge` and `graph_lane`.
- New schema `graph_annotation`: graph (owner, inverse `annotations`), note (a reference, deleted along with the note), offset x/y, optional width.
- The target is not stored. It is derived from the note's entity: the node of an actor, item or transformation, the edge of a flow, the lane of a scope. The same rule as containment.
- Projection: the graph view's `annotations` source reads the note text in the current language and the target node, edge or lane. It hides a note whose entity is not in the graph and writes nothing in the background, the same way edges with missing endpoints are hidden today.
- Checking the box creates a `graph_annotation` with a default offset, for example above and to the right of its target. Unchecking it deletes that annotation. Each is one undo step.
- Dragging a note on the graph sends `annotationMoveEvent`, and the handler saves the new offset.
- Selecting a note on the graph could later select its entity. That needs an annotation select event, which the framework doesn't offer today, so it's out of scope.

## Technical details
- `packages/scflow-graph-core/schemas.yaml`: add `graph_annotation`. `index.ts`: add `projectAnnotations(graph)`, `showNote` / `hideNote` / `moveAnnotation`, and a helper that resolves an entity to its graph target. Remove the orphan cleanup from the projection.
- `plugins/scflow/ui.json`: on the graph view, `annotations: { ref: "graphAnnotations" }` and `annotationMoveEvent: "scflow/graph.annotation.move"`. Add the `notes` panel declaration (surface rightSidebar, a custom component) and its i18n strings in en and fr.
- `plugins/scflow/src/notes.tsx` (new): the panel component. It reads the selection through `ctx.selection` and runs the note actions through `core.runModelAction` / `ctx.actions`.
- `plugins/scflow/src/graph.ts`: the `graphAnnotations` binding (cached async projection, like the existing ones) and the move, show and hide handlers.
- Run gen-tables again, keeping the `notes` field out of the property forms.
- Tests (in `tests/`):
  - a note added on an actor shows up in `find_notes`
  - showing it creates exactly one annotation on the active graph, aimed at that actor's node; hiding it removes it, and undo restores it
  - moving it saves the offset
  - deleting the note, or the actor (with cascade), removes its graph annotation
  - a note whose entity is not in the graph is not drawn
- Update `AGENTS.md` (graph-core and scflow) with the annotation rule.
