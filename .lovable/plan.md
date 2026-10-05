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

## Order

Until the package exists in `core` with a `dist/`, the sync would fail. So: I prepare the draft doc and the sync entry now; you move the code and build in `core`; then run `bun run sync:packages` and I switch the imports and remove the local test.

## Open point

The draft `business-model.md` will be placed at `/tmp`-free location `drafts/core-plugin-core/docs/business-model.md` in this repo so you can copy it; it is deleted after the first sync.
