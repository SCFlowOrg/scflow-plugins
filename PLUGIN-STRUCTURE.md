# Business plugin structure

Reference document for developing a new business plugin on top of
`core-plugin`. It evolves with the architecture — update it every time a
convention changes.

## Overview

A business plugin consists of **two separated parts**:

```
packages/<name>-core/     the business model — pure, testable, no shell, no React
plugins/<name>/           the UI projection — as declarative as possible (ui.json)
```

Guiding principles:

- **The business package knows nothing about the shell**: no kernel, no
  React, no `ui.json`. It receives everything it needs through
  **injection** (a `MclAccess` + a locator).
- **The UI plugin contains almost no code**: tables, CRUD events and i18n
  are declared in `ui.json` and handled by the generic mechanisms of
  `core-plugin`.
- **A single MCL engine**: `core-plugin` is the only bundle that embeds
  `@scfloworg/core` and the `js` format. Business packages import only
  its **types**.

## 1. The business package — `packages/<name>-core/`

### Contents

```
packages/<name>-core/
  package.json        name: "<name>-core", typed exports
  schemas.yaml        the MCL schemas (source of truth of the model)
  index.ts            exports the schemas + the business functions
```

### The schemas (`schemas.yaml`)

The data model is declared in YAML (readable, commentable). Example:

```yaml
schemas:
  - name: task
    is_root: true
    ui_access: editable
    properties:
      - name: title
        type: string
        mandatory: true
      - name: done
        type: boolean
        default_value: false
```

All MCL constraints are available: `ui_access`, `mandatory`,
`default_value`, `is_array`, `min_length`/`max_length`, relations
(`owner`, `inverse_name`, `inverse_is_array`), scalar types (`enum`,
`pattern`, `minimum`, `maximum`, `date`, `email`, `uuid`, `markdown`…).
Full reference: `packages/core/docs/mcl.md`.

The file is loaded as is (Bun's YAML loader, declared in
`types/yaml.d.ts`) and re-exported by `index.ts`:

```ts
import schemas from "./schemas.yaml";
export const SCHEMAS = schemas;
```

> Eventually, if the package is published from another repo, the YAML
> will be compiled to `.ts`/`.json` at publication time so it stays
> consumable everywhere. The source remains the YAML.

### The business functions

Each function receives a `MclAccess` and a locator **as parameters** —
never an import of core-plugin or the kernel:

```ts
import type { MclAccess } from "@scfloworg/core"; // types only

export async function addTask(
  mcl: MclAccess,
  locator: string,
  values: { title: string },
) {
  await mcl.runCommand(locator, {
    kind: "create",
    schema: "task",
    values,
  });
}
```

### The tests

The package is tested with `bun test`, without the shell, thanks to the
helper from `core-plugin-core` that creates a real MCL session in
memory:

```ts
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";

const { mcl, locator } = await createTestDocument(SCHEMAS);
await addTask(mcl, locator, { title: "A" });
// assertions via mcl.runCommand(locator, { kind: "query", schema: "task" })
```

## 2. The UI plugin — `plugins/<name>/`

### Contents

```
plugins/<name>/
  ui.json           views, i18n, menus — declarative
  src/index.tsx     minimal orchestrator (registrations only)
  tsconfig.json
```

### `src/index.tsx` — the orchestrator

It only does **three things**:

```ts
const plugin: PluginDefinition = {
  id: "<name>",
  dependsOn: ["core-plugin"],

  async setup(ctx: PluginContext) {
    const core = ctx.useApi("core-plugin");
    if (!core) throw new Error("<name> needs core-plugin");

    // 1. publish the schemas into the shared builtin js:app
    await core.registerSchemas("<name>", SCHEMAS);

    // 2. load the UI declaration
    await ctx.ui.load("ui.json");

    // 3. declare the document type (+ optional seed)
    core.registerDocumentType({
      id: "<name>-docs",
      title: ctx.i18n.key("document.title"),
      async onCreate(_docId, mcl, locator) {
        // initial document content, via the business package functions
      },
    });
  },
};
```

