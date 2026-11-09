import type { NormalizedProperty, NormalizedSchema } from "./types.js";
/**
 * Small helpers reading the schema-level constraints defined in
 * packages/core/docs/spec/meta-model.md#schema-constraints / packages/core/docs/spec/meta-model.md#ownership.
 * Centralized here so command.ts, filter.ts and api.ts agree on what they mean.
 */
/** Whether the schema is `embedded`: its instances live inside their owner and have no key of their own. */
export declare function isEmbedded(schema: NormalizedSchema): boolean;
/** Whether the schema is `shared_by_name`: its instances are keyed by their `name`. */
export declare function isSharedByName(schema: NormalizedSchema): boolean;
/** Every non-embedded schema is "shared" — by name if `shared_by_name`, else by generated id. */
export declare function isShared(schema: NormalizedSchema): boolean;
/** Whether the schema is `is_root`: its instances have no owner instance, the dataset owns them. */
export declare function isRoot(schema: NormalizedSchema): boolean;
/** "name" for shared_by_name schemas, "id" for plain shared schemas, null if embedded. */
export declare function keyPropertyName(schema: NormalizedSchema): "name" | "id" | null;
/** The property of `schema` called `name`, or `undefined` when it has none. */
export declare function findProperty(schema: NormalizedSchema, name: string): NormalizedProperty | undefined;
/** Relation properties that own the instance they point at ("this is owned by that"). */
export declare function ownerProperties(schema: NormalizedSchema): NormalizedProperty[];
//# sourceMappingURL=schema.d.ts.map