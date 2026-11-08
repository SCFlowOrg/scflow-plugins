/** Reads the instances that a deletion can reach. */
export async function loadSnapshot(context) {
    const all = async (schema) => {
        const { after } = await context.runCommand(context.locator, { kind: "query", schema });
        return after;
    };
    return {
        actors: await all("scflow.actor"),
        flows: await all("scflow.flow"),
        items: await all("scflow.item"),
        held: await all("scflow.item_at_actor"),
        transformations: await all("scflow.transformation"),
        lines: await all("scflow.transformation_line"),
        conversions: await all("scflow.conversion"),
        notes: await all("scflow.note"),
    };
}
/** An empty deletion set. */
export function newDeletionSet() {
    return {
        actors: new Set(),
        flows: new Set(),
        items: new Set(),
        held: new Set(),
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
 * Adds to the set everything that depends on what it already holds: the flows of its actors and
 * the flows that carry its items, what its actors and items are held as, the transformations of its
 * actors, the lines of its transformations and held items, and the conversions of its actors and items.
 *
 * One pass is enough: each kind depends only on the kinds computed before it.
 */
export function closeDeletionSet(snapshot, set) {
    for (const flow of snapshot.flows) {
        if (set.actors.has(flow.source) ||
            set.actors.has(flow.destination) ||
            set.items.has(flow.item)) {
            set.flows.add(flow.id);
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
/** The ids of every instance of the set, whatever its kind. */
export function allIds(set) {
    return new Set([
        ...set.actors,
        ...set.flows,
        ...set.items,
        ...set.held,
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
 * Deletes one instance. The relations of the schemas say what happens to what
 * references it: with `on_delete: confirm`, a plain delete is refused and
 * `cascade` removes the referencing instances too.
 */
export async function deleteById(context, schema, id, cascade) {
    await context.runCommand(context.locator, { kind: "delete", schema, filters: { id }, cascade: cascade === true });
}
//# sourceMappingURL=delete-impact.js.map