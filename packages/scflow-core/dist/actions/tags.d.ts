import type { ModelActionDefinition } from "@scfloworg/core";
/** The schemas whose instances carry tags. */
export declare const TAGGABLE_SCHEMAS: readonly ["actor", "flow", "item", "conversion"];
/** A schema whose instances carry tags. */
export type TaggableSchema = (typeof TAGGABLE_SCHEMAS)[number];
/** Parameters of `scflow/add_tags`. */
export interface AddTagsParams {
    target: string;
    tags: string[];
    schema?: TaggableSchema;
}
/** Parameters of `scflow/remove_tags`. */
export interface RemoveTagsParams {
    target: string;
    tags: string[];
    schema?: TaggableSchema;
}
/** An entity and its tags, as the tag actions return it. */
export interface TaggedSummary {
    id: string;
    schema: TaggableSchema;
    tags: string[];
}
/** Appends tags to an entity; see `scflow/add_tags` in `docs/actions.md`. */
export declare const addTagsAction: ModelActionDefinition<AddTagsParams, TaggedSummary>;
/** Removes tags from an entity; see `scflow/remove_tags` in `docs/actions.md`. */
export declare const removeTagsAction: ModelActionDefinition<RemoveTagsParams, TaggedSummary>;
/** The actions of the lot tags, in catalog order. */
export declare const TAG_ACTIONS: readonly [ModelActionDefinition<AddTagsParams, TaggedSummary>, ModelActionDefinition<RemoveTagsParams, TaggedSummary>];
