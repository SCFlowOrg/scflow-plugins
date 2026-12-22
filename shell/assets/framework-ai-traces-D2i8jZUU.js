var e=`---
id: framework/ai-traces
title: "AI traces"
summary: "Record what an assistant received, answered and executed, replay its actions, and capture the state of a plugin."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# AI traces

An AI trace records what every assistant received, answered and executed, from a
known starting state. It is a development tool of the Framework edition: the
published app has the observation seam of \`ai\`, and no recorder. A
[conversation script](framework-ai-instructions-scripts.md) only holds the
questions and answers.

## Record

The **AI trace** menu (and the command palette) has:

| Command | Effect |
|---|---|
| Start recording | Captures the state and records from here. A **Trace** indicator shows in the top toolbar |
| New starting point | Captures the state again, after changes made by hand |
| Stop and export | Saves the trace to a local JSON file |
| Export | Saves a stopped trace whose saving was cancelled |
| Replay | Opens the **AI replay** panel |

The trace is held in memory until it is saved: a reload loses it, and the
browser asks before one. It holds data of your documents. It never holds an API
key, a session token or request headers.

## Content

A trace is a JSON file of format \`scflow.ai-trace\`, version 1.

| Field | Content |
|---|---|
| \`app\`, \`plugins\`, \`locale\`, \`providers\` | Versions of the application, the active plugins and the state providers |
| \`settings\` | Models, composed system prompt, tool definitions, offered skills, project instructions; each distinct set once |
| \`segments[]\` | One per starting point: \`start\` (one capture per provider), \`events\`, \`end\` (the state after the last action) |

Events, each with its \`assistantId\`, \`sessionId\` and time:

| \`type\` | Content |
|---|---|
| \`question\` | Text, images, whether a script sent it, the reason of a refusal |
| \`model-call\` | Tier, \`settings\` index, messages actually sent (after the history limit), answer, tool calls, duration, token usage when reported, outcome |
| \`tool-call\` | Raw and parsed arguments, steps of a batch with canonical action ids, call context, user decision, result or error, index of the failed step |
| \`incident\` | \`escalation\` to the strong model, \`retry\`, \`stop\`, \`turn-limit\` |

A failed batch is rolled back whole: \`failedStep\` names the step that failed.
Calls approved together and run as one batch share \`batch\`.

## Replay the actions

A replay runs the recorded tool calls without any model, one segment at a time:
it restores the starting point, runs the calls in order, then compares the final
state. It needs a state provider with \`restore\` for every captured state.

- In the app: **AI replay** panel, **Open a trace**, **Restore** (after a
  confirmation, it overwrites data), then **Next call** or **Run to the end**.
- On the command line, for the plugins of this repository:
  \`bun run trace:replay <trace.json> [--stop | --accept]\`. It exits with 1 when
  there is a difference.

| Recorded call | At replay |
|---|---|
| Read | Runs, as a checkpoint |
| Refused, stopped, not run or interrupted | Skipped |
| Failed | Runs; its outcome, message and failed step are compared |
| \`use_skill\`, \`read_docs\` | Skipped: they read the assistant's material |

Ids created anew are mapped from the recorded ones, in the arguments of later
calls and in the expected results and state; each replacement is listed. A UUID
inside a longer text is replaced too; another derived id is not covered.

**Accept as reference** (\`--accept\`) writes the results and final state of the
replay into the trace, once a person has checked the differences.

A trace is a test fixture when a test calls \`replayTrace\` of
\`tools/trace/replay.ts\` on it
(\`tests/fixtures/traces/\`). A fixture made from real data never goes into a
public repository.

A plugin repository holds no shell source, so it has no headless replay: record
and replay in the studio application, which starts in the Framework edition on
localhost.

## Capture the state of your plugin

A trace knows where it started only for the plugins that register a state
provider. \`ai\` and the kernel do not know their content.

\`\`\`ts
const ai = ctx.useApi("ai");
const off = ai?.registerStateProvider?.(ctx.pluginId, {
  id: "my-plugin",
  version: 1,
  capture: async () => model.toJson(),
  restore: async (state) => model.load(state),
});
\`\`\`

- \`capture\` returns JSON. The same content gives the same data, so that two
  captures can be compared.
- \`restore\` overwrites the captured data. Without it, the trace can be read, not
  replayed. The replay ignores what was already there besides the captured
  state, when the state is an object keyed by item id.
- The call is optional (\`?.\`), so that the plugin also runs on an older
  application.
- graph-lab registers one for its open graphs.
- A tool registered in \`ai\` is replayed with \`ai.runTool(name, args)\`.

Tools that watch the assistants without recording use \`ai.observe(listener)\`,
which receives the same events (\`AiTraceEvent\`) and returns its unsubscribe
function.
`;export{e as default};