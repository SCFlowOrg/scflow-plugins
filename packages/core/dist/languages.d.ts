/**
 * Checks the `languages` of a dataset (packages/core/docs/spec/meta-model.md#dataset, *Languages*):
 * an array of `language_code`, none twice. Returns a copy of the list.
 * Throws `constraint_violation` otherwise.
 */
export declare function validateLanguages(value: unknown): string[];
/** The `languages` of a dataset record: `[]` (not stated) when absent. */
export declare function languagesOf(dataset: {
    languages?: unknown;
} | null | undefined): string[];
/**
 * Reads a localized text (`localized_string`, `localized_markdown`) for the
 * language `preferred`: its own entry, else its base language (`pt-BR` falls
 * back to `pt`), else the first language of `languages` (the source language)
 * with the same two steps. Returns `undefined` when none is present. Entries
 * outside `languages` are read like any other: the list never forbids.
 */
export declare function resolveLocalizedText(text: Record<string, string> | null | undefined, languages: readonly string[], preferred?: string): string | undefined;
//# sourceMappingURL=languages.d.ts.map