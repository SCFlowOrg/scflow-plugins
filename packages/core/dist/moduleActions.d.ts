import type { DatasetModel } from "./datasetModules.js";
import type { LoadedModule } from "./modules.js";
import type { AuthoredCommand, CommandResult, MclAccess } from "./types.js";
/**
 * The actions of a module as the engine knows them (see Action in
 * `docs/spec/meta-model.md`): the actions generated from its schemas, the write
 * limit of an action and the resolution of `ref` values. An action here has the
 * shape of an `Action` of `@scfloworg/actions`, which this package does not
 * import.
 */
/** What the body of a generated action receives: access to its dataset. */
export interface GeneratedActionContext extends MclAccess {
    readonly locator: string;
}
/** An action generated from a schema, with its body. */
export interface GeneratedAction {
    readonly id: string;
    readonly title: string;
    readonly description: string;
    readonly kind: "read" | "action";
    readonly destructive: boolean;
    /** The parameters, a JSON Schema object that may use `ref`. */
    readonly parameters: Record<string, unknown>;
    /** The canonical names of the schemas the action writes. */
    readonly writes: readonly string[];
    run(params: Record<string, unknown>, context: GeneratedActionContext): Promise<unknown>;
}
/**
 * The actions generated for the schemas of `module` in the dataset model
 * `model`: create, update and delete under the namespace of the module, and the
 * update and read of a facet. See Generated actions in
 * `docs/spec/meta-model.md`. A signature never holds the properties of a facet.
 */
export declare function generatedActions(model: DatasetModel, module: LoadedModule): GeneratedAction[];
/**
 * The ids of the actions generated for the schemas of `module`, without a
 * dataset: the same ids as `generatedActions` gives, which a skill may name in
 * its `uses` (see Skill in `docs/spec/meta-model.md`). The schemas of a module
 * set are those of a dataset model less the properties of facets and the
 * generated inverse relations, which no signature holds.
 */
export declare function generatedActionIds(module: LoadedModule): string[];
/**
 * Refuses, with `write_not_declared`, a command of an action of module
 * `moduleKey` that writes outside `writes`, the canonical names of the schemas
 * it declares. A `create` and a `delete` write the schema of the command; an
 * `update` writes it when it sets one of its own properties, and writes a facet
 * for each property of that facet it sets. A query writes nothing, and a schema
 * that does not resolve is left for the command to refuse.
 */
export declare function checkActionWrite(model: DatasetModel, moduleKey: string, writes: ReadonlySet<string>, raw: AuthoredCommand): void;
/** What finds the instances a `ref` value names: see `RefResolver` of `@scfloworg/actions`. */
export type EngineRefResolver = (schema: string, value: string) => Promise<{
    id: string | null;
    names: string[];
}>;
/**
 * The resolver of `ref` values on a dataset of model `model`: the key of the
 * instance whose id is the value, and the keys of the instances whose
 * `display_name` is the value, in any language. `query` runs a command on the
 * dataset. A schema that does not resolve has no instance.
 */
export declare function createRefResolver(model: DatasetModel, query: (command: AuthoredCommand) => Promise<CommandResult>): EngineRefResolver;
/**
 * The canonical form of the `ref` values of `parameters`, as written in module
 * `moduleKey`: a short name becomes the qualified one, so one resolver serves
 * every module. A `ref` that names no schema throws `constraint_violation`.
 */
export declare function canonicalParameters(model: DatasetModel, moduleKey: string, id: string, parameters: unknown): unknown;
//# sourceMappingURL=moduleActions.d.ts.map