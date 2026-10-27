import type { ModelActionDefinition } from "@scfloworg/core";
/** A text parameter: a string, or a map of language to string. */
type Text = string | Record<string, string>;
/** Parameters of `scflow/create_conversion`. */
export interface CreateConversionParams {
    actor: string;
    from_item: string;
    to_item: string;
    name?: Text;
    description?: Text;
    tags?: string[];
}
/** Parameters of `scflow/update_conversion`. */
export interface UpdateConversionParams {
    conversion: string;
    name?: Text | null;
    description?: Text | null;
    tags?: string[];
}
/** Parameters of `scflow/delete_conversion`. */
export interface DeleteConversionParams {
    conversion: string;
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
/** Creates a conversion; see `scflow/create_conversion` in `docs/actions.md`. */
export declare const createConversionAction: ModelActionDefinition<CreateConversionParams, ConversionSummary>;
/** Updates the name, the description and the tags of a conversion; see `scflow/update_conversion` in `docs/actions.md`. */
export declare const updateConversionAction: ModelActionDefinition<UpdateConversionParams, ConversionSummary>;
/** Deletes a conversion; see `scflow/delete_conversion` in `docs/actions.md`. */
export declare const deleteConversionAction: ModelActionDefinition<DeleteConversionParams, {
    id: string;
}>;
/** The actions of the lot conversions, in catalog order. */
export declare const CONVERSION_ACTIONS: readonly [ModelActionDefinition<CreateConversionParams, ConversionSummary>, ModelActionDefinition<UpdateConversionParams, ConversionSummary>, ModelActionDefinition<DeleteConversionParams, {
    id: string;
}>];
export {};
