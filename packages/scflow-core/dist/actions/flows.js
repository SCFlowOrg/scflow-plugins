import { cascadeParam, localizedTextParam, nullableLocalizedTextParam, refParam, tagsParam, unique } from "./params.js";
import { createFlow, setFlowItem } from "../flows.js";
import { localizedText } from "./text.js";
/** Creates a flow between two actors; see `scflow/create_flow` in the topic `scflow/actions`. */
export const createFlowAction = {
    id: "scflow/create_flow",
    writes: ["flow", "item_at_actor"],
    title: "Create a flow",
    description: "Creates a flow from a source actor to a destination actor and returns it. " +
        "Set bidirectional to true so that the flow carries items in both directions; it is one-way otherwise. " +
        "Give display_name to name the flow; it has no name otherwise. " +
        "A flow carries at most one item, given by item. A flow between an actor and one of its child actors, in either direction, " +
        "must carry an item, otherwise the action fails. The domain of the item must be among the domains of both actors, " +
        "and the actors that do not hold the item yet hold it afterwards.",
    parameters: {
        type: "object",
        properties: {
            source: refParam("actor", "Id or name of the actor the flow starts from."),
            destination: refParam("actor", "Id or name of the actor the flow arrives at."),
            item: refParam("item", "Id or name of the item the flow carries; required between an actor and its child."),
            bidirectional: {
                type: "boolean",
                description: "Whether the flow carries items in both directions; false when omitted.",
            },
            display_name: localizedTextParam("Display name of the flow, a string or a map of language to string; the flow has no name when omitted."),
            description: localizedTextParam("Markdown description of the flow."),
            tags: tagsParam("Tags of the flow."),
        },
        required: ["source", "destination"],
        additionalProperties: false,
    },
    async run(params, context) {
        const bidirectional = params.bidirectional;
        const display_name = params.display_name === undefined ? undefined : await localizedText(context, params.display_name);
        const description = params.description === undefined ? undefined : await localizedText(context, params.description);
        const tags = unique(params.tags);
        const flow = await createFlow(context, context.locator, {
            source: params.source,
            destination: params.destination,
            ...(params.item === undefined ? {} : { item: params.item }),
            ...(bidirectional === undefined ? {} : { bidirectional }),
            ...(display_name === undefined ? {} : { display_name }),
            ...(description === undefined ? {} : { description }),
            ...(tags === undefined ? {} : { tags }),
        });
        return summarizeFlow(flow);
    },
};
/** Sets the item of a flow; see `scflow/set_flow_item` in the topic `scflow/actions`. */
export const setFlowItemAction = {
    id: "scflow/set_flow_item",
    writes: ["flow", "item_at_actor"],
    title: "Set the item of a flow",
    description: "Sets the item carried by a flow that carries none, and returns the flow. The item of a flow never changes and is never removed: " +
        "the action fails when the flow carries another item, and changes nothing when it already carries this one. " +
        "The domain of the item must be among the domains of both the source and the destination, and the actors that do not hold " +
        "the item yet hold it afterwards.",
    parameters: {
        type: "object",
        properties: {
            id: refParam("flow", "Id of the flow."),
            item: refParam("item", "Id or name of the item."),
        },
        required: ["id", "item"],
        additionalProperties: false,
    },
    async run(params, context) {
        return summarizeFlow((await setFlowItem(context, context.locator, { flow: params.id, item: params.item })));
    },
};
/** Updates a flow; see `scflow/update_flow` in the topic `scflow/actions`. */
export const updateFlowAction = {
    id: "scflow/update_flow",
    writes: ["flow"],
    title: "Update a flow",
    description: "Changes the name, the bidirectional flag, the description or the tags of a flow and returns it. Only the given properties change; " +
        "null removes the name. " +
        "The source and the destination of a flow never change: delete the flow and create it again.",
    parameters: {
        type: "object",
        properties: {
            id: refParam("flow", "Id of the flow to update."),
            display_name: nullableLocalizedTextParam("New display name; each given language replaces the same language, the others are kept. null removes the name."),
            bidirectional: {
                type: "boolean",
                description: "Whether the flow carries items in both directions.",
            },
            description: localizedTextParam("New Markdown description; each given language replaces the same language, the others are kept."),
            tags: tagsParam("New tags; they replace the current ones."),
        },
        required: ["id"],
        minProperties: 2,
        additionalProperties: false,
    },
    async run(params, context) {
        const patch = {};
        if (params.display_name !== undefined) {
            patch.display_name = params.display_name === null ? null : { set: await localizedText(context, params.display_name) };
        }
        const bidirectional = params.bidirectional;
        if (bidirectional !== undefined) {
            patch.bidirectional = bidirectional;
        }
        if (params.description !== undefined) {
            patch.description = { set: await localizedText(context, params.description) };
        }
        const tags = unique(params.tags);
        if (tags !== undefined) {
            patch.tags = tags;
        }
        const { after } = await context.runCommand(context.locator, {
            kind: "update",
            schema: "scflow.flow",
            filters: { id: params.id },
            input: patch,
        });
        return summarizeFlow(after[0]);
    },
};
/** Deletes a flow; see `scflow/delete_flow` in the topic `scflow/actions`. */
export const deleteFlowAction = {
    id: "scflow/delete_flow",
    writes: ["flow"],
    destructive: true,
    title: "Delete a flow",
    description: "Deletes a flow and returns its id. The items held by its ends are kept. The cascade parameter is accepted for consistency with the other delete actions and changes nothing.",
    parameters: {
        type: "object",
        properties: {
            id: refParam("flow", "Id of the flow to delete."),
            cascade: cascadeParam("Has no effect: nothing depends on a flow but its notes, which are always deleted with it."),
        },
        required: ["id"],
        additionalProperties: false,
    },
    async run(params, context) {
        await context.runCommand(context.locator, { kind: "delete", schema: "scflow.flow", filters: { id: params.id } });
        return { id: params.id };
    },
};
/** The actions of the lot flows and connectivity, in catalog order. */
export const FLOW_ACTIONS = [createFlowAction, updateFlowAction, setFlowItemAction, deleteFlowAction];
function summarizeFlow(flow) {
    const summary = {
        id: flow.id,
        source: flow.source,
        destination: flow.destination,
        bidirectional: flow.bidirectional,
    };
    if (flow.item) {
        summary.item = flow.item;
    }
    const name = flow.display_name;
    if (name && Object.keys(name).length > 0) {
        summary.display_name = name;
    }
    return summary;
}
//# sourceMappingURL=flows.js.map