import type { ActionAccess, ScflowActionDefinition } from "./params.js";
/** Any model action of the package, whatever its parameters and its result. */
export type ScflowAction = ScflowActionDefinition<any, any>;
/**
 * The model actions of `scflow-core`, in catalog order (topic `scflow/actions`).
 *
 * The package exports them as data. Their bodies reach an environment through
 * the bundle of the module (`src/module.ts`), and their declarations through
 * `module.yaml`, which a test keeps in agreement.
 */
export declare const ACTIONS: readonly ScflowAction[];
/**
 * The body of each action, by its name: the part of its id after the slash, in
 * the form `defineModule` of `@scfloworg/module` takes: the context, then the parameters.
 */
export declare const ACTION_BODIES: Record<string, (context: ActionAccess, params: unknown) => unknown>;
export type { ActorSummary, ActorTypeSummary, CreateActorParams, CreateActorTypeParams, CreateScopeParams, DeleteActorParams, DeleteActorTypeParams, DeleteScopeParams, ScopeSummary, UpdateActorParams, } from "./actors.js";
export type { ConversionSummary, CreateConversionParams, DeleteConversionParams, UpdateConversionParams, } from "./conversions.js";
export type { CreateFlowParams, DeleteFlowParams, FlowSummary, SetFlowItemParams, UpdateFlowParams } from "./flows.js";
export type { DeleteImpactResult, DeleteTargetSchema, InspectDeleteImpactParams } from "./inspect.js";
export type { CreateItemParams, CreateItemTypeParams, DeleteItemParams, DeleteItemTypeParams, HeldItemSummary, HoldItemParams, ItemSummary, ItemTypeSummary, ReleaseHeldItemParams, UpdateItemParams, } from "./items.js";
export type { AddNoteParams, FindNotesParams, NoteSummary, RemoveNoteParams, UpdateNoteParams, } from "./notes.js";
export type { AddTagsParams, RemoveTagsParams, TaggedSummary } from "./tags.js";
export type { ConnectTransformationLineParams, CreateTransformationParams, CreateTransformationTypeParams, DefineProcessParams, DefinedProcess, DeleteTransformationParams, DeleteTransformationTypeParams, TransformationLineSummary, TransformationSummary, TransformationTypeSummary, } from "./transformations.js";
//# sourceMappingURL=index.d.ts.map