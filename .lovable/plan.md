# Design: `core-plugin`, the MCL foundation for every business plugin

## Goal

One plugin, `core-plugin`, that every business plugin depends on. It turns the `core` engine into documents managed by the existing `documents` plugin, so a business plugin only declares its schemas and its document type, then reads and edits its data with MCL.

```text
business plugin ──dependsOn──> core-plugin ──dependsOn──> documents
      │                             │
      │ registerSchemas(json)       │ js:app            (shared built-in: all schemas)
      │ registerDocumentType(...)   │ js:app/<docId>    (one dataset per document)
      │ mcl  (MclAccess)            │ ApiSession        (transactions, deltas)
```

## What core-plugin provides

1. **Documents, one dataset each.** At startup it registers the `js` format (browser entry) and creates the built-in dataset `js:app`. Each document gets its own dataset `js:app/<docId>`.
2. **Document types for others.** A business plugin calls `registerDocumentType({ id, title, extensions, defaultViews, onCreate? })`. core-plugin registers the matching type with `documents` and implements the callbacks itself:
   - `create` → `initDataset("js:app/<docId>")`, then the optional `onCreate(docId, mcl)` to seed data.
   - `save` → `dumpDataset` (JSON); `load` → `restoreDataset` from that JSON.
   - `dispose` → drop the dataset from memory.
3. **Undo / redo with core transactions.** core-plugin gives each type a `history: DocumentHistory` backed by the `ApiSession`:
   - `begin` → `session.beginTransaction(locator)`
   - `prepare` → phase 1 of the session; returns `{ changed, delta }` (the core delta, stored as is)
   - `commit` / `rollback` → the session's commit / rollback
   - `revert(delta)` → `session.revert(locator, delta)`; `stale_delta` already matches `isStaleDelta`, so `documents` clears that history.
   The stacks stay in `documents`; core-plugin keeps none.
4. **Schemas in the shared built-in.** `registerSchemas(pluginId, schemas)` takes schema definitions in JSON (the `schema` input of MCL), called during the plugin's `setup`. core-plugin applies them to `js:app` via an upgrade locator + `upgradeDataset`. Every document sees them through the built-in overlay. Name clashes between two plugins are refused with a clear error.
5. **Filtered `MclAccess`.** `api.mcl` implements `MclAccess` (`runCommand`, `runScript`) and:
   - accepts only the locators of open documents (plus read-only queries on `js:app`), refuses everything else;
   - runs through the shared session, so commands from handlers join the open transaction for undo/redo;
   - `api.locatorOf(docId)` gives the locator; `api.onChange(docId, fn)` relays the session's change notifications so views can refresh.
   Business plugins import only **types** from `@scfloworg/core`; they never bundle the engine.

## Business plugin, as it will look

```ts
dependsOn: ["core-plugin"]
setup(ctx) {
  const core = ctx.useApi("core-plugin")!;
  core.registerSchemas("tasks", schemasJson);
  core.registerDocumentType({ id: "tasks", title: ctx.i18n.key("doc.tasks") });
  // handlers: await core.mcl.runCommand(core.locatorOf(docId), { kind: "update", ... })
}
```

## Rule: business packages work by injecting `MclAccess`

Every package a business plugin uses (`packages/<name>-core/`) receives an `MclAccess` and a locator as parameters, as `mcl.md` prescribes. It never imports core-plugin, the kernel or the `js` format, and imports only types from `@scfloworg/core`.

- In the plugin: `tasksCore.addTask(core.mcl, core.locatorOf(docId), input)`.
- In tests: the same functions get a real `ApiSession` over the Node `js` format (an `ApiSession` is already an `MclAccess`), so they are tested with `bun test` without the shell.
- core-plugin-core provides a small test helper to build such a session with given schemas.
- This rule is recorded in `AGENTS.md`.

## Steps

1. `packages/core-plugin-core/`: pure logic without the shell — schema registry (merge, clash detection, builtin upgrade), locator rules, the `DocumentHistory` adapter over an `ApiSession`, the filtered `MclAccess`. Unit tests with `bun test` on the Node `js` format: create / edit / undo / redo / stale delta / dump-restore / refused locator.
2. `plugins/core-plugin/`: `dependsOn: ["documents"]`, `src/env.ts`, `src/index.tsx` wiring the package to `ctx.useApi("documents")`, `ctx.provideApi(api)`, and an `api.ts` adding `"core-plugin"` to `PluginApis` (type-only, for consumers).
3. A small sample business plugin (`core-sample`: one schema, a table view on a document) to check the whole flow in the preview: new document, edit a row, undo, redo, save, reopen.
4. Record the structure in `AGENTS.md`.

## Technical details

- Engine and format are bundled once, in core-plugin. If another plugin ever needs runtime helpers from `core`, core-plugin will share it with `ctx.providePackage`; for now consumers use types only.
- Schemas are registered at setup only (chosen). A plugin enabled later still works: the overlay is read at query time, so open documents see new built-in schemas immediately.
- To check during step 1 in `packages/core/README.md` / `dist` types: exact names of the session's prepare/commit calls, how to drop a dataset on `dispose`, and the `js` format's `builtinRestFor` for `js:app/<docId>`.
- Out of scope for now: migrating the existing `demo` plugin, file formats other than the JSON dump.
