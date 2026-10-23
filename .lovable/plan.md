# Model assistant: extra instructions, save and replay scripts

## What the user gets
Three new buttons in the header of the Model assistant panel:

1. **Instructions** — opens a dialog with a large text box to write project-specific instructions (like "feeding rules", "production backup rules"). Kept in memory per document for now (not saved in the file). Used on every question.
2. **Save script** — downloads the current conversation as a markdown file in the format of `AI_automation_demo.md`.
3. **Load script** — picks a `.md` script file; then two buttons appear: **Next question** (sends the next question, waits for the answer and the approval) and **Play all** (sends them one after another; stops on error or a refused approval). A small counter shows "3 / 7". Loading also restores the instructions found in the file.

## Script format (read and written)
```text
# <title>
<free text, ignored on replay>
**Project specific instructions:**
```<instructions>```
**User:**
```<question>```
**Assistant:** <final answer text>
---
```
Replay only uses the instructions and the `User` blocks; assistant text is informative. Tool calls are not written.

## Technical details
- `packages/ai-assistant-core/script.ts` (pure, tested): `formatScript({title, instructions, turns})` and `parseScript(md)` → `{title, instructions, questions[]}`. Tolerant parsing (extra blank lines, missing instructions, `---` separators). Tests in `tests/ai-assistant-script.test.ts`, including round-trip and parsing of the uploaded example (5 questions, instructions kept verbatim).
- `plugins/ai-assistant`:
  - Commands in `ui.json` (`instructions.edit`, `script.save`, `script.load`, `script.next`, `script.playAll`, `script.stop`) placed on `toolbar: "panel:model"`; next/playAll enabled only when a script is loaded (state source).
  - Instructions dialog declared as a form in `ui.json`; value held in a slice keyed by docId, changed only in handlers.
  - Instructions reach the LLM through `describe_model` (`projectInstructions` next to `guidelines`), and the system prompt says to always follow them; that works today without framework change.
  - Save/load use a browser download (Blob) and a hidden file input — nothing stored in the dataset.
  - Replay sends each question with `ai.ask("ai-assistant:model", text)`.
- **Framework needs** (the `ai` plugin, to be done on your side; I declare the expected shape in `src/ai.ts`):
  - `ai.getConversation(panelId): AiMessage[]` — to export user/assistant messages.
  - `ai.ask` returning a Promise resolved when the turn is finished (all tool calls approved/refused, final answer received), with `{ ok, refused? }` — needed so "Play all" waits between questions.
  - Optional: `ai.setSystemPromptExtra(panelId, text)` to inject instructions directly instead of through `describe_model`.
  Until they exist, Save and Play all are disabled with a tooltip; Next question works (user waits manually).

## Out of scope
Saving instructions in the dataset (later), editing scripts in the app.
