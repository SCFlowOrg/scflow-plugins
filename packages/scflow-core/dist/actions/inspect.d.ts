import type { ModelActionDefinition } from "@scfloworg/core";
/** The kinds of entity that `scflow/inspect_delete_impact` accepts as a target. */
export declare const DELETE_TARGET_SCHEMAS: readonly ["actor", "actor_type", "scope", "item", "item_type", "flow", "transformation", "transformation_type", "conversion", "item_at_actor"];
/** The kind of a deletion target. */
export type DeleteTargetSchema = (typeof DELETE_TARGET_SCHEMAS)[number];
/** Parameters of `scflow/inspect_delete_impact`. */
export interface InspectDeleteImpactParams {
    targets: Array<{
        schema: DeleteTargetSchema;
        /** The id or the name of the entity; the id only for a flow and an `item_at_actor`. */
        ref: string;
    }>;
}
/** The result of `scflow/inspect_delete_impact`. */
export interface DeleteImpactResult {
    /** The resolved targets, once each. */
    targets: Array<{
        schema: string;
        id: string;
        label: string;
    }>;
    /** What a cascading delete removes besides the targets themselves. */
    cascaded: {
        /** `isChild` is set when the parent of the actor is deleted too. */
        actors: Array<{
            id: string;
            label: string;
            isChild?: boolean;
        }>;
        flows: Array<{
            id: string;
            label: string;
        }>;
        items: Array<{
            id: string;
            label: string;
        }>;
        heldItems: Array<{
            id: string;
            actorName?: string;
            itemName?: string;
        }>;
        carriedItems: Array<{
            id: string;
            flowId?: string;
            itemName?: string;
        }>;
        transformations: Array<{
            id: string;
            label: string;
        }>;
        transformationLines: number;
        conversions: Array<{
            id: string;
            label: string;
        }>;
        /** The notes of the targets and of every cascaded entity. */
        notes: number;
    };
    counts: {
        actors: number;
        flows: number;
        items: number;
        heldItems: number;
        carriedItems: number;
        transformations: number;
        transformationLines: number;
        conversions: number;
        notes: number;
        total: number;
    };
    /** True when the deletion removes something besides the targets. */
    hasSideEffects: boolean;
}
/** Reports what a cascading delete would remove; see `scflow/inspect_delete_impact` in `docs/actions.md`. */
export declare const inspectDeleteImpactAction: ModelActionDefinition<InspectDeleteImpactParams, DeleteImpactResult>;
/** The actions of the lot inspection, in catalog order. */
export declare const INSPECT_ACTIONS: readonly [ModelActionDefinition<InspectDeleteImpactParams, DeleteImpactResult>];
