import type { MclAccess } from "@scfloworg/core";
/** The two actors a flow connects, by id. */
export interface FlowEndsInput {
    /** Id of the actor the flow starts from. */
    source: string;
    /** Id of the actor the flow arrives at. */
    destination: string;
}
/** The input of {@link createFlow}. */
export interface CreateFlowInput extends FlowEndsInput {
    /**
     * Whether the flow is bidirectional, that is carries items in both
     * directions between the two actors. `false` when absent.
     */
    bidirectional?: boolean;
    /** Display name of the flow, one entry per language. The flow has no name when absent. */
    display_name?: Record<string, string>;
    /** Markdown description of the flow, one entry per language. The flow has none when absent. */
    description?: Record<string, string>;
    /** Tags of the flow. */
    tags?: string[];
}
/**
 * Lists the flow domains common to two actors, without writing anything.
 *
 * The common domains are the intersection of the `domains` of the types of
 * `source` and `destination`, in the declaration order of `flow_domain`.
 * An interface uses it to accept or refuse a drag and drop between two actors:
 * an empty list refuses it.
 *
 * @returns The common flow domains; an empty list when the actors share none.
 * @throws When an actor does not exist.
 */
export declare function getCommonFlowDomains(mcl: MclAccess, locator: string, input: FlowEndsInput): Promise<string[]>;
/**
 * Creates one flow from `source` to `destination`.
 *
 * The flow takes `input.bidirectional` as its `bidirectional` flag, and
 * `input.display_name`, `input.description` and `input.tags` when they are
 * given. The domains of the two actors are not checked, and no item on flow is
 * created, so the flow violates `flow_carries_item` until items are added.
 * Flows already linking the two actors are neither reused nor reported: the
 * flow is always created.
 *
 * @returns The created flow.
 * @throws When an actor does not exist.
 */
export declare function createFlow(mcl: MclAccess, locator: string, input: CreateFlowInput): Promise<Record<string, unknown>>;
