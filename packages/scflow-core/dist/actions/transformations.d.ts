import { type ScflowActionDefinition } from "./params.js";
/** A text parameter: a string, or a map of language to string. */
type Text = string | Record<string, string>;
/** Parameters of `scflow/create_transformation_type`. */
export interface CreateTransformationTypeParams {
    display_name: Text;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/create_transformation`. */
export interface CreateTransformationParams {
    actor: string;
    type: string;
    display_name?: Text;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/connect_transformation_line`. */
export interface ConnectTransformationLineParams {
    transformation: string;
    held_item: string;
    role: "consumed" | "produced";
    tags?: string[];
}
/** Parameters of `scflow/define_process`. */
export interface DefineProcessParams {
    actor: string;
    transformation_type: string;
    consumed_items?: string[];
    produced_items?: string[];
}
/** Parameters of `scflow/delete_transformation`. */
export interface DeleteTransformationParams {
    id: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_transformation_type`. */
export interface DeleteTransformationTypeParams {
    id: string;
    cascade?: boolean;
}
/** The result of `scflow/create_transformation_type`. */
export interface TransformationTypeSummary {
    id: string;
    display_name: Record<string, string>;
}
/** A transformation as the actions return it. */
export interface TransformationSummary {
    id: string;
    display_name: Record<string, string>;
    type: string;
    actor: string;
}
/** A transformation line as the actions return it. */
export interface TransformationLineSummary {
    id: string;
    transformation: string;
    held_item: string;
    role: string;
}
/** The result of `scflow/define_process`. */
export interface DefinedProcess {
    transformation: TransformationSummary;
    lines: TransformationLineSummary[];
}
/** Creates a transformation type; see `scflow/create_transformation_type` in the topic `scflow/actions`. */
export declare const createTransformationTypeAction: ScflowActionDefinition<CreateTransformationTypeParams, TransformationTypeSummary>;
/** Creates a transformation; see `scflow/create_transformation` in the topic `scflow/actions`. */
export declare const createTransformationAction: ScflowActionDefinition<CreateTransformationParams, TransformationSummary>;
/** Connects a held item to a transformation; see `scflow/connect_transformation_line` in the topic `scflow/actions`. */
export declare const connectTransformationLineAction: ScflowActionDefinition<ConnectTransformationLineParams, TransformationLineSummary>;
/** Defines a whole process in one step; see `scflow/define_process` in the topic `scflow/actions`. */
export declare const defineProcessAction: ScflowActionDefinition<DefineProcessParams, DefinedProcess>;
/** Deletes a transformation; see `scflow/delete_transformation` in the topic `scflow/actions`. */
export declare const deleteTransformationAction: ScflowActionDefinition<DeleteTransformationParams, {
    id: string;
}>;
/** Deletes a transformation type; see `scflow/delete_transformation_type` in the topic `scflow/actions`. */
export declare const deleteTransformationTypeAction: ScflowActionDefinition<DeleteTransformationTypeParams, {
    id: string;
}>;
/** The actions of the lot transformations and processes, in catalog order. */
export declare const TRANSFORMATION_ACTIONS: readonly [ScflowActionDefinition<CreateTransformationTypeParams, TransformationTypeSummary>, ScflowActionDefinition<CreateTransformationParams, TransformationSummary>, ScflowActionDefinition<ConnectTransformationLineParams, TransformationLineSummary>, ScflowActionDefinition<DefineProcessParams, DefinedProcess>, ScflowActionDefinition<DeleteTransformationParams, {
    id: string;
}>, ScflowActionDefinition<DeleteTransformationTypeParams, {
    id: string;
}>];
export {};
//# sourceMappingURL=transformations.d.ts.map