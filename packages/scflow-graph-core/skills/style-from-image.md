# Style SCFLOW graph views from an image

Use after the business model exists (see `scflow/image_to_model`): this skill
only reproduces the visual syntax of the source image in the graph.

## Method

1. Read the legend of the image first: what does each color, icon, shape or line
   style mean? Map each visual convention to an actor type, item type,
   transformation type, flow type, route type, scope or tag. Never invent a type
   for a style.
2. Get the allowed values from the tools, never guess them: the parameter
   schemas of the actions (and `describe_model`, scalar enums of the `graph`
   namespace) list the icons, shapes, icon variants and line styles. Pick the
   closest icon; prefer the silhouette variant for a strong, single-object
   symbol. Leave the icon empty when nothing fits.
3. Style the types, which styles every node or edge of the type at once:
   - `graph/style_actor_type`, `graph/style_item_type` and
     `graph/style_transformation_type` for nodes,
   - `graph/style_flow_type` and `graph/style_route_type` for edges: color, line
     style, `block` for filled arrows, width,
   - `graph/style_tag` for what crosses the types, such as one regulated flow.
4. Color the lanes of the scopes with `graph/style_scope`; the position of the
   scopes in one lane group gives their order.
5. Match the reading direction with `graph/set_graph_orientation`, the lanes
   with `graph/set_lane_orientation`, and what the labels of the edges say with
   `graph/set_edge_labels`.
6. Reproduce the layout with `graph/arrange`, only when the image differs from
   what the flows give: give cells (a column along the reading direction, a row
   across it) to the actors whose place matters, and leave the others free.
   Check the result with `graph/describe_graph`.

Batch the style calls; one call per type, not per entity.
