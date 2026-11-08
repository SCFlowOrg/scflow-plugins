import type { ActionAccess } from "./params.js";
/** An instance of a schema, as a query returns it: its `id` and its properties. */
export type Instance = Record<string, unknown> & {
    id: string;
};
/**
 * Reads one instance by its key.
 *
 * @param context The access to the dataset.
 * @param schema The qualified name of the schema, for example `"scflow.actor"`.
 * @param id The key of the instance.
 * @returns The instance.
 * @throws When no instance has this key.
 */
export declare function loadInstance(context: ActionAccess, schema: string, id: unknown): Promise<Instance>;
/**
 * Finds the instance that a reference designates, for a parameter whose schema
 * is only known when the action runs, which the keyword `ref` cannot name.
 *
 * The reference is the id of the instance, or the exact `display_name` of one
 * instance, in any language. An id wins over a name that equals it.
 *
 * @param context The access to the dataset.
 * @param schema The qualified name of the schema.
 * @param ref The id or the name given by the caller.
 * @param param The name of the parameter, quoted in the error message.
 * @returns The instance.
 * @throws When the reference matches no instance, or is a name shared by several instances (the error lists their ids).
 */
export declare function resolveRef(context: ActionAccess, schema: string, ref: string, param: string): Promise<Instance>;
/** The names of an instance, one per language of its `display_name`. */
export declare function namesOf(instance: Instance): string[];
/**
 * A short label of an instance for an error message: its first display name, or its id.
 */
export declare function labelOf(instance: Instance): string;
//# sourceMappingURL=refs.d.ts.map