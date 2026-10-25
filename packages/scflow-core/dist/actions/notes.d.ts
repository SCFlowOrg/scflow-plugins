import type { ModelActionDefinition } from "@scfloworg/core";
/** Parameters of `scflow/add_note`. */
export interface AddNoteParams {
    entity: string;
    content: string | Record<string, string>;
}
/** Parameters of `scflow/update_note`. */
export interface UpdateNoteParams {
    note: string;
    content: string | Record<string, string>;
}
/** Parameters of `scflow/remove_note`. */
export interface RemoveNoteParams {
    note: string;
}
/** Parameters of `scflow/find_notes`. */
export interface FindNotesParams {
    entity: string;
}
/** A note as the note actions return it. */
export interface NoteSummary {
    id: string;
    entity: string;
    content: Record<string, string>;
}
/** Adds a note to an entity; see `scflow/add_note` in `docs/actions.md`. */
export declare const addNoteAction: ModelActionDefinition<AddNoteParams, NoteSummary>;
/** Changes the content of a note; see `scflow/update_note` in `docs/actions.md`. */
export declare const updateNoteAction: ModelActionDefinition<UpdateNoteParams, NoteSummary>;
/** Deletes a note; see `scflow/remove_note` in `docs/actions.md`. */
export declare const removeNoteAction: ModelActionDefinition<RemoveNoteParams, {
    id: string;
}>;
/** Lists the notes of an entity; see `scflow/find_notes` in `docs/actions.md`. */
export declare const findNotesAction: ModelActionDefinition<FindNotesParams, NoteSummary[]>;
/** The actions of the lot notes, in catalog order. */
export declare const NOTE_ACTIONS: readonly [ModelActionDefinition<AddNoteParams, NoteSummary>, ModelActionDefinition<UpdateNoteParams, NoteSummary>, ModelActionDefinition<RemoveNoteParams, {
    id: string;
}>, ModelActionDefinition<FindNotesParams, NoteSummary[]>];
