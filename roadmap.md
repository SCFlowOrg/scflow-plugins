
- [x] Multilingual value types (localized_string/markdown)
- [x] Browser check of multilingual fields — done: shell assets complete after the framework push; flow model creation verified
- [x] Framework update broke flow-model creation: `min_length: 1` localized properties now validated on create — core-plugin seeds a default `en` entry for singletons and merges the same defaults into generic `row.create`
- [ ] Creating `actor_type` from the table fails on `domains` (array with min_length 1) — needs an array/multi-select value type for enum arrays (pre-existing)
- [ ] Undo unverified after property-panel edits
- [ ] Multilingual column sorting not in the current language
- [ ] Markdown fields not rendered
- [ ] Inverse/multiple relations (counts, master-detail, graph views)
- [x] Add Fit all and Automatic layout buttons to the SCFLOW graph, with an unlaned-node layout engine
