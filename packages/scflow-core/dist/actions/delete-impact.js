/** Reads the instances that a deletion can reach. */
export async function loadSnapshot(access, locator) {
    const all = async (schema) => {
        const { after } = await access.runCommand(locator, { kind: "query", schema });
        return after;
    };
    return {
        actors: await all("actor"),
        flows: await all("flow"),
        items: await all("item"),
        held: await all("item_at_actor"),
        carried: await all("item_on_flow"),
        transformations: await all("transformation"),
        lines: await all("transformation_line"),
        conversions: await all("conversion"),
        notes: await all("note"),
    };
}
/** An empty deletion set. */
export function newDeletionSet() {
    return {
        actors: new Set(),
        flows: new Set(),
        items: new Set(),
        held: new Set(),
        carried: new Set(),
        transformations: new Set(),
        lines: new Set(),
        conversions: new Set(),
    };
}
/** Adds actors to the set, each with all its descendants through `parent_actor`. */
export function addActorTrees(snapshot, set, actorIds) {
    const childrenOf = new Map();
    for (const actor of snapshot.actors) {
        const parent = actor.parent_actor;
        if (parent) {
            childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), actor.id]);
        }
    }
    const pending = [...actorIds];
    while (pending.length > 0) {
        const id = pending.pop();
        if (set.actors.has(id)) {
            continue;
        }
        set.actors.add(id);
        pending.push(...(childrenOf.get(id) ?? []));
    }
}
/**
 * Adds to the set everything that depends on what it already holds: the flows of its actors, what
 * its flows carry, what its actors and items are held as, the transformations of its actors, the
 * lines of its transformations and held items, and the conversions of its actors and items.
 *
 * One pass is enough: each kind depends only on the kinds computed before it.
 */
export function closeDeletionSet(snapshot, set) {
    for (const flow of snapshot.flows) {
        if (set.actors.has(flow.source) || set.actors.has(flow.destination)) {
            set.flows.add(flow.id);
        }
    }
    for (const record of snapshot.carried) {
        if (set.flows.has(record.flow) || set.items.has(record.item)) {
            set.carried.add(record.id);
        }
    }
    for (const record of snapshot.held) {
        if (set.actors.has(record.actor) || set.items.has(record.item)) {
            set.held.add(record.id);
        }
    }
    for (const transformation of snapshot.transformations) {
        if (set.actors.has(transformation.actor)) {
            set.transformations.add(transformation.id);
        }
    }
    for (const line of snapshot.lines) {
        if (set.transformations.has(line.transformation) || set.held.has(line.held_item)) {
            set.lines.add(line.id);
        }
    }
    for (const conversion of snapshot.conversions) {
        if (set.actors.has(conversion.actor) ||
            set.items.has(conversion.from_item) ||
            set.items.has(conversion.to_item)) {
            set.conversions.add(conversion.id);
        }
    }
}
/** Deletes items with the held and carried records that reference them and the lines of those records. */
export async function deleteItems(access, locator, snapshot, itemIds) {
    const set = newDeletionSet();
    for (const id of itemIds) {
        set.items.add(id);
    }
    closeDeletionSet(snapshot, set);
    await executeDeletion(access, locator, snapshot, set);
}
/** Deletes transformations with their lines. */
export async function deleteTransformations(access, locator, snapshot, transformationIds) {
    const set = newDeletionSet();
    for (const id of transformationIds) {
        set.transformations.add(id);
    }
    closeDeletionSet(snapshot, set);
    await executeDeletion(access, locator, snapshot, set);
}
/** Deletes conversions. */
export async function deleteConversions(access, locator, snapshot, conversionIds) {
    const set = newDeletionSet();
    for (const id of conversionIds) {
        set.conversions.add(id);
    }
    await executeDeletion(access, locator, snapshot, set);
}
/** The ids of every instance of the set, whatever its kind. */
export function allIds(set) {
    return new Set([
        ...set.actors,
        ...set.flows,
        ...set.items,
        ...set.held,
        ...set.carried,
        ...set.transformations,
        ...set.lines,
        ...set.conversions,
    ]);
}
/** The notes that annotate one of the given entities. */
export function notesOn(snapshot, ids) {
    return snapshot.notes.filter((note) => ids.has(note.annotated));
}
/**
 * Deletes the instances of the set in dependency order: lines, conversions, carried items, held items,
 * transformations, flows, actors from the deepest to the root, then items. The notes of a deleted
 * instance go with it.
 */
export async function executeDeletion(access, locator, snapshot, set) {
    const remove = async (schema, ids) => {
        if (ids.length > 0) {
            await access.runCommand(locator, { kind: "delete", schema, filters: { id: { in: ids } } });
        }
    };
    await remove("transformation_line", [...set.lines]);
    await remove("conversion", [...set.conversions]);
    await remove("item_on_flow", [...set.carried]);
    await remove("item_at_actor", [...set.held]);
    await remove("transformation", [...set.transformations]);
    await remove("flow", [...set.flows]);
    for (const level of actorsByDepth(snapshot, set.actors)) {
        await remove("actor", level);
    }
    await remove("item", [...set.items]);
}
/** The actors of the set grouped by depth in the `parent_actor` tree, the deepest group first. */
function actorsByDepth(snapshot, ids) {
    const parentOf = new Map(snapshot.actors.map((actor) => [actor.id, actor.parent_actor]));
    const depthOf = (id) => {
        let depth = 0;
        const seen = new Set();
        for (let current = parentOf.get(id); current && !seen.has(current); current = parentOf.get(current)) {
            seen.add(current);
            depth += 1;
        }
        return depth;
    };
    const levels = new Map();
    for (const id of ids) {
        const depth = depthOf(id);
        levels.set(depth, [...(levels.get(depth) ?? []), id]);
    }
    return [...levels.entries()].sort(([a], [b]) => b - a).map(([, level]) => level);
}
//# sourceMappingURL=delete-impact.js.map