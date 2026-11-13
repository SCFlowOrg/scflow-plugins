import { type ScflowActionDefinition } from "./params.js";
/** Parameters of `scflow/add_tags`. */
export interface AddTagsParams {
    entity: string;
    tags: string[];
}
/** Parameters of `scflow/remove_tags`. */
export interface RemoveTagsParams {
    entity: string;
    tags: string[];
}
/** An entity and its tags, as the tag actions return it. */
export interface TaggedSummary {
    id: string;
    tags: string[];
}
/** Appends tags to an entity; see `scflow/add_tags` in the topic `scflow/actions`. */
export declare const addTagsAction: ScflowActionDefinition<AddTagsParams, TaggedSummary>;
/** Removes tags from an entity; see `scflow/remove_tags` in the topic `scflow/actions`. */
export declare const removeTagsAction: ScflowActionDefinition<RemoveTagsParams, TaggedSummary>;
/** The actions of the lot tags, in catalog order. */
export declare const TAG_ACTIONS: readonly [ScflowActionDefinition<AddTagsParams, TaggedSummary>, ScflowActionDefinition<RemoveTagsParams, TaggedSummary>];
//# sourceMappingURL=tags.d.ts.map