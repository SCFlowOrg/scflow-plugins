# core-plugin

- core-plugin is the only bundle containing `@scfloworg/core` and the `js` format; other plugins import only types from `@scfloworg/core` — a single engine instance and model cache.
- Undo/redo is `documents`' `DocumentHistory` mapped onto `ApiSession` transactions; deltas are core deltas stored as is.
- core-plugin provides the generic table source `"ref": "core-plugin:tableRows"`: the view id in ui.json is the schema name, the document arrives as `context.params.docId`. Business plugins use it instead of writing their own row provider.
- core-plugin handles `core-plugin/row.create|update|delete` generically (schema = `payload.schema` or the view id in `context.viewId`) — business tables need no CRUD handlers.
- Generated tables emit `core-plugin/row.select`; core-plugin tracks the selection and exposes `core-plugin:selectedId`, `core-plugin:selected_<schema>` and `core-plugin:singleton_<schema>` for right-panel forms committing through `core-plugin/<schema>.property.set` — one generic edit path through MCL.
- core-plugin registers `core-plugin:localized_string` / `core-plugin:localized_markdown` for core map types keyed by language; the shell locale picks the language (fallback `en`, then first entry) — the engine has no current language. gen:tables maps those core types onto them.
