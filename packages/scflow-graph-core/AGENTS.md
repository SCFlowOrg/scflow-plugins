# packages/scflow-graph-core

- Graph edges use scflow-core domain helpers; each new flow has an edge, and endpoints must belong to the graph.
- Scopes appear as graph lanes: `graph_lane_style` is a native scope extension (color, group; empty group = ungrouped); a scope gets a lane in a graph only when dropped there (`addScopeLanes`; orphan lanes pruned on projection), lane geometry persists on `graph_lane`, and `placeActors`/`moveNode` assign `graph_node.lane` (actor's scope lane unless forced).
- Graph containment is derived, never stored: a node's parent is the graph node of its model owner (actor.parent_actor, item_at_actor.actor, transformation.actor); one nesting level per graph, deeper nodes hidden; lanes stay scope-only.
- Graph arrows are classified by endpoint kinds (`classifyEdge`): actors/items of different actors → flows, item↔transformation in one actor → transformation_line, item→item in one actor → implicit transformation using the actor's last transformation type (else first type).
- Non-table business writes execute the synced scflow-core action definitions through modelActions.ts with the caller's MclAccess; graph presentation writes stay MCL. Helpers join the gesture transaction and do not invoke automatic graph follow-up, preserving drop coordinates and edge endpoints.
- Notes shown in a graph are `graph_annotation` presentation records (graph owner, note ref, offset); the target node/edge/lane is derived from the note entity, and missing notes/targets are hidden without background writes.
- Presentation model actions (`GRAPH_ACTIONS`, actions.ts) edit type looks, edge looks, node positions, orientation and note callouts on a named graph or the document graph; registered without graph follow-up since they never create business entities.
