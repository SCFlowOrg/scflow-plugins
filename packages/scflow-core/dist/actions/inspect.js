import { addActorTrees, allIds, closeDeletionSet, loadSnapshot, newDeletionSet, notesOn, } from "./delete-impact.js";
import { labelOf, namesOf, resolveRef } from "./refs.js";
/** The kinds of entity that `scflow/inspect_delete_impact` accepts as a target. */
export const DELETE_TARGET_SCHEMAS = [
    "actor",
    "actor_type",
    "scope",
    "item",
    "item_type",
    "flow",
    "transformation",
    "transformation_type",
    "conversion",
    "item_at_actor",
];
/** Reports what a cascading delete would remove; see `scflow/inspect_delete_impact` in `docs/actions.md`. */
export const inspectDeleteImpactAction = {
    id: "scflow/inspect_delete_impact",
    title: "Inspect the impact of a delete",
    description: "Lists what deleting the given entities with cascade true would remove besides the entities themselves: actors, flows, items, " +
        "held and carried items, transformations, transformation lines, conversions and notes, with counts. An entity reached from several targets " +
        "is counted once. It changes nothing.",
    kind: "read",
    parameters: {
        type: "object",
        properties: {
            targets: {
                type: "array",
                minItems: 1,
                description: "The entities to delete.",
                items: {
                    type: "object",
                    properties: {
                        schema: { type: "string", enum: [...DELETE_TARGET_SCHEMAS], description: "The kind of the entity." },
                        ref: { type: "string", description: "Id or name of the entity; the id only for a flow and an item_at_actor." },
                    },
                    required: ["schema", "ref"],
                    additionalProperties: false,
                },
            },
        },
        required: ["targets"],
        additionalProperties: false,
    },
    async execute(access, locator, params) {
        const requested = readTargets(params.targets);
        const snapshot = await loadSnapshot(access, locator);
        const set = newDeletionSet();
        const direct = newDeletionSet();
        const targets = [];
        const targetIds = new Set();
        for (const [index, target] of requested.entries()) {
            const instance = await resolveRef(access, locator, target.schema, target.ref, `targets[${index}].ref`);
            if (targetIds.has(instance.id)) {
                continue;
            }
            targetIds.add(instance.id);
            targets.push({ schema: target.schema, id: instance.id, label: labelTarget(snapshot, target.schema, instance) });
            addTarget(snapshot, set, direct, target.schema, instance);
        }
        closeDeletionSet(snapshot, set);
        const noteCount = notesOn(snapshot, new Set([...allIds(set), ...targetIds])).length;
        return describe(snapshot, set, direct, targets, noteCount);
    },
};
/** The actions of the lot inspection, in catalog order. */
export const INSPECT_ACTIONS = [inspectDeleteImpactAction];
/** Validates the `targets` parameter. */
function readTargets(value) {
    if (!Array.isArray(value) || value.length === 0) {
        throw new Error('parameter "targets": expected a non-empty list of { schema, ref }');
    }
    return value.map((entry, index) => {
        const target = entry;
        if (typeof target?.schema !== "string" || !DELETE_TARGET_SCHEMAS.includes(target.schema)) {
            throw new Error(`parameter "targets[${index}].schema": expected one of ${DELETE_TARGET_SCHEMAS.join(", ")}`);
        }
        if (typeof target.ref !== "string" || target.ref === "") {
            throw new Error(`parameter "targets[${index}].ref": expected the id or the name of a ${target.schema}`);
        }
        return { schema: target.schema, ref: target.ref };
    });
}
/**
 * Adds a target to the deletion set. `direct` records the entities named as targets, which the
 * result does not list as cascaded.
 */
