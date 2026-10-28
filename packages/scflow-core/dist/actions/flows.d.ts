import type { ModelActionDefinition } from "@scfloworg/core";
/** Parameters of `scflow/create_flow`. */
export interface CreateFlowParams {
    source: string;
    destination: string;
    item?: string;
    bidirectional?: boolean;
    name?: string | Record<string, string>;
    description?: string | Record<string, string>;
    tags?: string[];
}
/** Parameters of `scflow/set_flow_item`. */
export interface SetFlowItemParams {
    flow: string;
    item: string;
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
/** A flow as `scflow/create_flow` returns it; `display_name` is absent when the flow has no name, and `item` when it carries none. */
export interface FlowSummary {
    id: string;
    display_name?: Record<string, string>;
    source: string;
    destination: string;
    item?: string;
    bidirectional: boolean;
}
/** Creates a flow between two actors; see `scflow/create_flow` in `docs/actions.md`. */
export declare const createFlowAction: ModelActionDefinition<CreateFlowParams, FlowSummary>;
/** Sets the item of a flow; see `scflow/set_flow_item` in `docs/actions.md`. */
export declare const setFlowItemAction: ModelActionDefinition<SetFlowItemParams, FlowSummary>;
/** Updates a flow; see `scflow/update_flow` in `docs/actions.md`. */
export declare const updateFlowAction: ModelActionDefinition<UpdateFlowParams, FlowSummary>;
/** Deletes a flow; see `scflow/delete_flow` in `docs/actions.md`. */
export declare const deleteFlowAction: ModelActionDefinition<DeleteFlowParams, {
    id: string;
}>;
/** The actions of the lot flows and connectivity, in catalog order. */
export declare const FLOW_ACTIONS: readonly [ModelActionDefinition<CreateFlowParams, FlowSummary>, ModelActionDefinition<UpdateFlowParams, FlowSummary>, ModelActionDefinition<SetFlowItemParams, FlowSummary>, ModelActionDefinition<DeleteFlowParams, {
    id: string;
}>];
