import type { MclAccess } from "@scfloworg/core";
/** The two actors a set of flows connects, by id. */
export interface CreateFlowsBetweenInput {
    /** Id of the actor the flows start from. */
    source: string;
    /** Id of the actor the flows arrive at. */
    destination: string;
    /**
     * Restricts {@link createFlowsBetween} to these flow domains. A domain that
     * the two actors do not share is ignored. All the common domains when absent.
     */
    domains?: string[];
    /**
     * Whether the created flows are bidirectional, that is carry items in both
     * directions between the two actors. `false` when absent.
     */
    bidirectional?: boolean;
    /**
     * Display name given to every created flow, one entry per language. The
     * created flows have no name when absent.
     */
    display_name?: Record<string, string>;
}
/**
 * Lists the flow domains common to two actors, without writing anything.
 *
 * The common domains are the intersection of the `domains` of the types of
 * `source` and `destination`, in the declaration order of `flow_domain`.
 * An interface uses it to accept or refuse a drag and drop between two actors:
 * an empty list refuses it, and the list gives the domains of the flows that
 * {@link createFlowsBetween} would create.
 *
 * @returns The common flow domains; an empty list when the actors share none.
 * @throws When an actor does not exist.
 */
export declare function getCommonFlowDomains(mcl: MclAccess, locator: string, input: CreateFlowsBetweenInput): Promise<string[]>;
/**
 * Creates one flow per flow domain common to two actors, in one command.
 *
 * The domains are those of {@link getCommonFlowDomains}, narrowed to
 * `input.domains` when it is given; each flow takes one of them as its `domain`
 * and `input.bidirectional` as its `bidirectional` flag; every flow takes
 * `input.display_name` as its `display_name` when it is given.
 * No item on flow is created, so each flow violates `flow_carries_item` until
 * items are added. Flows already linking the two actors are neither reused nor
 * reported: the flows are always created.
 *
 * @returns The created flows; an empty list when the actors share no domain.
 * @throws When an actor does not exist.
 */
export declare function createFlowsBetween(mcl: MclAccess, locator: string, input: CreateFlowsBetweenInput): Promise<Record<string, unknown>[]>;
