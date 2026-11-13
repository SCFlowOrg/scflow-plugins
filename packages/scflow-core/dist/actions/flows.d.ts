import { type ScflowActionDefinition } from "./params.js";
/** Parameters of `scflow/create_flow`. */
export interface CreateFlowParams {
    source: string;
    destination: string;
    item?: string;
    bidirectional?: boolean;
    display_name?: string | Record<string, string>;
    description?: string | Record<string, string>;
    tags?: string[];
}
/** Parameters of `scflow/set_flow_item`. */
export interface SetFlowItemParams {
    id: string;
    item: string;
}
/** Parameters of `scflow/update_flow`. */
export interface UpdateFlowParams {
    id: string;
    display_name?: string | Record<string, string> | null;
    bidirectional?: boolean;
    description?: string | Record<string, string>;
    tags?: string[];
}
/** Parameters of `scflow/delete_flow`. */
export interface DeleteFlowParams {
    id: string;
    cascade?: boolean;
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
/** Creates a flow between two actors; see `scflow/create_flow` in the topic `scflow/actions`. */
export declare const createFlowAction: ScflowActionDefinition<CreateFlowParams, FlowSummary>;
/** Sets the item of a flow; see `scflow/set_flow_item` in the topic `scflow/actions`. */
export declare const setFlowItemAction: ScflowActionDefinition<SetFlowItemParams, FlowSummary>;
/** Updates a flow; see `scflow/update_flow` in the topic `scflow/actions`. */
export declare const updateFlowAction: ScflowActionDefinition<UpdateFlowParams, FlowSummary>;
/** Deletes a flow; see `scflow/delete_flow` in the topic `scflow/actions`. */
export declare const deleteFlowAction: ScflowActionDefinition<DeleteFlowParams, {
    id: string;
}>;
/** The actions of the lot flows and connectivity, in catalog order. */
export declare const FLOW_ACTIONS: readonly [ScflowActionDefinition<CreateFlowParams, FlowSummary>, ScflowActionDefinition<UpdateFlowParams, FlowSummary>, ScflowActionDefinition<SetFlowItemParams, FlowSummary>, ScflowActionDefinition<DeleteFlowParams, {
    id: string;
}>];
//# sourceMappingURL=flows.d.ts.map