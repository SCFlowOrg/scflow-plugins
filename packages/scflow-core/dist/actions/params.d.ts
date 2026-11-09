import type { GeneratedActionContext } from "@scfloworg/core";
/**
 * What the body of an action reaches the dataset through: an `MclAccess` and the
 * locator of the dataset the action runs on. An `ActionContext` of
 * `@scfloworg/environment` is one.
 */
export type ActionAccess = GeneratedActionContext;
/** The parameters of an action, a JSON Schema object that may use the keyword `ref`. */
export interface ActionParameters {
    type: "object";
    properties: Record<string, ParamProperty>;
    required?: readonly string[];
    additionalProperties?: boolean;
    minProperties?: number;
}
/**
 * A model action of the package, with the shape of an `Action` of
 * `@scfloworg/actions`: its declaration, which agrees with `module.yaml`, and
 * its body. The registry checks the parameters and resolves each `ref` to a key
 * before `run`, so a body validates nothing by hand.
 */
export interface ScflowActionDefinition<TParams, TResult> {
    /** The namespace of the module, a slash and a name. */
    readonly id: string;
    readonly title: string;
    readonly description: string;
    /** `read` writes nothing; `action`, the default, writes. */
    readonly kind?: "read" | "action";
    /** Whether the action may destroy data. */
    readonly destructive?: boolean;
    /** The short names of the schemas of `scflow:core` the action writes. */
    readonly writes: readonly string[];
    readonly parameters: ActionParameters;
    run(params: TParams, context: ActionAccess): Promise<TResult>;
}
/** One property of the JSON Schema of an action's parameters. */
export interface ParamProperty {
    type: string;
    description?: string;
    [key: string]: unknown;
}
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
/**
 * JSON Schema of a parameter that holds the id or the display name of an
 * instance of `schema`, a short name of the module. The body receives its key.
 */
export declare function refParam(schema: string, description: string): ParamProperty;
/** JSON Schema of a reference parameter that also accepts `null`, to clear the relation. */
export declare function nullableRefParam(schema: string, description: string): ParamProperty;
/** JSON Schema of a parameter that holds a list of tags. */
export declare function tagsParam(description: string): ParamProperty;
/** JSON Schema of the `cascade` parameter of a delete action. */
export declare function cascadeParam(description: string): ParamProperty;
/** The values of a list without duplicates, or `undefined` when the parameter is absent. */
export declare function unique<T>(values: readonly T[] | undefined): T[] | undefined;
//# sourceMappingURL=params.d.ts.map