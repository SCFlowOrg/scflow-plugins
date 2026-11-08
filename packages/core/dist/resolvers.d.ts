import type { TypeResolutionContext } from "./schemaProcessing.js";
import type { NormalizedScalarType, NormalizedSchema, PersistenceInterface } from "./types.js";
/**
 * Loads every schema and scalar_type currently stored in the dataset (plus the
 * built-in meta-schemas) into plain Maps, so schema/type resolution during a
 * single command or script run can be synchronous. Datasets are expected to be
 * small enough (this is a modelling tool, not a data warehouse) that reloading
 * per command is simpler than incremental caching — see the core README.
 * META_SCHEMAS includes `schema`, `scalar_type`, and `dataset`, so
 * they're all resolvable.
 */
export interface Resolvers {
    ctx: TypeResolutionContext;
    schemas: Map<string, NormalizedSchema>;
    scalarTypes: Map<string, NormalizedScalarType>;
    /**
     * The namespaces of the imports of the dataset, each ending with a dot: an
     * instance whose key starts with one is an imported instance, read-only and
     * reached by a `query` that names its namespace (see `docs/datasets.md`,
     * Imports). Absent: none.
     */
    importNamespaces?: string[];
}
/** The namespace of the import that `key` belongs to, or `undefined` for an instance of the dataset itself. */
export declare function importNamespaceOf(key: string, namespaces: readonly string[]): string | undefined;
/**
 * A deferred, re-callable way to get a locator's `Resolvers` — what
 * script.ts's `createScriptSession`/`runScript` take instead of a resolved
 * `Resolvers` value, so the caching policy (reload every call, load once for
 * one script session, or share one load across many sessions and calls) is
 * entirely up to whoever provides the lookup — plain `loadResolvers` wrapped
 * fresh each time, a value already loaded once and returned as-is on every
 * call, or an `ApiSession`'s per-locator cache (see api.ts). script.ts itself
 * doesn't know or care which.
 */
export type ResolversLookup = () => Promise<Resolvers>;
export declare function loadResolvers(impl: PersistenceInterface, rest: string): Promise<Resolvers>;
//# sourceMappingURL=resolvers.d.ts.map