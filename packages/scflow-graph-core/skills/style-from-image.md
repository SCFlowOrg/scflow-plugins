# Style SCFLOW graph views from an image

Use after the business model exists (see `scflow/image_to_model`): this skill
only reproduces the visual syntax of the source image in the graph.

## Method

1. Read the legend of the image first: what does each color, icon or shape
   mean? Map each visual convention to an actor type, item type,
   transformation type or scope. Never invent a type for a style.
2. Get the allowed values from the tools, never guess them: the parameter
   schemas of the actions (and `describe_model`, scalar enums of the `graph`
   namespace) list the icons, shapes, icon variants, line styles and routings.
   Pick the closest icon; prefer the silhouette variant for a strong,
   single-object symbol. Leave the icon empty when nothing fits.
3. Style the types, which styles every node of the type at once:
   - `graph/style_actor_type` for actors,
   - `graph/style_item_type` for items,
   - `graph/style_transformation_type` for transformations.
4. Color the lanes of the scopes with `graph/style_scope`.
5. Edge colors and line styles belong to flow types and route types, not to
   one edge. Use `graph/format_edge` only to change the routing or the bend of
   an edge.
6. Match the main reading direction with `graph/set_graph_orientation`.
7. Do not move nodes: the automatic placement already follows the flows and
   the orientation. Reproduce exact positions only when the user asks.

Batch the style calls; one call per type, not per entity.