function addTarget(snapshot, set, direct, schema, instance) {
    switch (schema) {
        case "actor":
            direct.actors.add(instance.id);
            addActorTrees(snapshot, set, [instance.id]);
            break;
        case "actor_type":
            addActorTrees(snapshot, set, idsWhere(snapshot.actors, "type", instance.id));
            break;
        case "scope":
            addActorTrees(snapshot, set, idsWhere(snapshot.actors, "scope", instance.id));
            break;
        case "item":
            direct.items.add(instance.id);
            set.items.add(instance.id);
            break;
        case "item_type":
            idsWhere(snapshot.items, "type", instance.id).forEach((id) => set.items.add(id));
            break;
        case "flow":
            direct.flows.add(instance.id);
            set.flows.add(instance.id);
            break;
        case "transformation":
            direct.transformations.add(instance.id);
            set.transformations.add(instance.id);
            break;
        case "transformation_type":
            idsWhere(snapshot.transformations, "type", instance.id).forEach((id) => set.transformations.add(id));
            break;
        case "conversion":
            direct.conversions.add(instance.id);
            set.conversions.add(instance.id);
            break;
        case "item_at_actor":
            direct.held.add(instance.id);
            set.held.add(instance.id);
            break;
    }
}
function idsWhere(instances, property, value) {
    return instances.filter((instance) => instance[property] === value).map((instance) => instance.id);
}
/** The label of a target; a flow has no name, so it is described by its ends. */
function labelTarget(snapshot, schema, instance) {
    switch (schema) {
        case "flow":
            return labelFlow(snapshot, instance);
        case "conversion":
            return labelConversion(snapshot, instance);
        case "item_at_actor":
            return `${labelIn(snapshot.items, instance.item)} at ${labelIn(snapshot.actors, instance.actor)}`;
        default:
            return labelOf(instance);
    }
}
function labelFlow(snapshot, flow) {
    return `${labelIn(snapshot.actors, flow.source)} → ${labelIn(snapshot.actors, flow.destination)} (${flow.domain})`;
}
/** The label of a conversion: its name, or its two items when it has none. */
function labelConversion(snapshot, conversion) {
    return namesOf(conversion)[0] ?? `${labelIn(snapshot.items, conversion.from_item)} → ${labelIn(snapshot.items, conversion.to_item)}`;
}
/** The label of the instance with the given id, or the id itself when it is not in the list. */
function labelIn(instances, id) {
    const found = instances.find((instance) => instance.id === id);
    return found ? labelOf(found) : String(id);
}
/** Builds the result from the deletion set, leaving out the entities named as targets. */
function describe(snapshot, set, direct, targets, notes) {
    const cascadedIds = (all, named) => [...all].filter((id) => !named.has(id));
    const find = (instances, id) => instances.find((instance) => instance.id === id);
    const actors = cascadedIds(set.actors, direct.actors).map((id) => {
        const actor = find(snapshot.actors, id);
        const parent = actor.parent_actor;
        return { id, label: labelOf(actor), ...(parent && set.actors.has(parent) ? { isChild: true } : {}) };
    });
    const flows = cascadedIds(set.flows, direct.flows).map((id) => ({ id, label: labelFlow(snapshot, find(snapshot.flows, id)) }));
    const items = cascadedIds(set.items, direct.items).map((id) => ({ id, label: labelOf(find(snapshot.items, id)) }));
    const heldItems = cascadedIds(set.held, direct.held).map((id) => {
        const record = find(snapshot.held, id);
        return { id, actorName: labelIn(snapshot.actors, record.actor), itemName: labelIn(snapshot.items, record.item) };
    });
    const carriedItems = cascadedIds(set.carried, direct.carried).map((id) => {
        const record = find(snapshot.carried, id);
        return { id, flowId: record.flow, itemName: labelIn(snapshot.items, record.item) };
    });
    const transformations = cascadedIds(set.transformations, direct.transformations).map((id) => ({
        id,
        label: labelOf(find(snapshot.transformations, id)),
    }));
    const transformationLines = set.lines.size;
    const conversions = cascadedIds(set.conversions, direct.conversions).map((id) => ({
        id,
        label: labelConversion(snapshot, find(snapshot.conversions, id)),
    }));
    const counts = {
        actors: actors.length,
        flows: flows.length,
        items: items.length,
        heldItems: heldItems.length,
        carriedItems: carriedItems.length,
        transformations: transformations.length,
        transformationLines,
        conversions: conversions.length,
        notes,
        total: 0,
    };
    counts.total =
        counts.actors +
            counts.flows +
            counts.items +
            counts.heldItems +
            counts.carriedItems +
            counts.transformations +
            counts.transformationLines +
            counts.conversions +
            counts.notes;
    return {
        targets,
        cascaded: { actors, flows, items, heldItems, carriedItems, transformations, transformationLines, conversions, notes },
        counts,
        hasSideEffects: counts.total > 0,
    };
}
//# sourceMappingURL=inspect.js.map