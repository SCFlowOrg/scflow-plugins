import type { ActionDefinition, JsonSchema } from "./types.js";
/** An AI tool, in the shape of an MCP tool definition. */
export interface AiTool {
    /** The id of the action with its slash replaced by a hyphen (see `toolName`). */
    readonly name: string;
    readonly title?: string;
    readonly description?: string;
    /** The parameters of the action, a JSON Schema object, `ref` keywords included, in the shape providers accept. */
    readonly inputSchema: JsonSchema;
    readonly annotations: {
        readonly title?: string;
        /** `true` for an action of kind `read`. */
        readonly readOnlyHint: boolean;
        /** `true` for a `destructive` action. */
        readonly destructiveHint: boolean;
    };
}
/**
 * The tool name of an action id: the slash replaced by a hyphen, because AI
 * clients accept only letters, digits, `_` and `-` in a tool name. A hyphen
 * never appears in an identifier, so `actionIdOfTool` gives the id back.
 */
export declare function toolName(id: string): string;
/** The action id of a tool name made by `toolName`, or `undefined` when the name has no hyphen. */
export declare function actionIdOfTool(name: string): string | undefined;
/** What the tools of a project are told about it. */
export interface ToolOptions {
    /**
     * The ordered `languages` of the dataset, the first being the source
     * language. The description of each localized text parameter then names them.
     * Left out or empty (not stated), the descriptions are not changed.
     */
    readonly languages?: readonly string[] | undefined;
}
/** The sentence added to a localized parameter: the languages of the project and its source language. */
export declare function languagesNote(languages: readonly string[]): string;
/**
 * The parameters of an action as `parametersSchema` gives them, with the
 * languages of the project named in the description of each localized text.
 * Gives the schema itself when `languages` is absent or empty.
 */
export declare function parametersWithLanguages(action: ActionDefinition, languages: readonly string[] | undefined): JsonSchema;
/** The AI tool of one action, whatever its exposure. */
export declare function toAiTool(action: ActionDefinition, options?: ToolOptions): AiTool;
/**
 * Exports actions to AI tools: the `visible` actions, in
 * order, each by `toAiTool`. An action whose `exposure` is `hidden` is left
 * out, because the author of the model says what an AI should use.
 */
export declare function toAiTools(actions: Iterable<ActionDefinition>, options?: ToolOptions): AiTool[];
//# sourceMappingURL=tools.d.ts.map