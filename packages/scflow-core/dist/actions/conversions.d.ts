import { type ScflowActionDefinition } from "./params.js";
/** A text parameter: a string, or a map of language to string. */
type Text = string | Record<string, string>;
/** Parameters of `scflow/create_conversion`. */
export interface CreateConversionParams {
    actor: string;
    from_item: string;
    to_item: string;
    display_name?: Text;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/update_conversion`. */
export interface UpdateConversionParams {
    id: string;
    display_name?: Text | null;
    description?: Text | null;
    tags?: string[];
}
/** Parameters of `scflow/delete_conversion`. */
export interface DeleteConversionParams {
    id: string;
    cascade?: boolean;
}
/** The result of `scflow/create_conversion` and `scflow/update_conversion`. */
export interface ConversionSummary {
    id: string;
    /** Absent when the conversion has no name. */
    display_name?: Record<string, string>;
    actor: string;
    from_item: string;
    to_item: string;
}
/** Creates a conversion; see `scflow/create_conversion` in the topic `scflow/actions`. */
export declare const createConversionAction: ScflowActionDefinition<CreateConversionParams, ConversionSummary>;
/** Updates the name, the description and the tags of a conversion; see `scflow/update_conversion` in the topic `scflow/actions`. */
export declare const updateConversionAction: ScflowActionDefinition<UpdateConversionParams, ConversionSummary>;
/** Deletes a conversion; see `scflow/delete_conversion` in the topic `scflow/actions`. */
export declare const deleteConversionAction: ScflowActionDefinition<DeleteConversionParams, {
    id: string;
}>;
/** The actions of the lot conversions, in catalog order. */
export declare const CONVERSION_ACTIONS: readonly [ScflowActionDefinition<CreateConversionParams, ConversionSummary>, ScflowActionDefinition<UpdateConversionParams, ConversionSummary>, ScflowActionDefinition<DeleteConversionParams, {
    id: string;
}>];
export {};
//# sourceMappingURL=conversions.d.ts.map