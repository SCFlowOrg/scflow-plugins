# Multilingual fields: value types for localized_string / localized_markdown

Provisional: to be confirmed once the synced `core` (with `docs/multilingual.md`) is in the project. Step 1 checks the exact storage shape of these types.

## Principle

- Schema, property and enum names stay i18n keys handled by the framework (`ui.json` messages): no change.
- Only the **values** of `localized_string` / `localized_markdown` properties get dedicated value types, shown in the current language.

## Proposal

1. **Read** `packages/core/docs/multilingual.md`: value shape (likely a `{ locale: text }` map, or something else), fallback language, MCL commands for reading or writing a single language.
2. **Two value types in core-plugin**, registered with `ctx.registerValueType`:
   - `core-plugin:localized_string`: shows the text in the current language (`ValueFormatContext.locale`), falling back to the default language and then the first available one, with a small marker when the text falls back. The editor edits the current language and keeps the others as they are; a small menu shows and edits every language.
   - `core-plugin:localized_markdown`: same behaviour with a multiline editor and rendered markdown.
   - Config: `{ fallback?: string }`.
3. **gen-tables**: add `localized_string -> core-plugin:localized_string` and `localized_markdown -> core-plugin:localized_markdown` to the built-in mapping (tables and property panels), following custom `extends` chains as today.
4. **Relations**: `core-plugin:relation` shows a localized `display_name` in the current language when it is one.
5. **Tests**: unit tests for language resolution and fallback, and for merging an edit without losing the other languages.

## Framework changes

None expected: `ValueFormatContext` already carries `locale`, and value types are re-rendered when the language changes. To confirm in step 1. A change would be needed only if editors (`ValueEditorProps`) don't receive the locale. In that case the fallback is `ctx.i18n.locale` read in core-plugin, which needs no framework change.

## Technical details

- New file `plugins/core-plugin/src/localized.tsx`, wired in `index.tsx`.
- Pure helpers (`resolveLocalized`, `setLocalized`) kept React-free and tested with `bun test`.
- Regenerate `plugins/scflow/ui.json` if scflow-core uses these types.
