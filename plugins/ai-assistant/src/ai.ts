/** The framework `ai` plugin types come from plugin-api; only this plugin's own API is declared here. */
export type { AiApi, AiTool, AssistantOptions } from "@app/kernel/plugin-api";

export type { ContextProvider, ScopeReading } from "ai-assistant-core";
import type { ContextProvider } from "ai-assistant-core";

/** Public API of ai-assistant: domain guidelines and context per document type. */
export interface AiAssistantApi {
  addGuidelines(docTypeId: string, guidelines: string[]): () => void;
  addContext(docTypeId: string, provider: ContextProvider): () => void;
}
