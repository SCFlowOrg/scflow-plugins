# Model assistant: extra instructions, save and replay scripts

## Answer: almost everything belongs in the framework
None of the three features depends on MCL or SCFLOW. They work the same for any assistant (Help, Model, future ones). So the framework's `ai` plugin should own them, and every assistant gets them for free. The ai-assistant plugin keeps only what is specific to models.

## Split

```text
framework (ai plugin)                        ai-assistant plugin
---------------------------------------      ---------------------------------
Instructions button + editor dialog          turn the option on for "model"
extra instructions added to system prompt    (nothing else)
Save script  -> markdown download            optional: title = document name
Load script  -> parse markdown               
Next question / Play all / Stop + "3 / 7"    
wait for end of turn (approvals included)    
stop Play all on refused approval / error    
script format: format + parse (tested)       
hook to store instructions elsewhere later   later: store them in the dataset
```

## Framework work (for you, in scflow-app-framework)
1. **Assistant options**: `createAssistant(ctx, { ..., instructions: true, scripts: true })` (and the same keys in `ui.json` `assistants`). Adds the buttons to the panel header.
2. **Extra instructions**: per assistant, kept in memory; appended to the system prompt under "Project specific instructions" on every request. API: `ai.getInstructions(panelId)`, `ai.setInstructions(panelId, text)`, event `ai/instructions.changed` — so a plugin can later save them in the dataset and restore them on document open.
3. **Script format** (pure module + tests), matching `AI_automation_demo.md`: title, free text, `**Project specific instructions:**` fenced block, then `**User:**` fenced question / `**Assistant:**` final text / `---`. Parser tolerant (blank lines, no instructions, no assistant text). Tool calls not written.
4. **Save**: conversation → markdown, browser download (native save dialog in the desktop app).
5. **Load and replay**: file picker; loading restores the instructions and queues the questions. **Next question** sends one; **Play all** sends them in turn, waiting until the turn is finished (all action tools approved or refused, final answer received). Stops on refusal, error, or **Stop**. Counter "n / total".
6. **APIs other plugins may use**: `ai.getConversation(panelId)`, `ai.ask(panelId, text): Promise<{ ok, refused? }>`, `ai.loadScript(panelId, markdown)`.

## Plugin work (here, after the framework sync)
- `plugins/ai-assistant/src/index.tsx`: pass `instructions: true, scripts: true`; update `src/ai.ts` with the new API shape; system prompt says project instructions override generic guidelines when they conflict.
- Test: replaying the 5 questions of the example only needs the framework; on our side, one test that the system prompt mentions project instructions.

## Out of scope
Saving instructions in the dataset (later, via `ai/instructions.changed`), editing scripts in the app.
