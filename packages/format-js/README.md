# @scfloworg/format-js

The `js` persistent format — an in-memory `PersistenceInterface` implementation backed by plain JS objects, per `document_part-concept-persistent_formats.md` and `document_part-definition-persistence_interface.md`.

This README is the design documentation for the `js` format.

## Two entry points

This package ships two entry points, sharing the same in-memory core (`src/inMemory.ts`) but differing in whether the area's built-in dataset can fall back to a YAML file on disk:

- **`@scfloworg/format-js`** (`src/index.ts`, `dist/index.js`) — the default, Node-capable entry: the in-memory core plus the disk-backed area built-in fallback below (`src/areaYaml.ts`, `node:fs/promises` + `js-yaml`). `@scfloworg/repl`'s `--format-module @scfloworg/format-js`, `@scfloworg/mcp`, and this package's own tests all use this entry point, unchanged from before this split.
- **`@scfloworg/format-js/browser`** (`src/browser.ts`, `dist/browser.js`) — the bundler-safe entry: the exact same in-memory core, with no disk fallback layered on top. This module, and `inMemory.ts`, its only import, never reference `node:fs`/`node:fs/promises`/`js-yaml` — so a bundler can load it into a browser build even if nothing built-in-related is ever called. `@scfloworg/app-framework`'s browser-facing model wiring (`ensureModelDatasets`, see `app_framework_assemblies` and `app_framework`'s `model_datasets`/`application_model_builtin`, HOW) imports this instead of the default.

Both export the same shape — `createJsPersistenceInterface(name = "js")`, a ready-to-use `jsFormat` singleton, and `format` (an alias of `jsFormat`, for `--format-module`'s fixed export-name convention). The only behavioral difference is the area built-in dataset: see "Area and built-in dataset" below for what each entry point does when a `rest` names a built-in area nothing was `createDataset`'d at in-memory.

This split exists to fix 10-CORE `todo_item` T034: a static, module-scope `import { readFile } from "node:fs/promises"` breaks any browser bundle that loads it, even unused — found while wiring `@scfloworg/app-framework`'s model datasets into `@scfloworg/app-framework-web`.

## Locator

`js:<rest>` — `rest` is `<area>/<localRest>`, where `area` names that rest's built-in area (see "Area and built-in dataset" below — on the default entry point, `area` doubles as a filesystem path to a YAML file; on `/browser`, it's just a grouping key, never read from disk) and `localRest` names the dataset within this format's in-memory registry. Two locators with the same `rest` string address the same in-memory dataset, for the lifetime of the process (or of the `PersistenceInterface` instance — see below); `localRest` itself is otherwise an arbitrary string, not a file path, and nothing about an ordinary dataset's own data is ever written to disk, on either entry point.

## Storage shape

Per dataset:

```ts
{
  info: { name, model_major_version, model_minor_version, data_major_version, data_minor_version, created_at, updated_at },
  stores: Map<schemaName, Map<key, instance>>,   // one Map per schema, including "schema" and "scalar_type" themselves
  idCounters: Map<schemaName, number>,           // for nextId
}
```

`stores` is genuinely generic — `schema`, `scalar_type`, `task`, `person`, anything a `create: schema` command ever declares, all live in the same kind of per-schema `Map<key, instance>`, exactly as `document_part-definition-persistence_interface.md`'s Scope note describes: nothing here is special-cased for the modelling part vs. the data part. `@scfloworg/core` is the only thing that knows `schema`/`scalar_type` are meta-entities.

Every read (`getInstance`, `listInstances`, `getDataset`) and write (`putInstance`, `updateDataset`, `createDataset`) deep-clones via `JSON.parse(JSON.stringify(...))`, so callers can freely mutate what they get back without corrupting the store, and two calls never hand out aliased objects.

`nextId(rest, schema)` returns `"<schema>_<n>"`, an incrementing per-schema counter — the worked examples in the spec use short ids like `t1`/`c1` for readability, but the spec doesn't require any particular id shape, just uniqueness and no reuse after deletion (which an ever-incrementing counter guarantees).

## Area and built-in dataset

