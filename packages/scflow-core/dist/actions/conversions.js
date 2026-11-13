import { localizedTextParam, nullableLocalizedTextParam, cascadeParam, refParam, tagsParam, unique } from "./params.js";
import { deleteById } from "./delete-impact.js";
import { localizedText } from "./text.js";
/** Creates a conversion; see `scflow/create_conversion` in the topic `scflow/actions`. */
export const createConversionAction = {
    id: "scflow/create_conversion",
    writes: ["conversion"],
    title: "Create a conversion",
    description: "Creates a conversion, which turns one item into another item at an actor, and returns it. The two items must be in the " +
        "same flow domain, and they cannot change afterwards. The name, the description and the tags are optional.",
    parameters: {
        type: "object",
        properties: {
            actor: refParam("actor", "Id or name of the actor where the conversion takes place."),
            from_item: refParam("item", "Id or name of the item that is converted."),
            to_item: refParam("item", "Id or name of the item that results; it has the domain of from_item."),
            display_name: localizedTextParam("Display name of the conversion, a string or a map of language to string."),
            description: localizedTextParam("Markdown description of the conversion."),
            tags: tagsParam("Tags of the conversion."),
        },
        required: ["actor", "from_item", "to_item"],
        additionalProperties: false,
    },
    async run(params, context) {
        const input = { actor: params.actor, from_item: params.from_item, to_item: params.to_item };
        if (params.display_name !== undefined) {
            input.display_name = await localizedText(context, params.display_name);
        }
        if (params.description !== undefined) {
            input.description = await localizedText(context, params.description);
        }
        const tags = unique(params.tags);
        if (tags !== undefined) {
            input.tags = tags;
        }
        const { after } = await context.runCommand(context.locator, { kind: "create", schema: "scflow.conversion", input });
        return summarizeConversion(after[0]);
    },
};
/** Updates the name, the description and the tags of a conversion; see `scflow/update_conversion` in the topic `scflow/actions`. */
export const updateConversionAction = {
    id: "scflow/update_conversion",
    writes: ["conversion"],
    title: "Update a conversion",
    description: "Changes the name, the description or the tags of a conversion and returns it. Only the given properties change; null clears " +
        "a name or a description, and tags replaces the whole list. " +
        "The actor and the two items of a conversion never change: to change them, delete the conversion and create another.",
    parameters: {
        type: "object",
        properties: {
            id: refParam("conversion", "Id or name of the conversion to update."),
            display_name: nullableLocalizedTextParam("New display name; each given language replaces the same language, the others are kept. null removes the name."),
            description: nullableLocalizedTextParam("New Markdown description; same language rule as name. null removes the description."),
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
        if (params.description !== undefined) {
            patch.description = params.description === null ? null : { set: await localizedText(context, params.description) };
        }
        const tags = unique(params.tags);
        if (tags !== undefined) {
            patch.tags = tags;
        }
        const { after } = await context.runCommand(context.locator, {
            kind: "update",
            schema: "scflow.conversion",
            filters: { id: params.id },
            input: patch,
        });
        return summarizeConversion(after[0]);
    },
};
/** Deletes a conversion; see `scflow/delete_conversion` in the topic `scflow/actions`. */
export const deleteConversionAction = {
    id: "scflow/delete_conversion",
    writes: ["conversion"],
    destructive: true,
    title: "Delete a conversion",
    description: "Deletes a conversion with its notes, and returns its id. The actor and the items are kept. " +
        "The cascade parameter is accepted for consistency with the other delete actions and changes nothing.",
    parameters: {
        type: "object",
        properties: {
            id: refParam("conversion", "Id or name of the conversion to delete."),
            cascade: cascadeParam("Has no effect: the notes of a conversion are always deleted with it."),
        },
        required: ["id"],
        additionalProperties: false,
    },
    async run(params, context) {
        await deleteById(context, "scflow.conversion", params.id);
        return { id: params.id };
    },
};
/** The actions of the lot conversions, in catalog order. */
export const CONVERSION_ACTIONS = [createConversionAction, updateConversionAction, deleteConversionAction];
function summarizeConversion(conversion) {
    const summary = {
        id: conversion.id,
        actor: conversion.actor,
        from_item: conversion.from_item,
        to_item: conversion.to_item,
    };
    const name = conversion.display_name;
    if (name && Object.keys(name).length > 0) {
        summary.display_name = name;
    }
    return summary;
}
//# sourceMappingURL=conversions.js.map