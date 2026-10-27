import type { ModelActionDefinition } from "@scfloworg/core";
/** Parameters of `scflow/connect_actors`. */
export interface ConnectActorsParams {
    source: string;
    destination: string;
    domains?: string[];
    bidirectional?: boolean;
    name?: string | Record<string, string>;
}
/** Parameters of `scflow/update_flow`. */
export interface UpdateFlowParams {
    flow: string;
    name?: string | Record<string, string> | null;
    bidirectional?: boolean;
    description?: string | Record<string, string>;
    tags?: string[];
}
/** Parameters of `scflow/delete_flow`. */
export interface DeleteFlowParams {
    flow: string;
}
/** A flow as `scflow/connect_actors` returns it; `display_name` is absent when the flow has no name. */
export interface FlowSummary {
    id: string;
    display_name?: Record<string, string>;
    domain: string;
    source: string;
    destination: string;
    bidirectional: boolean;
}
/** Connects two actors; see `scflow/connect_actors` in `docs/actions.md`. */
export declare const connectActorsAction: ModelActionDefinition<ConnectActorsParams, FlowSummary[]>;
/** Updates a flow; see `scflow/update_flow` in `docs/actions.md`. */
export declare const updateFlowAction: ModelActionDefinition<UpdateFlowParams, FlowSummary>;
/** Deletes a flow; see `scflow/delete_flow` in `docs/actions.md`. */
export declare const deleteFlowAction: ModelActionDefinition<DeleteFlowParams, {
    id: string;
}>;
/** The actions of the lot flows and connectivity, in catalog order. */
export declare const FLOW_ACTIONS: readonly [ModelActionDefinition<ConnectActorsParams, FlowSummary[]>, ModelActionDefinition<UpdateFlowParams, FlowSummary>, ModelActionDefinition<DeleteFlowParams, {
    id: string;
}>];
