import { type ScflowActionDefinition } from "./params.js";
/** Parameters of `scflow/add_note`. */
export interface AddNoteParams {
    annotated: string;
    content: string | Record<string, string>;
}
/** Parameters of `scflow/update_note`. */
export interface UpdateNoteParams {
    id: string;
    content: string | Record<string, string>;
}
/** Parameters of `scflow/remove_note`. */
export interface RemoveNoteParams {
    id: string;
    cascade?: boolean;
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
/** Adds a note to an entity; see `scflow/add_note` in the topic `scflow/actions`. */
export declare const addNoteAction: ScflowActionDefinition<AddNoteParams, NoteSummary>;
/** Changes the content of a note; see `scflow/update_note` in the topic `scflow/actions`. */
export declare const updateNoteAction: ScflowActionDefinition<UpdateNoteParams, NoteSummary>;
/** Deletes a note; see `scflow/remove_note` in the topic `scflow/actions`. */
export declare const removeNoteAction: ScflowActionDefinition<RemoveNoteParams, {
    id: string;
}>;
/** Lists the notes of an entity; see `scflow/find_notes` in the topic `scflow/actions`. */
export declare const findNotesAction: ScflowActionDefinition<FindNotesParams, NoteSummary[]>;
/** The actions of the lot notes, in catalog order. */
export declare const NOTE_ACTIONS: readonly [ScflowActionDefinition<AddNoteParams, NoteSummary>, ScflowActionDefinition<UpdateNoteParams, NoteSummary>, ScflowActionDefinition<RemoveNoteParams, {
    id: string;
}>, ScflowActionDefinition<FindNotesParams, NoteSummary[]>];
//# sourceMappingURL=notes.d.ts.map