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
export async function getCommonFlowDomains(mcl, locator, input) {
    const sourceDomains = await domainsOfActor(mcl, locator, input.source);
    const destinationDomains = await domainsOfActor(mcl, locator, input.destination);
    return sourceDomains.filter((domain) => destinationDomains.includes(domain));
}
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
export async function createFlowsBetween(mcl, locator, input) {
    const { source, destination, domains, bidirectional = false, display_name } = input;
    const common = (await getCommonFlowDomains(mcl, locator, input)).filter((domain) => domains === undefined || domains.includes(domain));
    if (common.length === 0) {
        return [];
    }
    const { after } = await mcl.runCommand(locator, {
        kind: "create",
        schema: "flow",
        input: common.map((domain) => ({
            domain,
            source,
            destination,
            bidirectional,
            ...(display_name === undefined ? {} : { display_name: { ...display_name } }),
        })),
    });
    return after;
}
async function domainsOfActor(mcl, locator, actorId) {
    const actors = await mcl.runCommand(locator, {
        kind: "query",
        schema: "actor",
        filters: { id: actorId },
    });
    if (actors.after.length === 0) {
        throw new Error(`createFlowsBetween: actor "${actorId}" does not exist`);
    }
    const actor = actors.after[0];
    const types = await mcl.runCommand(locator, {
        kind: "query",
        schema: "actor_type",
        filters: { id: actor.type },
    });
    const actorType = types.after[0];
    return actorType.domains;
}
//# sourceMappingURL=flows.js.map