`areaOf(rest)` is the part of `rest` before its *last* `/` (so the path itself may contain `/`s) — the same pure string function on both entry points. `builtinRestFor(rest)` is exactly `areaOf(rest)`: the bare area is itself the rest that area's built-in dataset is read from, no separate in-memory `createDataset` needed at that rest *if* something has already been created there.

**Default entry point (`@scfloworg/format-js`).** The area is additionally treated as a filesystem path to a YAML file, expected to hold a `dumpDataset`-shaped dump — `{dataset, schemas, scalar_types, imports, data}` (`imports`/`data` are ignored; a built-in dataset is `model_only`) — the same shape `dumpDataset(locator, "yaml")` produces. In practice this means the built-in model for an area can be built as an ordinary `model_only` dataset anywhere (in this format or another), then written to that path with `dumpDataset`. `datasetExists`, `getDataset`, `getInstance` and `listInstances` against a `builtinRestFor` result read and parse that file fresh on every single call — nothing about it is cached, so an edit to the file on disk is visible on the very next call that touches it.

**Browser entry point (`@scfloworg/format-js/browser`).** There is no YAML file, no filesystem access at all: `datasetExists`/`getDataset`/`getInstance`/`listInstances` against a `builtinRestFor` result resolve to "no dataset" (or throw `dataset_not_found`, per the usual rules) unless that exact rest was `createDataset`'d in-memory first, by ordinary means (`createDataset` + `putInstance`, or the Model Upgrade flow). A consumer that creates and populates its own built-in dataset in-memory before anything reads it — `@scfloworg/app-framework`'s `ensureApplicationModelBuiltin` — never notices the difference.

On **both** entry points, this makes a built-in-area rest read-only from this format's point of view once something is resolvable there: `createDataset`, `updateDataset`, `putInstance`, `deleteInstance` and `deleteDataset` only ever look at the in-memory registry, never at a file on disk — so calling any of them against a disk-backed rest (default entry point only; `/browser` has no such thing) throws `dataset_not_found` exactly as if nothing were there at all, the same way `createDataset` also checks the YAML file to correctly report `dataset_already_exists` if one already occupies that path.

## Exports

Each entry point exports `createJsPersistenceInterface(name = "js")` and the ready-to-use `jsFormat` singleton it produces — the package's own names for this implementation, used directly by anything in this repo (tests included). `format` is a plain alias of `jsFormat` on each — the fixed export name `packages/repl`'s `--format-module <specifier>` loader requires of every persistent format module, so it can register one without knowing this package's own naming (see `packages/repl/README.md`'s "Persistent format modules"). `src/inMemory.ts` (the shared core) and `src/areaYaml.ts` (the default entry point's disk fallback, isolated so `/browser` never imports it) are internal — neither is part of this package's public surface.

## Deliberate scope for this pass

- **An ordinary dataset's own data is not persistent across process restarts.** This is the in-memory reference format the spec's "Transient" data-storage category describes as the minimum bar ("the minimum required is JavaScript/TypeScript") — it exists to let `@scfloworg/core` be built and tested without also building a real storage backend. A file- or database-backed format is a different package, later. The one exception is an area's built-in dataset on the default entry point (above), which reads straight off a YAML file on disk — everything else stays purely in-memory, on both entry points.
- **One registry per `PersistenceInterface` instance.** `createJsPersistenceInterface()` gives you an isolated dataset registry (handy for test isolation); the exported `jsFormat` singleton is a shared one for convenience in a real process. On a given entry point, both implement the same interface identically.
- **`getInstance` returns `null` for a missing key rather than throwing `key_not_found`.** The spec's Persistence Interface exceptions table names `key_not_found` for both `getInstance` and `deleteInstance`, but the TypeScript signature given for `getInstance` just above it already types the return as `TransientValue | null` — this implementation follows the more specific type, since `@scfloworg/core`'s relation traversal (a dangling relation key) and cascade-delete logic both depend on a null read rather than a thrown exception. `deleteInstance` does throw `key_not_found`, though in practice `@scfloworg/core` never calls it on a key it hasn't just confirmed exists.
