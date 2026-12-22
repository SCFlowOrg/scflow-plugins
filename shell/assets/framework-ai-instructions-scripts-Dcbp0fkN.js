var e=`---
id: framework/ai-instructions-scripts
title: "Assistant instructions and conversation scripts"
summary: "Optional project instructions and replayable conversation scripts for an assistant."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Assistant instructions and conversation scripts

Both \`createAssistant(ctx, options)\` and each \`assistants\` entry accept
\`instructions?: boolean\` and \`scripts?: boolean\`, defaulting to \`false\`.

\`persist?: boolean\` (default \`true\`): set \`false\` for assistants about live documents; their conversations stay in memory and start empty on each app run.
Only opted-in assistants receive the corresponding header controls. \`ai-help\`
does not opt in and keeps its existing toolbar.

\`\`\`ts
import type { AiApi, ConversationScript } from "@app/kernel/plugin-api";
const ai = ctx.useApi("ai"); // inferred AiApi
const assistant = ai?.createAssistant(ctx, {
  assistantId: "model", title: "my-plugin.model.title",
  instructions: true, scripts: true,
});
\`\`\`

**Instructions** opens a multiline editor with Save/Cancel. The committed text
is memory-only, scoped to the panel, and added to every system prompt under
\`Project specific instructions:\` with priority over generic guidelines.
\`ai.getInstructions(panelId)\` and \`ai.setInstructions(panelId, text)\` work even
if the button is hidden. The handler for \`ai/instructions.changed\` stores
\`{ panelId, text }\`; another plugin can listen to that event to persist the
text in its own document and use \`setInstructions\` when restoring it.

**Export script** saves the active conversation as Markdown using the platform
file service. **Replay script** accepts pasted Markdown or an opened \`.md\`
file. Loading restores the script instructions and starts a new conversation
without sending any request. The panel then shows **Next question** and
**Run to the end** controls, plus progress and the next question. Next question
waits for a completed answer (including tool approvals) before allowing another
step; Run to the end sends the remaining questions in order. Recorded
answers and introductory prose are never executed or sent back to the model.
Action tools still require explicit approval; playback waits for all pending
actions. After a failed tool the model receives the error and gets one new try
per question; playback goes on when a later action succeeds (for a failed read,
any later call). It stops when a second answer fails, when the model does not
recover, on a provider error, on Stop, on a message of your own and on a session
change. The panel says why; **Resume** continues with the next question.
Once the last question is answered, with its actions settled and no stop, the
playback ends by itself: the controls disappear and a note, which the model never
sees, says that the script is finished.

The pure helpers are exposed as \`ai.formatScript({ title, instructions, turns:
[{ question, answer }] })\` and \`ai.parseScript(markdown)\` (returning
\`{ title, instructions, questions }\`). The typed API also exposes
\`ai.exportScript(panelId)\` and \`ai.replayScript(panelId, markdown)\`.
\`replayScript\` only loads the script; emit \`ai/script.next\` or \`ai/script.all\`
with \`{ assistantId: panelId }\` to execute one question or all remaining questions.
The format uses an H1 title, a fenced \`**Project specific instructions:**\`
block, repeated fenced \`**User:**\` questions and \`**Assistant:**\` answers;
existing scripts with inline Assistant answers are accepted. Fences adapt to
embedded backticks; unclosed blocks are rejected.

graph-lab declares an assistant (\`graph-lab:assistant\`) with both options enabled
and depends on \`ai\` as well as \`documents\`. Its read-only \`graph_lab_current_context\`
tool reads the open graphs (nodes, links, lanes), highlighting the active one; it
never edits, while the semantic actions offered to it remain subject to approval.
`;export{e as default};