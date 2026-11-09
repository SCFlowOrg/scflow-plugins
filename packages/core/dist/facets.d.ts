import type { TypeResolutionContext } from "./schemaProcessing.js";
import type { Key, NormalizedProperty, NormalizedSchema, PersistenceInterface, TransientObject, TransientValue } from "./types.js";
/**
 * Facets, per packages/core/docs/spec/meta-model.md#facet and the *Facets* parts
 * of `model-command-language.md` (Command, Filter, Schema Processing).
 *
 * A schema F with the constraint `facet_of: T` adds its properties to T and to
 * every schema extending T, under the namespace of the module of F. The module
 * schemas are never changed: the dataset model (`buildDatasetModel` in
 * `datasetModules.ts`) adds to each target, for the modules the dataset uses,
 * one property per property of F, named `namespace.property` and tagged by the
 * internal constraint `__facet` with the key of F. Their values are stored in
 * the instance of F that has the key of the instance of T, and only the values
 * that are set: an unset value has no entry.
 *
 * Inside the engine, an instance holds the values of its facets under their
 * qualified names (`"carbon.co2": 12`), so a facet property is read, filtered
 * and validated like a property of the target. A command takes and returns
 * them as a nested mapping (`carbon: {co2: 12}`): `flattenQualified` and
 * `nestQualified` convert at that boundary.
 */
/** The internal constraint naming, on a property of a target, the facet that adds it. */
export declare const FACET_TAG = "__facet";
/** Whether `prop` belongs to its schema itself rather than being added by a facet. */
export declare function isOwnProperty(prop: NormalizedProperty): boolean;
/** The key of the facet that adds `prop` to its schema, or `undefined` for a property of the schema itself. */
export declare function facetOfProperty(prop: NormalizedProperty): string | undefined;
/** The target `schema` is a facet of, or `undefined` when it is not a facet. */
export declare function facetTargetOf(schema: NormalizedSchema): string | undefined;
/** Whether `schema` is a facet: it carries `facet_of`. */
export declare function isFacet(schema: NormalizedSchema): boolean;
/** The namespace a qualified name starts with (`carbon` for `carbon.co2`), or `undefined` for a short name. */
export declare function namespaceOfName(name: string): string | undefined;
/** Whether `prop` is qualified by a namespace: a property of a facet, or a virtual relation from another module. */
export declare function isQualifiedProperty(prop: NormalizedProperty): boolean;
/** The namespaces under which `schema` carries qualified properties, in the order of its properties. */
export declare function qualifiedNamespacesOf(schema: NormalizedSchema): string[];
/** The keys of the facets whose properties `schema` carries, in the order of its properties. */
export declare function facetNamesOf(schema: NormalizedSchema): string[];
/**
 * The name of the virtual relation generated on the target of `prop`, a
 * relation with an `inverse_name` declared on the schema `declaringName`: its
 * `inverse_name`, qualified by the namespace of the declaring schema when the
 * target belongs to another module (see Schema Processing, *Virtual relations
 * across modules*).
 */
export declare function generatedInverseName(declaringName: string, prop: NormalizedProperty): string;
/**
 * The property a path reaches from segment `i` on `schema`: the property named
 * by the segment, or, when there is none, the qualified property named by the
 * segment and the next one (`carbon.co2`). `consumed` is the number of
 * segments it takes.
 */
export declare function resolvePathSegment(schema: NormalizedSchema, path: readonly string[], i: number): {
    prop: NormalizedProperty | undefined;
    name: string;
    consumed: number;
};
/**
 * Checks the rules a facet follows on its own description and its target,
 * each breach a `constraint_violation` (Schema Processing, *Facets*): no `name`
 * property, no `shared_by_name`, `embedded` or `is_root`, no `extends`; no
 * property that is a `mandatory` relation or carries `inverse_name`, `owns` or
 * `owner`; a target that resolves (`unknown_extends_target` otherwise), and is
 * neither a facet nor `embedded`. A schema without `facet_of` is not checked,
 * except that it cannot extend a facet. The rules that need every schema of
 * the dataset are checked by `assembleFacets`.
 */
export declare function validateFacetSchema(schemaName: string, properties: NormalizedProperty[], constraints: Record<string, TransientValue>, parent: NormalizedSchema | undefined, ctx: TypeResolutionContext): void;
/**
 * Adds to the schemas of a dataset the properties of its facets: on the
 * target of each facet and on every schema extending it, each property of the
 * facet under the name `namespace.property`, tagged with `__facet`. Runs after
 * the virtual relations are generated, since their names share the namespace.
 *
 * Throws `constraint_violation` when a relation of any schema targets a facet,
 * when two properties of one module on one target share a name, and when a
 * property of a schema is named like a namespace under which it carries
 * qualified properties.
 */
export declare function assembleFacets(schemas: Map<string, NormalizedSchema>): void;
/**
 * The input entry `item` of a command on `schema` with its namespaces
 * flattened: `carbon: {co2: 12}` becomes `"carbon.co2": 12`. A key that is no
 * namespace of `schema` is kept as it is. A namespace whose value is not a
 * mapping throws `constraint_violation`, a name in it that is no property of
 * `schema` throws `unknown_property`.
 */
export declare function flattenQualified(schema: NormalizedSchema, item: TransientObject): TransientObject;
/**
 * `value` with its qualified keys nested by namespace, as a command returns
 * it: `"carbon.co2": 12` becomes `carbon: {co2: 12}`. Only the keys of the
 * mapping itself are qualified; any other value is returned as it is.
 */
export declare function nestQualified(value: TransientValue): TransientValue;
/**
 * Reads into `instance`, an instance of `schema` with key `key`, the values
 * its facets hold for it, under their qualified names. A value with no entry
 * reads as its `default_value`, and is left out when it has none. Returns
 * `instance`.
 */
export declare function mergeFacetValues(impl: PersistenceInterface, rest: string, ctx: TypeResolutionContext, schema: NormalizedSchema, key: Key, instance: TransientObject): Promise<TransientObject>;
/**
 * Applies `changes`, values by qualified name, to the facet instances of the
 * instance with key `key` of `schema`: a value is set, `null` or `undefined`
 * unsets it. The instance of a facet is created on its first value, and
 * removed once it holds none. A name that is no facet property is ignored.
 */
export declare function writeFacetValues(impl: PersistenceInterface, rest: string, ctx: TypeResolutionContext, schema: NormalizedSchema, key: Key, changes: TransientObject): Promise<void>;
/** Deletes the facet instances of the instance with key `key` of `schema`, whatever their module. */
export declare function deleteFacetInstances(impl: PersistenceInterface, rest: string, ctx: TypeResolutionContext, schema: NormalizedSchema, key: Key): Promise<void>;
//# sourceMappingURL=facets.d.ts.map