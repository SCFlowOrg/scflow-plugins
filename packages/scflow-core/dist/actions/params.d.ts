import type { ModelActionParamsSchema } from "@scfloworg/core";
/** One property of the JSON Schema of an action's parameters. */
export type ParamProperty = ModelActionParamsSchema["properties"][string];
/** The flow domains, in the declaration order of the `flow_domain` scalar type. */
export declare const FLOW_DOMAINS: readonly ["physical", "information", "financial", "service"];
/**
 * JSON Schema of a text parameter: a string, or a map of language to string.
 *
 * `ParamProperty` requires a single `type`, which cannot express the union, so
 * the union is declared with `anyOf` and cast.
 */
export declare function localizedTextParam(description: string): ParamProperty;
/** JSON Schema of a text parameter that also accepts `null`, to remove the text. */
export declare function nullableLocalizedTextParam(description: string): ParamProperty;
/** JSON Schema of a parameter that holds the id or the name of an entity. */
export declare function refParam(description: string): ParamProperty;
/** JSON Schema of a reference parameter that also accepts `null`, to clear the relation. */
export declare function nullableRefParam(description: string): ParamProperty;
/** JSON Schema of a parameter that holds a list of tags. */
export declare function tagsParam(description: string): ParamProperty;
/**
 * Reads an optional list of non-empty strings.
 *
 * @returns The list without duplicates, or `undefined` when the parameter is absent.
 * @throws When the value is not a list of non-empty strings.
 */
export declare function optionalStringList(value: unknown, param: string): string[] | undefined;
/**
 * Reads an optional boolean.
 *
 * @returns The boolean, or `undefined` when the parameter is absent.
 * @throws When the value is not a boolean.
 */
export declare function optionalBoolean(value: unknown, param: string): boolean | undefined;
/** The roles of a transformation line, in the declaration order of `transformation_role`. */
export declare const TRANSFORMATION_ROLES: readonly ["consumed", "produced"];
/**
 * Reads a required transformation role.
 *
 * @returns `"consumed"` or `"produced"`.
 * @throws When the value is missing or is neither of the two roles.
 */
export declare function requireRole(value: unknown, param: string): "consumed" | "produced";
/**
 * Reads a required flow domain.
 *
 * @returns The domain.
 * @throws When the value is missing or is not one of the four flow domains.
 */
export declare function requireDomain(value: unknown, param: string): string;
/**
 * Reads an optional list of flow domains.
 *
 * @returns The domains without duplicates, or `undefined` when the parameter is absent.
 * @throws When the list is empty or holds a value that is not a flow domain.
 */
export declare function optionalDomains(value: unknown, param: string): string[] | undefined;