No CRUD handlers here: they are generic (see below).

### `ui.json` — the declarative table view

Key convention: **the view `id` is the schema name**. This is what lets
the generic `core-plugin:tableRows` source find the data.

```json
{
  "version": 1,
  "messages": {
    "en": { "document.title": "Tasks", "tasks.view": "Tasks", "...": "..." },
    "fr": { "document.title": "Tâches", "tasks.view": "Tâches", "...": "..." }
  },
  "views": [
    {
      "id": "task",
      "document": "<name>-docs",
      "default": true,
      "title": "tasks.view",
      "type": "table",
      "config": {
        "rows": { "ref": "core-plugin:tableRows" },
        "creatable": true,
        "deletable": true,
        "createEvent": "core-plugin/row.create",
        "commitEvent": "core-plugin/row.update",
        "deleteEvent": "core-plugin/row.delete",
        "columns": [
          { "key": "title", "type": "text", "title": "tasks.title", "editable": true },
          { "key": "done", "type": "boolean", "title": "tasks.done", "editable": true }
        ]
      }
    }
  ]
}
```

This block is **generated** (see §3) then manually adjustable: widths,
order, i18n titles, hidden columns. Generation is non-destructive.

## 3. Table generation — `bun run gen:tables <name>`

The script `scripts/gen-tables.ts` (outside `tools/`, so never
overwritten by `sync:packages`) reads
`packages/<name>-core/schemas.yaml` and produces or updates the view in
`plugins/<name>/ui.json`:

- MCL type → column type (`string`→text, `boolean`→boolean,
  `integer`/`number`→number, `date`→date, `enum`→enum…),
- `ui_access` → `editable`, `creatable`, `deletable`,
- i18n keys by convention `<schema>.<property>`,
- wiring to `core-plugin:tableRows` and the events
  `core-plugin/row.create|update|delete`.

Columns marked `"generated": false` are never touched.

## 4. What core-plugin provides (recap)

| Mechanism | Role |
|---|---|
| `registerSchemas(pluginId, schemas)` | publishes the schemas into the shared builtin `js:app` (with clash detection) |
| `registerDocumentType({ id, title, onCreate })` | one document type = one dataset `js:app/<docId>` |
| `core.mcl` | filtered `MclAccess`: only open documents are writable |
| `core.locatorOf(docId)` / `core.isOpen(docId)` | locator resolution |
| `core.onChange(docId, fn)` | notification on every commit |
| `core-plugin:tableRows` | generic table source (the view id = the schema) |
| `core-plugin/row.create\|update\|delete` | generic CRUD handlers of tables |
| undo/redo | `ApiSession` transactions wired onto the document history |

## 5. Checklist for a new business plugin

1. Create `packages/<name>-core/`: `schemas.yaml` + `index.ts` +
   `package.json`.
2. Write the business functions with injected `MclAccess`.
3. Write the tests with `createTestDocument` (`bun test`).
4. Create `plugins/<name>/`: `src/index.tsx` (orchestrator) +
   `tsconfig.json`.
5. Run `bun run gen:tables <name>` to generate the view in `ui.json`.
6. Adjust `ui.json` (titles, widths, fr/en i18n).
7. Verify: `bun run check`, `bun run test`, then a pass in the browser
   (create the document, add/edit/delete a row, undo/redo).

## Rules that must never be broken

- Never import `@app/kernel/*` other than `@app/kernel/plugin-api`.
- Never import `core-plugin` or the kernel in a business package.
- Never bundle React: the builder rewrites every `react` import to the
  shell's bridge; a React component calls `setReact(ctx.react)` first
  thing in `setup()`.
- Never edit `shell/`, `tools/`, `plugins/_runtime/`,
  `packages/plugin-api/dist/`, nor the copies made by `sync:packages`
  (`packages/core/`, `packages/format-js/`…).
- State is changed only in handlers (event → handler → slice → UI)
  — for MCL plugins, only via `core.mcl` on an open document.
