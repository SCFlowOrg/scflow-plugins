/**
 * The part of the framework's `ai` plugin (AI Support) this plugin uses.
 * Declared here because plugin-api does not export it; the shape follows
 * scflow-app-framework `src/plugins/ai/index.tsx`.
 */
import type { PluginContext } from "@app/kernel/plugin-api";

export interface AiTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  /** `read` runs immediately; `action` waits for the user's approval. */
  kind: "read" | "action";
  execute: (args: Record<string, unknown>) => unknown | Promise<unknown>;
  /** Optional: human-readable summary shown on the approval card instead of the raw arguments. */
  formatSummary?: (args: Record<string, unknown>) => string;
}

export interface AssistantOptions {
  assistantId: string;
  title: string;
  icon?: string;
  surface?: string;
  order?: number;
  systemPrompt?: string;
  toolNames?: string[];
}

export interface AiApi {
  registerTools(pluginId: string, tools: AiTool[]): () => void;
  createAssistant(ctx: PluginContext, options: AssistantOptions): { panelId: string; dispose(): void };
}

/** Public API of ai-assistant: domain guidelines per document type. */
export interface AiAssistantApi {
  addGuidelines(docTypeId: string, guidelines: string[]): () => void;
}
