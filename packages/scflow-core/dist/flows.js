import { holdItem } from "./actions/items.js";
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
 * given. Flows already linking the two actors are neither reused nor reported:
 * the flow is always created.
 *
 * When `input.item` is given, an `item_at_actor` is created for each end that
 * lacks one, as the rule `flow_ends_hold_item` requires. The engine refuses a
 * breach of the rules of a flow, such as `internal_flow_item` and
 * `carried_item_domain`.
 *
 * @returns The created flow.
 * @throws When an actor or the item does not exist, or when a rule is broken.
 */
export async function createFlow(mcl, locator, input) {
    const { source, destination, item, bidirectional = false, display_name, description, tags } = input;
    if (item !== undefined) {
        await holdItem(onDataset(mcl, locator), source, item);
        await holdItem(onDataset(mcl, locator), destination, item);
    }
    const { after } = await mcl.runCommand(locator, {
        kind: "create",
        schema: "scflow.flow",
        input: {
            source,
            destination,
            bidirectional,
            ...(item === undefined ? {} : { item }),
            ...(display_name === undefined ? {} : { display_name: { ...display_name } }),
            ...(description === undefined ? {} : { description: { ...description } }),
            ...(tags === undefined ? {} : { tags: [...tags] }),
        },
    });
    return after[0];
}
/**
 * Sets the item of a flow.
 *
 * An `item_at_actor` is created for each end that lacks one, as the rule
 * `flow_ends_hold_item` requires. The `item` of a flow is `set_once`, so another
 * item is refused and the same item changes nothing. The engine refuses a breach
 * of the rule `carried_item_domain`.
 *
 * @returns The flow.
 * @throws When the flow or the item does not exist, or when a rule is broken.
 */
export async function setFlowItem(mcl, locator, input) {
    const flow = await loadInstance(mcl, locator, "scflow.flow", input.flow);
    await holdItem(onDataset(mcl, locator), flow.source, input.item);
    await holdItem(onDataset(mcl, locator), flow.destination, input.item);
    const { after } = await mcl.runCommand(locator, {
        kind: "update",
        schema: "scflow.flow",
        filters: { id: flow.id },
        input: { item: input.item },
    });
    return after[0];
}
/** The access of the actions on the dataset `locator`. */
function onDataset(mcl, locator) {
    return { locator, runCommand: (at, command) => mcl.runCommand(at, command), runScript: (at, script) => mcl.runScript(at, script) };
}
/** Reads one instance by id; the id of a missing instance is quoted in the error. */
async function loadInstance(mcl, locator, schema, id) {
    const { after } = await mcl.runCommand(locator, { kind: "query", schema, filters: { id } });
    if (after.length === 0) {
        throw new Error(`${schema} "${id}" does not exist`);
    }
    return after[0];
}
async function domainsOfActor(mcl, locator, actorId) {
    const actor = await loadInstance(mcl, locator, "scflow.actor", actorId);
    const types = await mcl.runCommand(locator, {
        kind: "query",
        schema: "scflow.actor_type",
        filters: { id: actor.type },
    });
    const actorType = types.after[0];
    return actorType.domains;
}
//# sourceMappingURL=flows.js.map