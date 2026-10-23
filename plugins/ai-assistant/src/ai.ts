/** The framework `ai` plugin types come from plugin-api; only this plugin's own API is declared here. */
export type { AiApi, AiTool, AssistantOptions } from "@app/kernel/plugin-api";

/** Public API of ai-assistant: domain guidelines per document type. */
export interface AiAssistantApi {
  addGuidelines(docTypeId: string, guidelines: string[]): () => void;
}
