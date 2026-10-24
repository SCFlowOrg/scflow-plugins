# core-plugin

- core-plugin is the only bundle containing `@scfloworg/core` and the `js` format; other plugins import only types from `@scfloworg/core` — a single engine instance and model cache.
- Undo/redo is `documents`' `DocumentHistory` mapped onto `ApiSession` transactions; deltas are core deltas stored as is.
- core-plugin provides the generic table source `"ref": "core-plugin:tableRows"`: the view id in ui.json is the schema name, the document arrives as `context.params.docId`. Business plugins use it instead of writing their own row provider.
- core-plugin handles `core-plugin/row.create|update|delete` generically (schema = `payload.schema` or the view id in `context.viewId`) — business tables need no CRUD handlers.
- Generated tables emit `core-plugin/row.select`; core-plugin publishes it to the shell selection as kind `core-plugin:<schema>` (context `{docId, schema}`) so every schema contributes a `propertyForms` section to the one shell properties panel (values `core-plugin:selectedRows`, commits `core-plugin/property.set` over all ids). Singletons keep a rightPanel form on `core-plugin:singleton_<schema>` — not selection-driven.
- core-plugin registers `core-plugin:localized_string` / `core-plugin:localized_markdown` for core map types keyed by language; the shell locale picks the language (fallback `en`, then first entry) — the engine has no current language. gen:tables maps those core types onto them.
- Owner relations with an array inverse become `type: "table"` fields in the parent propertyForm (gen:tables), fed by core-plugin `children__<child>__<key>` sources and `core-plugin/children.<child>.<key>.*` events — owned sub-items need no business handlers.
- Model actions are bridged to `ctx.actions` through `toFrameworkParameters` (src/actionParams.ts): the framework validates one JSON type per parameter, so `anyOf` parameters move to a description note and the model action validates them.
