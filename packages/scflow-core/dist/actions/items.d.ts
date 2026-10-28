import type { MclAccess, ModelActionDefinition } from "@scfloworg/core";
import { type Instance } from "./refs.js";
/** A text parameter: a string, or a map of language to string. */
type Text = string | Record<string, string>;
/** Parameters of `scflow/create_item_type`. */
export interface CreateItemTypeParams {
    name: Text;
    domain: string;
    description?: Text;
}
/** Parameters of `scflow/create_item`. */
export interface CreateItemParams {
    name: Text;
    type: string;
    tags?: string[];
}
/** Parameters of `scflow/update_item`. */
export interface UpdateItemParams {
    item: string;
    name?: Text;
    description?: Text;
    type?: string;
}
/** Parameters of `scflow/hold_item`. */
export interface HoldItemParams {
    actor: string;
    item: string;
}
/** Parameters of `scflow/release_held_item`. */
export interface ReleaseHeldItemParams {
    item_at_actor: string;
}
/** Parameters of `scflow/delete_item`. */
export interface DeleteItemParams {
    item: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_item_type`. */
export interface DeleteItemTypeParams {
    type: string;
    cascade?: boolean;
}
/** The result of `scflow/create_item_type`. */
export interface ItemTypeSummary {
    id: string;
    display_name: Record<string, string>;
    domain: string;
}
/** The result of `scflow/create_item`. */
export interface ItemSummary {
    id: string;
    display_name: Record<string, string>;
    type: string;
}
/** The result of `scflow/hold_item`: an item held by an actor. */
export interface HeldItemSummary {
    id: string;
    actor: string;
    item: string;
}
/** Creates an item type; see `scflow/create_item_type` in `docs/actions.md`. */
export declare const createItemTypeAction: ModelActionDefinition<CreateItemTypeParams, ItemTypeSummary>;
/** Creates an item; see `scflow/create_item` in `docs/actions.md`. */
export declare const createItemAction: ModelActionDefinition<CreateItemParams, ItemSummary>;
/** Updates an item; see `scflow/update_item` in `docs/actions.md`. */
export declare const updateItemAction: ModelActionDefinition<UpdateItemParams, ItemSummary>;
/** Makes an actor hold an item; see `scflow/hold_item` in `docs/actions.md`. */
export declare const holdItemAction: ModelActionDefinition<HoldItemParams, HeldItemSummary>;
/** Removes an item from an actor; see `scflow/release_held_item` in `docs/actions.md`. */
export declare const releaseHeldItemAction: ModelActionDefinition<ReleaseHeldItemParams, {
    id: string;
}>;
/** Deletes an item; see `scflow/delete_item` in `docs/actions.md`. */
export declare const deleteItemAction: ModelActionDefinition<DeleteItemParams, {
    id: string;
}>;
/** Deletes an item type; see `scflow/delete_item_type` in `docs/actions.md`. */
export declare const deleteItemTypeAction: ModelActionDefinition<DeleteItemTypeParams, {
    id: string;
}>;
/** The actions of the lot items and inventory, in catalog order. */
export declare const ITEM_ACTIONS: readonly [ModelActionDefinition<CreateItemTypeParams, ItemTypeSummary>, ModelActionDefinition<CreateItemParams, ItemSummary>, ModelActionDefinition<UpdateItemParams, ItemSummary>, ModelActionDefinition<HoldItemParams, HeldItemSummary>, ModelActionDefinition<ReleaseHeldItemParams, {
    id: string;
}>, ModelActionDefinition<DeleteItemParams, {
    id: string;
}>, ModelActionDefinition<DeleteItemTypeParams, {
    id: string;
}>];
/**
 * Checks that an actor can hold an item: the domain of the item, which is the
 * domain of its type, is among the domains of the type of the actor.
 *
 * @param param The name of the parameter that gave the item, quoted in the error message.
 * @throws When the domain of the item is not among the domains of the actor.
 */
export declare function assertHoldable(access: MclAccess, locator: string, actor: Instance, item: Instance, param: string): Promise<void>;
/**
 * Checks that a flow can carry an item: the domain of the item, which is the
 * domain of its type, is among the domains of the type of the source actor and
 * among the domains of the type of the destination actor of the flow.
 *
 * @param source The source actor of the flow.
 * @param destination The destination actor of the flow.
 * @throws When the domain of the item is not among the domains of an end of the flow.
 */
export declare function assertCarryable(access: MclAccess, locator: string, source: Instance, destination: Instance, item: Instance): Promise<void>;
/**
 * Returns the `item_at_actor` record of an actor and an item, and creates it when the
 * actor does not hold the item yet. It checks nothing: call {@link assertHoldable} first.
 */
export declare function holdItem(access: MclAccess, locator: string, actor: Instance, item: Instance): Promise<Instance>;
/** The flow domain of an item, which is the domain of its type. */
export declare function domainOfItem(access: MclAccess, locator: string, item: Instance): Promise<string>;
export {};
