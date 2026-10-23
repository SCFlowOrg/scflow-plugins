# Model assistant: turn on instructions and scripts

The synced framework now provides the Instructions button, Save script, Load script and replay (next / all) as opt-in assistant options. Only the Model assistant turns them on; ai-help stays unchanged.

## Changes
1. `plugins/ai-assistant/src/index.tsx`: pass `instructions: true, scripts: true` to `ai.createAssistant`.
2. `plugins/ai-assistant/src/ai.ts`: drop the local copy of the `ai` types and re-export `AiApi`, `AiTool`, `AssistantOptions` from `@app/kernel/plugin-api` (now exported there), keeping `AiAssistantApi` local. `ctx.useApi("ai")` becomes typed without a generic.
3. `packages/ai-assistant-core` `buildSystemPrompt()`: add one line saying project specific instructions take priority over generic and domain guidelines when they conflict.
4. Test in `tests/ai-assistant.test.ts`: the system prompt mentions project specific instructions.

## Verification
- `bun run check`, `bun run test`, build.
- Preview: open the Model assistant, check the Instructions, Save and Load buttons appear in its header and not in the Help assistant.

## Out of scope
Saving instructions in the dataset (later, via `ai/instructions.changed`).
