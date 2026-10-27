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
export async function getCommonFlowDomains(mcl, locator, input) {
    const sourceDomains = await domainsOfActor(mcl, locator, input.source);
    const destinationDomains = await domainsOfActor(mcl, locator, input.destination);
    return sourceDomains.filter((domain) => destinationDomains.includes(domain));
}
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
export async function createFlow(mcl, locator, input) {
    const { source, destination, bidirectional = false, display_name, description, tags } = input;
    await assertActorExists(mcl, locator, source);
    await assertActorExists(mcl, locator, destination);
    const { after } = await mcl.runCommand(locator, {
        kind: "create",
        schema: "flow",
        input: {
            source,
            destination,
            bidirectional,
            ...(display_name === undefined ? {} : { display_name: { ...display_name } }),
            ...(description === undefined ? {} : { description: { ...description } }),
            ...(tags === undefined ? {} : { tags: [...tags] }),
        },
    });
    return after[0];
}
async function assertActorExists(mcl, locator, actorId) {
    const actors = await mcl.runCommand(locator, {
        kind: "query",
        schema: "actor",
        filters: { id: actorId },
    });
    if (actors.after.length === 0) {
        throw new Error(`actor "${actorId}" does not exist`);
    }
}
async function domainsOfActor(mcl, locator, actorId) {
    const actors = await mcl.runCommand(locator, {
        kind: "query",
        schema: "actor",
        filters: { id: actorId },
    });
    if (actors.after.length === 0) {
        throw new Error(`actor "${actorId}" does not exist`);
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