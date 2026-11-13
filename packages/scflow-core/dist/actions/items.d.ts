import { type Instance } from "./refs.js";
import { type ActionAccess, type ScflowActionDefinition } from "./params.js";
/** A text parameter: a string, or a map of language to string. */
type Text = string | Record<string, string>;
/** Parameters of `scflow/create_item_type`. */
export interface CreateItemTypeParams {
    display_name: Text;
    domain: string;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/create_item`. */
export interface CreateItemParams {
    display_name: Text;
    type: string;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/update_item`. */
export interface UpdateItemParams {
    id: string;
    display_name?: Text;
    description?: Text;
    type?: string;
    tags?: string[];
}
/** Parameters of `scflow/hold_item`. */
export interface HoldItemParams {
    actor: string;
    item: string;
    tags?: string[];
}
/** Parameters of `scflow/release_held_item`. */
export interface ReleaseHeldItemParams {
    id: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_item`. */
export interface DeleteItemParams {
    id: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_item_type`. */
export interface DeleteItemTypeParams {
    id: string;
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
/** Creates an item type; see `scflow/create_item_type` in the topic `scflow/actions`. */
export declare const createItemTypeAction: ScflowActionDefinition<CreateItemTypeParams, ItemTypeSummary>;
/** Creates an item; see `scflow/create_item` in the topic `scflow/actions`. */
export declare const createItemAction: ScflowActionDefinition<CreateItemParams, ItemSummary>;
/** Updates an item; see `scflow/update_item` in the topic `scflow/actions`. */
export declare const updateItemAction: ScflowActionDefinition<UpdateItemParams, ItemSummary>;
/** Makes an actor hold an item; see `scflow/hold_item` in the topic `scflow/actions`. */
export declare const holdItemAction: ScflowActionDefinition<HoldItemParams, HeldItemSummary>;
/** Removes an item from an actor; see `scflow/release_held_item` in the topic `scflow/actions`. */
export declare const releaseHeldItemAction: ScflowActionDefinition<ReleaseHeldItemParams, {
    id: string;
}>;
/** Deletes an item; see `scflow/delete_item` in the topic `scflow/actions`. */
export declare const deleteItemAction: ScflowActionDefinition<DeleteItemParams, {
    id: string;
}>;
/** Deletes an item type; see `scflow/delete_item_type` in the topic `scflow/actions`. */
export declare const deleteItemTypeAction: ScflowActionDefinition<DeleteItemTypeParams, {
    id: string;
}>;
/** The actions of the lot items and inventory, in catalog order. */
export declare const ITEM_ACTIONS: readonly [ScflowActionDefinition<CreateItemTypeParams, ItemTypeSummary>, ScflowActionDefinition<CreateItemParams, ItemSummary>, ScflowActionDefinition<UpdateItemParams, ItemSummary>, ScflowActionDefinition<HoldItemParams, HeldItemSummary>, ScflowActionDefinition<ReleaseHeldItemParams, {
    id: string;
}>, ScflowActionDefinition<DeleteItemParams, {
    id: string;
}>, ScflowActionDefinition<DeleteItemTypeParams, {
    id: string;
}>];
/**
 * Returns the `item_at_actor` record of an actor and an item, and creates it when the
 * actor does not hold the item yet. The engine refuses a breach of the rules of the record.
 */
export declare function holdItem(context: ActionAccess, actor: string, item: string, tags?: string[]): Promise<Instance>;
export {};
//# sourceMappingURL=items.d.ts.map