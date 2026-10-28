import { assertCarryable, holdItem } from "./actions/items.js";
import { labelOf } from "./actions/refs.js";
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
 * given. The domains of the two actors are not checked. Flows already linking
 * the two actors are neither reused nor reported: the flow is always created.
 *
 * A flow between an actor and one of its child actors, in either direction, is
 * a transport inside the actor and must carry an item (rule
 * `internal_flow_item`). When `input.item` is given, its domain must be among
 * the domains of both actors (rule `carried_item_domain`), and the flow makes
 * the source and the destination hold it (rule `flow_ends_hold_item`): an
 * `item_at_actor` is created for each end that lacks one. Everything is checked
 * before anything is written.
 *
 * @returns The created flow.
 * @throws When an actor or the item does not exist, when a flow between an actor
 *   and its child gives no item, or when the domain of the item is not among
 *   the domains of an end.
 */
export async function createFlow(mcl, locator, input) {
    const { source, destination, item, bidirectional = false, display_name, description, tags } = input;
    const sourceActor = await loadInstance(mcl, locator, "actor", source);
    const destinationActor = await loadInstance(mcl, locator, "actor", destination);
    if (item === undefined && isParentChild(sourceActor, destinationActor)) {
        throw new Error(`a flow between "${labelOf(sourceActor)}" and "${labelOf(destinationActor)}", one being the parent of the other, must carry an item`);
    }
    const itemInstance = item === undefined ? undefined : await loadInstance(mcl, locator, "item", item);
    if (itemInstance !== undefined) {
        await assertCarryable(mcl, locator, sourceActor, destinationActor, itemInstance);
    }
    const { after } = await mcl.runCommand(locator, {
        kind: "create",
        schema: "flow",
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
    if (itemInstance !== undefined) {
        await holdItem(mcl, locator, sourceActor, itemInstance);
        await holdItem(mcl, locator, destinationActor, itemInstance);
    }
    return after[0];
}
/**
 * Sets the item of a flow that carries none.
 *
 * The item of a flow never changes and is never removed, so the call throws
 * when the flow carries another item, and changes nothing when it already
 * carries `input.item`. The domain of the item must be among the domains of both
 * ends of the flow (rule `carried_item_domain`), and an `item_at_actor` is
 * created for each end that lacks one (rule `flow_ends_hold_item`).
 *
 * @returns The flow.
 * @throws When the flow or the item does not exist, when the flow carries another
 *   item, or when the domain of the item is not among the domains of an end.
 */
export async function setFlowItem(mcl, locator, input) {
    const flow = await loadInstance(mcl, locator, "flow", input.flow);
    const item = await loadInstance(mcl, locator, "item", input.item);
    const current = flow.item;
    if (current === item.id) {
        return flow;
    }
    if (current) {
        throw new Error(`flow "${flow.id}" already carries an item: the item of a flow never changes and is never removed`);
    }
    const source = await loadInstance(mcl, locator, "actor", flow.source);
    const destination = await loadInstance(mcl, locator, "actor", flow.destination);
    await assertCarryable(mcl, locator, source, destination, item);
    const { after } = await mcl.runCommand(locator, {
        kind: "update",
        schema: "flow",
        filters: { id: flow.id },
        input: { item: item.id },
    });
    await holdItem(mcl, locator, source, item);
    await holdItem(mcl, locator, destination, item);
    return after[0];
}
/** True when one actor is the parent of the other. */
function isParentChild(first, second) {
    return first.parent_actor === second.id || second.parent_actor === first.id;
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
    const actor = await loadInstance(mcl, locator, "actor", actorId);
    const types = await mcl.runCommand(locator, {
        kind: "query",
        schema: "actor_type",
        filters: { id: actor.type },
    });
    const actorType = types.after[0];
    return actorType.domains;
}
//# sourceMappingURL=flows.js.map