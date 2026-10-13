import type { NormalizedScalarType, NormalizedSchema } from "./types.js";
/**
 * Built into the interpreter (the "meta-model"), per
 * document_part-concept-transient_language.md / document_part-feature-scalar_types.md.
 * Never stored in a dataset, always resolvable by name ahead of the dataset's own
 * schemas and scalar types.
 */
/** The four base scalar types every scalar type ultimately extends: `string`, `number`, `integer` and `boolean`. */
export declare const BASE_SCALAR_TYPES: readonly ["string", "number", "integer", "boolean"];
export type BaseScalarType = (typeof BASE_SCALAR_TYPES)[number];
/** Whether `name` is one of `BASE_SCALAR_TYPES`. */
export declare function isBaseScalarType(name: string): name is BaseScalarType;
/** The type's own default value, per the Scalar Types table. */
export declare function baseScalarDefault(base: BaseScalarType): string | number | boolean;
/** The type's own null value — same as default, except boolean, per Property's doc. */
export declare function baseScalarNull(base: BaseScalarType): string | number | boolean | null;
/**
 * String refinements "built into the meta-model" per document_part-feature-scalar_types.md,
 * plus `markdown` — used as a property `type` in the worked examples
 * (document_part-feature-command_examples.md's `comment.body`) and named as a string
 * constraint in the same doc ("the string contains markdown formatting"). The spec's
 * builtin list doesn't include it explicitly; adding it as extends-string with
 * `markdown: true` is the natural reading and is called out here so it's easy to revisit.
 */
export declare const BUILTIN_SCALAR_TYPES: Record<string, NormalizedScalarType>;
/**
 * Meta-schemas for `schema`, `scalar_type`, and `dataset` themselves, hard-coded rather
 * than bootstrapped through Schema Processing (which would need them to already exist).
 * This lets `runCommand({schema: "schema", kind: "query", ...})` work like any other
 * schema, per the `PersistenceInterface` doc comment, without
 * requiring a self-referential bootstrap pass. `property` is intentionally not listed
 * here — it is always `embedded` within a schema's `properties`, never an independently
 * addressable/queryable instance schema.
 */
export declare const META_SCHEMAS: Record<string, NormalizedSchema>;
