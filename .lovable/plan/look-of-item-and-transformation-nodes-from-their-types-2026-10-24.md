# Look of item and transformation nodes from their types

Today every item node and every transformation node on a graph uses one fixed look. Each item type and transformation type will get its own look, set like actor types: color, icon, icon style, shape, label position. All nodes of that type share it, on every graph of the document.

## What the user sees

- Item type and transformation type tables and property panels get the same look fields as actor types: color and icon pickers, shape, icon style, label position.
- Item nodes take the look of their item's type (item_at_actor -> item -> item_type).
- Transformation nodes take the look of their transformation's type.
- Each kind has its own defaults, which match the current fixed looks, so existing graphs look the same until someone edits a type:
  - item: rectangle, a box icon, label inside
  - transformation: ellipse (or hexagon), a gear icon, label inside
- The item type and transformation type palettes show each type with its look, like the actor type palette.
- Older documents get the default values on their first edit, without any loss, and undo keeps working.

## Technical details

- `packages/scflow-graph-core/schemas.yaml`: add two native extensions, `graph_item_style` (`item_type`, `extension: true`) and `graph_transformation_style` (`transformation_type`, `extension: true`). They have the same five fields as `graph_node_style`, with defaults per kind. Field names are the same on all three. `effectiveSchemas` only rejects a collision inside one extended schema, so that is fine.
- `index.ts`: `toStyle(row, defaults)` takes the defaults per kind. `ITEM_NODE_STYLE` and `TRANSFORMATION_NODE_STYLE` become those defaults. The node projection queries `item_type`, `item` and `transformation_type` once per refresh, using flat fields (never addressing the extension directly), and resolves each node's style from them. The item and transformation type palettes use `toStyle` with the matching defaults.
- `bun run gen:tables scflow ...`: regenerates the table columns and property forms for the two types. The generator already maps the color and icon of a `graph_*` extension to the shell pickers. Entries marked `generated:false` stay untouched.
- Cache: item type, item and transformation type edits already trigger a graph refresh; check this and add them to the refresh triggers if not.
- AGENTS.md: replace the graph_node_style rule with one rule covering all three type-style extensions.
- Tests (`tests/scflow-graph.test.ts`, `tests/schema-properties.test.ts`):
  - an item node takes its item type's color and shape
  - a transformation node takes its transformation type's look
  - with no style set, the defaults apply
  - both extensions add their five fields to their type
