import { createFlow } from "../flows.js";
import { localizedTextParam, nullableLocalizedTextParam, optionalBoolean, optionalStringList, refParam, tagsParam, } from "./params.js";
import { resolveRef } from "./refs.js";
import { toLocalized } from "./text.js";
/** Creates a flow between two actors; see `scflow/create_flow` in `docs/actions.md`. */
export const createFlowAction = {
    id: "scflow/create_flow",
    title: "Create a flow",
    description: "Creates a flow from a source actor to a destination actor and returns it. " +
        "Set bidirectional to true so that the flow carries items in both directions; it is one-way otherwise. " +
        "Give name to name the flow; it has no name otherwise. " +
        "The flow carries no item until items are assigned to it.",
    parameters: {
        type: "object",
        properties: {
            source: refParam("Id or name of the actor the flow starts from."),
            destination: refParam("Id or name of the actor the flow arrives at."),
            bidirectional: {
                type: "boolean",
                description: "Whether the flow carries items in both directions; false when omitted.",
            },
            name: localizedTextParam("Display name of the flow, a string or a map of language to string; the flow has no name when omitted."),
            description: localizedTextParam("Markdown description of the flow."),
            tags: tagsParam("Tags of the flow."),
        },
        required: ["source", "destination"],
        additionalProperties: false,
    },
    async execute(access, locator, params) {
        const source = await resolveRef(access, locator, "actor", params.source, "source");
        const destination = await resolveRef(access, locator, "actor", params.destination, "destination");
        const bidirectional = optionalBoolean(params.bidirectional, "bidirectional");
        const display_name = params.name === undefined ? undefined : toLocalized(params.name, "name");
        const description = params.description === undefined ? undefined : toLocalized(params.description, "description");
        const tags = optionalStringList(params.tags, "tags");
        const flow = await createFlow(access, locator, {
            source: source.id,
            destination: destination.id,
            ...(bidirectional === undefined ? {} : { bidirectional }),
            ...(display_name === undefined ? {} : { display_name }),
            ...(description === undefined ? {} : { description }),
            ...(tags === undefined ? {} : { tags }),
        });
        return summarizeFlow(flow);
    },
};
/** Updates a flow; see `scflow/update_flow` in `docs/actions.md`. */
export const updateFlowAction = {
    id: "scflow/update_flow",
    title: "Update a flow",
    description: "Changes the name, the bidirectional flag, the description or the tags of a flow and returns it. Only the given properties change; " +
        "null removes the name. " +
        "The source and the destination of a flow never change: delete the flow and create it again.",
    parameters: {
        type: "object",
        properties: {
            flow: refParam("Id of the flow to update."),
            name: nullableLocalizedTextParam("New display name; each given language replaces the same language, the others are kept. null removes the name."),
            bidirectional: {
                type: "boolean",
                description: "Whether the flow carries items in both directions.",
            },
            description: localizedTextParam("New Markdown description; each given language replaces the same language, the others are kept."),
            tags: tagsParam("New tags; they replace the current ones."),
        },
        required: ["flow"],
        additionalProperties: false,
    },
    async execute(access, locator, params) {
        const flow = await resolveRef(access, locator, "flow", params.flow, "flow");
        const patch = {};
        if (params.name !== undefined) {
            patch.display_name = params.name === null ? null : { set: toLocalized(params.name, "name") };
        }
        const bidirectional = optionalBoolean(params.bidirectional, "bidirectional");
        if (bidirectional !== undefined) {
            patch.bidirectional = bidirectional;
        }
        if (params.description !== undefined) {
            patch.description = { set: toLocalized(params.description, "description") };
        }
        const tags = optionalStringList(params.tags, "tags");
        if (tags !== undefined) {
            patch.tags = tags;
        }
        if (Object.keys(patch).length === 0) {
            throw new Error('scflow/update_flow: give at least one property to change besides "flow" (name, bidirectional, description, tags)');
        }
        const { after } = await access.runCommand(locator, {
            kind: "update",
            schema: "flow",
            filters: { id: flow.id },
            input: patch,
        });
        return summarizeFlow(after[0]);
    },
};
/** Deletes a flow; see `scflow/delete_flow` in `docs/actions.md`. */
export const deleteFlowAction = {
    id: "scflow/delete_flow",
    title: "Delete a flow",
    description: "Deletes a flow and the items carried on it, and returns its id. A flow has no name: give its id.",
    parameters: {
        type: "object",
        properties: {
            flow: refParam("Id of the flow to delete."),
        },
        required: ["flow"],
        additionalProperties: false,
    },
    async execute(access, locator, params) {
        const flow = await resolveRef(access, locator, "flow", params.flow, "flow");
        await access.runCommand(locator, { kind: "delete", schema: "flow", filters: { id: flow.id } });
        return { id: flow.id };
    },
};
/** The actions of the lot flows and connectivity, in catalog order. */
export const FLOW_ACTIONS = [createFlowAction, updateFlowAction, deleteFlowAction];
function summarizeFlow(flow) {
    const summary = {
        id: flow.id,
        source: flow.source,
        destination: flow.destination,
        bidirectional: flow.bidirectional,
    };
    const name = flow.display_name;
    if (name && Object.keys(name).length > 0) {
        summary.display_name = name;
    }
    return summary;
}
//# sourceMappingURL=flows.js.map