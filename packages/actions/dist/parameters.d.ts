import type { ValidateFunction } from "ajv/dist/2020.js";
import type { ActionDefinition, JsonSchema, RefResolver } from "./types.js";
/**
 * The parameters of a definition as a JSON Schema object: its JSON text read,
 * or an empty object schema when it declares none. Text that is not JSON, or a
 * schema whose `type` is not `object`, is refused with `constraint_violation`.
 */
export declare function parametersSchema(definition: ActionDefinition): JsonSchema;
/**
 * The validator of a parameters schema, compiled once per schema object. A
 * schema that is not a valid JSON Schema, or uses an unknown keyword, is
 * refused with `constraint_violation`.
 */
export declare function compileParameters(id: string, schema: JsonSchema): ValidateFunction;
/**
 * Checks parameters against the JSON Schema of an action and gives the
 * parameters its body receives: a copy, with the `default` of each absent
 * property, and each `ref` value replaced by the key of the instance it names.
 *
 * `undefined` stands for no parameters, an empty object. Parameters that break
 * the schema are refused with `invalid_parameters`. A `ref` value is resolved
 * by `resolveRef` under the rule of the specification: the instance whose id
 * is the value wins; otherwise the one instance whose `display_name` is the
 * value; no instance or several are refused with `invalid_parameters`. Without
 * `resolveRef`, a `ref` value is kept as it is.
 *
 * `validate` is the compiled validator, which a registry keeps; it is compiled
 * from the definition when absent.
 */
export declare function validateParameters(definition: ActionDefinition, params: unknown, resolveRef?: RefResolver, validate?: ValidateFunction): Promise<unknown>;
//# sourceMappingURL=parameters.d.ts.map