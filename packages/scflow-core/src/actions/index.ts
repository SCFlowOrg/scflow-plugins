import type { ModelActionDefinition } from "@scfloworg/core";
import { ACTOR_ACTIONS } from "./actors.js";
import { FLOW_ACTIONS } from "./flows.js";
import { ITEM_ACTIONS } from "./items.js";
import { NOTE_ACTIONS } from "./notes.js";
import { TRANSFORMATION_ACTIONS } from "./transformations.js";

/** Any model action of the package, whatever its parameters and its result. */
export type ScflowAction = ModelActionDefinition<any, any>;

/**
 * The model actions of `scflow-core`, in catalog order (`docs/actions.md`).
 *
 * The package exports them as data. The host registers them on its runtime, for
 * example with `registerModelActions(ACTIONS)` in `@scfloworg/core-plugin-core`.
 */
export const ACTIONS: readonly ScflowAction[] = [
  ...ACTOR_ACTIONS,
  ...FLOW_ACTIONS,
  ...ITEM_ACTIONS,
  ...TRANSFORMATION_ACTIONS,
  ...NOTE_ACTIONS,
];

export type {
  ActorSummary,
  ActorTypeSummary,
  CreateActorParams,
  CreateActorTypeParams,
  CreateScopeParams,
  DeleteActorParams,
  ScopeSummary,
  UpdateActorParams,
} from "./actors.js";
export type { ConnectActorsParams, DeleteFlowParams, FlowSummary } from "./flows.js";
export type {
  AssignItemToFlowParams,
  CarriedItemSummary,
  CreateItemParams,
  CreateItemTypeParams,
  HeldItemSummary,
  HoldItemParams,
  ItemSummary,
  ItemTypeSummary,
  ReleaseHeldItemParams,
} from "./items.js";
export type {
  AddNoteParams,
  FindNotesParams,
  NoteSummary,
  RemoveNoteParams,
  UpdateNoteParams,
} from "./notes.js";
export type {
  ConnectTransformationLineParams,
  CreateTransformationParams,
  CreateTransformationTypeParams,
  DefineProcessParams,
  DefinedProcess,
  TransformationLineSummary,
  TransformationSummary,
  TransformationTypeSummary,
} from "./transformations.js";
