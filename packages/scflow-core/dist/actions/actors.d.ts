import { type ScflowActionDefinition } from "./params.js";
/** A text parameter: a string, or a map of language to string. */
type Text = string | Record<string, string>;
/** Parameters of `scflow/create_scope`. */
export interface CreateScopeParams {
    display_name: Text;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/create_actor_type`. */
export interface CreateActorTypeParams {
    display_name: Text;
    domains?: string[];
    default_scope?: string;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/create_actor`. */
export interface CreateActorParams {
    display_name: Text;
    type: string;
    scope?: string;
    location?: string;
    parent_actor?: string;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/update_actor`. */
export interface UpdateActorParams {
    id: string;
    display_name?: Text;
    description?: Text;
    type?: string;
    scope?: string | null;
    location?: string | null;
    parent_actor?: string | null;
    tags?: string[];
}
/** Parameters of `scflow/delete_actor`. */
export interface DeleteActorParams {
    id: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_actor_type`. */
export interface DeleteActorTypeParams {
    id: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_scope`. */
export interface DeleteScopeParams {
    id: string;
    cascade?: boolean;
}
/** The result of an action that creates or updates an actor. */
export interface ActorSummary {
    id: string;
    display_name: Record<string, string>;
    type: string;
    scope?: string;
    location?: string;
    parent_actor?: string;
}
/** The result of `scflow/create_scope`. */
export interface ScopeSummary {
    id: string;
    display_name: Record<string, string>;
}
/** The result of `scflow/create_actor_type`. */
export interface ActorTypeSummary {
    id: string;
    display_name: Record<string, string>;
    domains: string[];
    default_scope?: string;
}
/** Creates a scope; see `scflow/create_scope` in the topic `scflow/actions`. */
export declare const createScopeAction: ScflowActionDefinition<CreateScopeParams, ScopeSummary>;
/** Creates an actor type; see `scflow/create_actor_type` in the topic `scflow/actions`. */
export declare const createActorTypeAction: ScflowActionDefinition<CreateActorTypeParams, ActorTypeSummary>;
/** Creates an actor; see `scflow/create_actor` in the topic `scflow/actions`. */
export declare const createActorAction: ScflowActionDefinition<CreateActorParams, ActorSummary>;
/** Updates an actor; see `scflow/update_actor` in the topic `scflow/actions`. */
export declare const updateActorAction: ScflowActionDefinition<UpdateActorParams, ActorSummary>;
/** Deletes an actor; see `scflow/delete_actor` in the topic `scflow/actions`. */
export declare const deleteActorAction: ScflowActionDefinition<DeleteActorParams, {
    id: string;
}>;
/** Deletes an actor type; see `scflow/delete_actor_type` in the topic `scflow/actions`. */
export declare const deleteActorTypeAction: ScflowActionDefinition<DeleteActorTypeParams, {
    id: string;
}>;
/** Deletes a scope; see `scflow/delete_scope` in the topic `scflow/actions`. */
export declare const deleteScopeAction: ScflowActionDefinition<DeleteScopeParams, {
    id: string;
}>;
/** The actions of the lot actors and organization, in catalog order. */
export declare const ACTOR_ACTIONS: readonly [ScflowActionDefinition<CreateActorParams, ActorSummary>, ScflowActionDefinition<UpdateActorParams, ActorSummary>, ScflowActionDefinition<DeleteActorParams, {
    id: string;
}>, ScflowActionDefinition<DeleteActorTypeParams, {
    id: string;
}>, ScflowActionDefinition<DeleteScopeParams, {
    id: string;
}>, ScflowActionDefinition<CreateActorTypeParams, ActorTypeSummary>, ScflowActionDefinition<CreateScopeParams, ScopeSummary>];
export {};
//# sourceMappingURL=actors.d.ts.map