import type { ModelActionDefinition } from "@scfloworg/core";
/** Any model action of the package, whatever its parameters and its result. */
export type ScflowAction = ModelActionDefinition<any, any>;
/**
 * The model actions of `scflow-core`, in catalog order (`docs/actions.md`).
 *
 * The package exports them as data. The host registers them on its runtime, for
 * example with `registerModelActions(ACTIONS)` in `@scfloworg/core-plugin-core`.
 */
export declare const ACTIONS: readonly ScflowAction[];
export type { ActorSummary, ActorTypeSummary, CreateActorParams, CreateActorTypeParams, CreateScopeParams, DeleteActorParams, DeleteActorTypeParams, DeleteScopeParams, ScopeSummary, UpdateActorParams, } from "./actors.js";
export type { ConversionSummary, CreateConversionParams, DeleteConversionParams, UpdateConversionParams, } from "./conversions.js";
export type { ConnectActorsParams, DeleteFlowParams, FlowSummary, UpdateFlowParams } from "./flows.js";
export type { DeleteImpactResult, DeleteTargetSchema, InspectDeleteImpactParams } from "./inspect.js";
export type { AssignItemToFlowParams, CarriedItemSummary, CreateItemParams, CreateItemTypeParams, DeleteItemParams, DeleteItemTypeParams, HeldItemSummary, HoldItemParams, ItemSummary, ItemTypeSummary, ReleaseHeldItemParams, } from "./items.js";
export type { AddNoteParams, FindNotesParams, NoteSummary, RemoveNoteParams, UpdateNoteParams, } from "./notes.js";
export type { AddTagsParams, RemoveTagsParams, TaggableSchema, TaggedSummary } from "./tags.js";
export type { ConnectTransformationLineParams, CreateTransformationParams, CreateTransformationTypeParams, DefineProcessParams, DefinedProcess, DeleteTransformationParams, DeleteTransformationTypeParams, TransformationLineSummary, TransformationSummary, TransformationTypeSummary, } from "./transformations.js";
