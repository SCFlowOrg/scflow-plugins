import type { MclAccess } from "@scfloworg/core";
import type { Instance } from "./refs.js";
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
    /** The `item_on_flow` records. */
    carried: Instance[];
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
    carried: Set<string>;
    transformations: Set<string>;
    lines: Set<string>;
    conversions: Set<string>;
}
/** Reads the instances that a deletion can reach. */
export declare function loadSnapshot(access: MclAccess, locator: string): Promise<Snapshot>;
/** An empty deletion set. */
export declare function newDeletionSet(): DeletionSet;
/** Adds actors to the set, each with all its descendants through `parent_actor`. */
export declare function addActorTrees(snapshot: Snapshot, set: DeletionSet, actorIds: Iterable<string>): void;
/**
 * Adds to the set everything that depends on what it already holds: the flows of its actors, what
 * its flows carry, what its actors and items are held as, the transformations of its actors, the
 * lines of its transformations and held items, and the conversions of its actors and items.
 *
 * One pass is enough: each kind depends only on the kinds computed before it.
 */
export declare function closeDeletionSet(snapshot: Snapshot, set: DeletionSet): void;
/** Deletes items with the held and carried records that reference them and the lines of those records. */
export declare function deleteItems(access: MclAccess, locator: string, snapshot: Snapshot, itemIds: readonly string[]): Promise<void>;
/** Deletes transformations with their lines. */
export declare function deleteTransformations(access: MclAccess, locator: string, snapshot: Snapshot, transformationIds: readonly string[]): Promise<void>;
/** Deletes conversions. */
export declare function deleteConversions(access: MclAccess, locator: string, snapshot: Snapshot, conversionIds: readonly string[]): Promise<void>;
/** The ids of every instance of the set, whatever its kind. */
export declare function allIds(set: DeletionSet): Set<string>;
/** The notes that annotate one of the given entities. */
export declare function notesOn(snapshot: Snapshot, ids: ReadonlySet<string>): Instance[];
/**
 * Deletes the instances of the set in dependency order: lines, conversions, carried items, held items,
 * transformations, flows, actors from the deepest to the root, then items. The notes of a deleted
 * instance go with it.
 */
export declare function executeDeletion(access: MclAccess, locator: string, snapshot: Snapshot, set: DeletionSet): Promise<void>;
