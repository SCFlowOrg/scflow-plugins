import type { NormalizedProperty, NormalizedSchema } from "./types.js";
/**
 * Small helpers reading the schema-level constraints defined in
 * document_part-definition-schema_constraints.md / document_part-concept-ownership.md.
 * Centralized here so command.ts, filter.ts and api.ts agree on what they mean.
 */
export declare function isEmbedded(schema: NormalizedSchema): boolean;
export declare function isSharedByName(schema: NormalizedSchema): boolean;
/** Every non-embedded schema is "shared" — by name if `shared_by_name`, else by generated id. */
export declare function isShared(schema: NormalizedSchema): boolean;
export declare function isRoot(schema: NormalizedSchema): boolean;
/** "name" for shared_by_name schemas, "id" for plain shared schemas, null if embedded. */
export declare function keyPropertyName(schema: NormalizedSchema): "name" | "id" | null;
export declare function findProperty(schema: NormalizedSchema, name: string): NormalizedProperty | undefined;
/** Relation properties that own the instance they point at ("this is owned by that"). */
export declare function ownerProperties(schema: NormalizedSchema): NormalizedProperty[];
