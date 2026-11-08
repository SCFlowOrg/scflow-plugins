import { type Instance } from "./refs.js";
import { type ActionAccess } from "./params.js";
/**
 * Every instance that a deletion can reach, read once so that the dependency
 * closure is computed in memory.
 */
export interface Snapshot {
    actors: Instance[];
    flows: Instance[];
    items: Instance[];
    /** The `item_at_actor` records. */
    held: Instance[];
    transformations: Instance[];
    /** The `transformation_line` instances. */
    lines: Instance[];
    conversions: Instance[];
    notes: Instance[];
}
/** The ids of the instances that a deletion removes, by kind. */
export interface DeletionSet {
    actors: Set<string>;
    flows: Set<string>;
    items: Set<string>;
    held: Set<string>;
    transformations: Set<string>;
    lines: Set<string>;
    conversions: Set<string>;
}
/** Reads the instances that a deletion can reach. */
export declare function loadSnapshot(context: ActionAccess): Promise<Snapshot>;
/** An empty deletion set. */
export declare function newDeletionSet(): DeletionSet;
/** Adds actors to the set, each with all its descendants through `parent_actor`. */
export declare function addActorTrees(snapshot: Snapshot, set: DeletionSet, actorIds: Iterable<string>): void;
/**
 * Adds to the set everything that depends on what it already holds: the flows of its actors and
 * the flows that carry its items, what its actors and items are held as, the transformations of its
 * actors, the lines of its transformations and held items, and the conversions of its actors and items.
 *
 * One pass is enough: each kind depends only on the kinds computed before it.
 */
export declare function closeDeletionSet(snapshot: Snapshot, set: DeletionSet): void;
/** The ids of every instance of the set, whatever its kind. */
export declare function allIds(set: DeletionSet): Set<string>;
/** The notes that annotate one of the given entities. */
export declare function notesOn(snapshot: Snapshot, ids: ReadonlySet<string>): Instance[];
/**
 * Deletes one instance. The relations of the schemas say what happens to what
 * references it: with `on_delete: confirm`, a plain delete is refused and
 * `cascade` removes the referencing instances too.
 */
export declare function deleteById(context: ActionAccess, schema: string, id: string, cascade?: boolean): Promise<void>;
//# sourceMappingURL=delete-impact.d.ts.map