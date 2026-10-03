import { BASE_SCALAR_TYPES } from "./builtins.js";
import type { NormalizedProperty, NormalizedScalarType, NormalizedSchema, TransientValue } from "./types.js";
export declare function processPropertyDescription(raw: TransientValue, inherited?: NormalizedProperty): NormalizedProperty;
export declare function processSchemaDescription(raw: TransientValue, ctx: TypeResolutionContext): NormalizedSchema;
export declare function processScalarTypeDescription(raw: TransientValue, resolveScalarType: (name: string) => NormalizedScalarType | undefined): NormalizedScalarType;
export type ResolvedType = {
    kind: "scalar";
    base: (typeof BASE_SCALAR_TYPES)[number];
    constraints: Record<string, TransientValue>;
} | {
    kind: "relation";
    schema: NormalizedSchema;
};
export interface TypeResolutionContext {
    resolveSchema(name: string): NormalizedSchema | undefined;
    resolveScalarType(name: string): NormalizedScalarType | undefined;
}
export declare function resolveType(typeName: string, ctx: TypeResolutionContext): ResolvedType;
export declare function scalarDefaultValue(resolved: Extract<ResolvedType, {
    kind: "scalar";
}>): TransientValue;
export declare function scalarNullValue(resolved: Extract<ResolvedType, {
    kind: "scalar";
}>): TransientValue;
/**
 * The schema's `propertyRoles` — `Record<role, propertyName>` — handed to
 * `PersistenceInterface`'s `getInstance`/`listInstances`/`putInstance` per
 * document_part-definition-persistence_interface.md. Assumes `schema` already
 * passed `validatePropertyRoles` (true for anything that went through
 * `processSchemaDescription`), so no re-validation here — just extraction.
 * Deliberately not memoized: `schema.properties` is already resolved,
 * in-memory data by the time anything calls this (Schema Processing has
 * already flattened `extends`), so this is a handful of property-array scans,
 * not an I/O cost worth caching against.
 */
export declare function derivePropertyRoles(schema: NormalizedSchema): Record<string, string>;
/**
 * Shared empty-roles constant for every call site that operates on
 * `scalar_type`/`import` themselves (or the internal upgrade-locator
 * schemas) — none of those carries a role, per both docs' "Property
 * roles" sections. Frozen so nothing downstream can mutate a shared instance.
 */
export declare const NO_ROLES: Record<string, string>;
/**
 * The `schema` meta-schema's own roles — its `content` property carries
 * `is_content` (document_part-definition-schema.md), so a `schema` instance
 * reaches storage with a content role the same way any other instance does,
 * and every call site reading or writing one passes this rather than
 * `NO_ROLES`. Derived once from `META_SCHEMAS`, which is fixed at build time.
 */
export declare const SCHEMA_ROLES: Record<string, string>;
