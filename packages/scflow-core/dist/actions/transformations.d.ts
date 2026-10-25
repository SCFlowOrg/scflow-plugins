import type { ModelActionDefinition } from "@scfloworg/core";
/** A text parameter: a string, or a map of language to string. */
type Text = string | Record<string, string>;
/** Parameters of `scflow/create_transformation_type`. */
export interface CreateTransformationTypeParams {
    name: Text;
    description?: Text;
}
/** Parameters of `scflow/create_transformation`. */
export interface CreateTransformationParams {
    actor: string;
    type: string;
    name?: Text;
}
/** Parameters of `scflow/connect_transformation_line`. */
export interface ConnectTransformationLineParams {
    transformation: string;
    held_item: string;
    role: "consumed" | "produced";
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
    transformation: string;
    cascade?: boolean;
}
/** Parameters of `scflow/delete_transformation_type`. */
export interface DeleteTransformationTypeParams {
    type: string;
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
/** Creates a transformation type; see `scflow/create_transformation_type` in `docs/actions.md`. */
export declare const createTransformationTypeAction: ModelActionDefinition<CreateTransformationTypeParams, TransformationTypeSummary>;
/** Creates a transformation; see `scflow/create_transformation` in `docs/actions.md`. */
export declare const createTransformationAction: ModelActionDefinition<CreateTransformationParams, TransformationSummary>;
/** Connects a held item to a transformation; see `scflow/connect_transformation_line` in `docs/actions.md`. */
export declare const connectTransformationLineAction: ModelActionDefinition<ConnectTransformationLineParams, TransformationLineSummary>;
/** Defines a whole process in one step; see `scflow/define_process` in `docs/actions.md`. */
export declare const defineProcessAction: ModelActionDefinition<DefineProcessParams, DefinedProcess>;
/** Deletes a transformation; see `scflow/delete_transformation` in `docs/actions.md`. */
export declare const deleteTransformationAction: ModelActionDefinition<DeleteTransformationParams, {
    id: string;
}>;
/** Deletes a transformation type; see `scflow/delete_transformation_type` in `docs/actions.md`. */
export declare const deleteTransformationTypeAction: ModelActionDefinition<DeleteTransformationTypeParams, {
    id: string;
}>;
/** The actions of the lot transformations and processes, in catalog order. */
export declare const TRANSFORMATION_ACTIONS: readonly [ModelActionDefinition<CreateTransformationTypeParams, TransformationTypeSummary>, ModelActionDefinition<CreateTransformationParams, TransformationSummary>, ModelActionDefinition<ConnectTransformationLineParams, TransformationLineSummary>, ModelActionDefinition<DefineProcessParams, DefinedProcess>, ModelActionDefinition<DeleteTransformationParams, {
    id: string;
}>, ModelActionDefinition<DeleteTransformationTypeParams, {
    id: string;
}>];
export {};
