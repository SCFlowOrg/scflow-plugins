import type { ActionDefinition } from "./types.js";
/** What a host plugs in to describe a call: the names of objects and the translations. */
export interface DescribeOptions {
    /**
     * The name of the instance of `schema` whose key is `id`, or `undefined` when
     * it has none. This package reads no instance: the host does.
     */
    label?(schema: string, id: string): string | undefined | Promise<string | undefined>;
    /**
     * The translation of `key` with `vars`, or `undefined` when there is none.
     * The keys are `action.<id>.title`, `action.<id>.param.<name>` and
     * `action.<id>.summary`, whose variables are the parameters as they are shown.
     */
    t?(key: string, vars?: Readonly<Record<string, string>>): string | undefined;
    /** The language of the localized texts, tried first. */
    language?: string;
}
/**
 * The call of an action as a short line for a person who approves it: the
 * title of the action, then its parameters by name and value. A value that
 * names an instance (`ref`) is shown by the name `options.label` gives, never
 * by its uuid; a uuid that is not found is cut to its last four characters.
 * Texts come from `options.t`, then from the `title` of the action, then from
 * its id.
 */
export declare function describeCall(action: ActionDefinition, params: unknown, options?: DescribeOptions): Promise<string>;
//# sourceMappingURL=describe.d.ts.map