# Move `core-plugin-core` to the `core` repository

Yes, it is a good move: `core-plugin-core` is pure logic (no shell, no kernel), it depends only on `@scfloworg/core` and `@scfloworg/format-js`, and business packages need its test helper. It belongs next to them.

## In the `core` repository (your side)

- Add `packages/core-plugin-core/` (published as `@scfloworg/core-plugin-core`), with `index.ts`, `types.ts`, `testing.ts` and the tests.
- It must publish a `dist/` (like `core` and `format-js`), with exports `"."` and `"./testing"`, and `docs/business-model.md` in its published files.
- Move `tests/core-plugin.test.ts` there.

## In this workspace

1. **Sync script** (`scripts/sync-packages.ts`): add
   `{ repo: "core", dir: "packages/core-plugin-core", dest: "packages/core-plugin-core", required: ["docs/business-model.md"] }`.
   The local copy then becomes a synced copy, never edited by hand.
2. **Imports**: rename `core-plugin-core` to `@scfloworg/core-plugin-core` in `plugins/core-plugin/src/index.tsx` and `src/api.ts`; add `tsconfig.json` paths for `@scfloworg/core-plugin-core` and `/testing` pointing to `packages/core-plugin-core/dist/...`.
3. **Tests**: `tests/core-plugin.test.ts` is removed here (it lives in `core`); business package tests import `@scfloworg/core-plugin-core/testing`.
4. **Docs split**:
   - New `docs/business-model.md` for `core-plugin-core` (written here as a draft for you to move into the `core` repo): sections 1 (business package), the `createTestDocument` testing part, the "core-plugin provides" recap limited to the model side, and the business-package rules.
   - `PLUGIN-STRUCTURE.md` keeps only the UI side (plugin orchestrator, `ui.json`, `gen:tables`, UI checklist) and links to the business-model doc in `packages/core-plugin-core/docs/`.
5. **Rules**: update `AGENTS.md` and project knowledge: `packages/core-plugin-core/` is a synced copy, not editable.

## Prepare `packages/core-plugin-core/` to be copied as is

Make the folder self-contained so you can drop it into `core/packages/`:

- `package.json`: name `@scfloworg/core-plugin-core`, `version`, `type: module`, `exports` (`"."`, `"./testing"`, `"./types"`) pointing to `dist/`, `types`, `files: ["dist", "docs"]`, `dependencies` on `@scfloworg/core` and `@scfloworg/format-js` (workspace versions), `js-yaml` if needed, `scripts.build: "tsc -p tsconfig.build.json"`, `scripts.test: "bun test"`.
- `tsconfig.build.json`: emits `dist/` with declarations (same settings style as `core`).
- `tests/core-plugin.test.ts` moved into `packages/core-plugin-core/tests/`, importing relatively.
- `docs/business-model.md`: the business-model part of `PLUGIN-STRUCTURE.md`.
- `README.md`: short purpose + API summary + link to the doc.
- Here, until the first sync, the workspace keeps working from the sources: `tsconfig.json` paths map `@scfloworg/core-plugin-core` to `dist/` first, then to the `.ts` sources as a fallback; root `bun run test` includes the moved test.

## Order

1. Now: prepare the folder (above), switch imports to `@scfloworg/core-plugin-core`, add the sync entry, split the docs. Everything stays green here.
2. You: copy the folder into `core` and build it there (no publishing needed: the sync copies the files `npm pack` would publish, same as `core` and `format-js`). The `exports`/`files` setup keeps it ready for a later `bun add`.
3. Then `bun run sync:packages` (with `core` as a sibling folder) replaces the local folder with the published copy; I drop the source fallback path.
