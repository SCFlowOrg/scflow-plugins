
- [x] Connect graph-edge validation and creation to common flow domains, allowing repeated flows — 12 graph tests pass
- [ ] Browser verification of edge-creation gesture: synced framework shows no link control and attempted gesture emits no create event; requires framework gesture contract
- [x] Multilingual value types (localized_string/markdown)
- [x] Browser check of multilingual fields — done: shell assets complete after the framework push; flow model creation verified
- [x] Framework update broke flow-model creation: `min_length: 1` localized properties now validated on create — core-plugin seeds a default `en` entry for singletons and merges the same defaults into generic `row.create`
- [x] Actor type creation with domains enum-set — browser verified
- [ ] Undo unverified after property-panel edits
- [ ] Multilingual column sorting not in the current language
- [ ] Markdown fields not rendered
- [ ] Inverse/multiple relations (counts, master-detail, graph views)
- [x] Add Fit all and Automatic layout buttons to the SCFLOW graph, with an unlaned-node layout engine
- [x] Native graph_node_style extension, actor_type style columns and generated property fields; table creation/edit and styled type-to-graph drop verified, shared styles tested across graphs
- [ ] Property-panel selection/edit and undo remain unverified: form remains empty in the browser check; table edit/undo works
- [ ] Existing saved-document extension upgrades and legacy style migration need upstream lifecycle support and migration coverage
- [x] Use Notes-style color, icon, and shape value editors for actor-type appearance — browser verified creation/readback and type-to-graph drop with color, truck icon, ellipse shape and label above
- [ ] Fix edits of missing extension defaults in restored files; cover table and property edit paths with a legacy-file regression

- [ ] AI assistant: verify a real conversation once the AI Support settings (model connection) are filled in
- [x] Scopes as graph lanes: graph_lane_style extension on scope (color, group), one lane per scope (auto-created/pruned), lane move/resize/group events persisted, nodes join the lane of their actor's scope — 13 graph tests pass; browser verification pending
