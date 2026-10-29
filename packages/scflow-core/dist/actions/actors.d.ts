import type { ModelActionDefinition } from "@scfloworg/core";
/** A text parameter: a string, or a map of language to string. */
type Text = string | Record<string, string>;
/** Parameters of `scflow/create_scope`. */
export interface CreateScopeParams {
    name: Text;
    description?: Text;
}
/** Parameters of `scflow/create_actor_type`. */
export interface CreateActorTypeParams {
    name: Text;
    domains?: string[];
    default_scope?: string;
    description?: Text;
}
/** Parameters of `scflow/create_actor`. */
export interface CreateActorParams {
    name: Text;
    type: string;
    scope?: string;
    location?: string;
    parent_actor?: string;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/update_actor`. */
export interface UpdateActorParams {
    actor: string;
    name?: Text;
    description?: Text;
    type?: string;
    scope?: string | null;
    location?: string | null;
    parent_actor?: string | null;
    tags?: string[];
}
/** Parameters of `scflow/delete_actor`. */
export interface DeleteActorParams {
    actor: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_actor_type`. */
export interface DeleteActorTypeParams {
    type: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_scope`. */
export interface DeleteScopeParams {
    scope: string;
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
/** Creates a scope; see `scflow/create_scope` in `docs/actions.md`. */
export declare const createScopeAction: ModelActionDefinition<CreateScopeParams, ScopeSummary>;
/** Creates an actor type; see `scflow/create_actor_type` in `docs/actions.md`. */
export declare const createActorTypeAction: ModelActionDefinition<CreateActorTypeParams, ActorTypeSummary>;
/** Creates an actor; see `scflow/create_actor` in `docs/actions.md`. */
export declare const createActorAction: ModelActionDefinition<CreateActorParams, ActorSummary>;
/** Updates an actor; see `scflow/update_actor` in `docs/actions.md`. */
export declare const updateActorAction: ModelActionDefinition<UpdateActorParams, ActorSummary>;
/** Deletes an actor; see `scflow/delete_actor` in `docs/actions.md`. */
export declare const deleteActorAction: ModelActionDefinition<DeleteActorParams, {
    id: string;
}>;
/** Deletes an actor type; see `scflow/delete_actor_type` in `docs/actions.md`. */
export declare const deleteActorTypeAction: ModelActionDefinition<DeleteActorTypeParams, {
    id: string;
}>;
/** Deletes a scope; see `scflow/delete_scope` in `docs/actions.md`. */
export declare const deleteScopeAction: ModelActionDefinition<DeleteScopeParams, {
    id: string;
}>;
/** The actions of the lot actors and organization, in catalog order. */
export declare const ACTOR_ACTIONS: readonly [ModelActionDefinition<CreateActorParams, ActorSummary>, ModelActionDefinition<UpdateActorParams, ActorSummary>, ModelActionDefinition<DeleteActorParams, {
    id: string;
}>, ModelActionDefinition<DeleteActorTypeParams, {
    id: string;
}>, ModelActionDefinition<DeleteScopeParams, {
    id: string;
}>, ModelActionDefinition<CreateActorTypeParams, ActorTypeSummary>, ModelActionDefinition<CreateScopeParams, ScopeSummary>];
export {};
