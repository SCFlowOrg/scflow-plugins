var e=`---
id: framework/graph-dump
title: "Graph dump"
summary: "Export what any graph shows as JSON (scflow.graph), validate a dump and replay it, for debugging and fixtures."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Graph dump

A dump is a plain JSON picture of the graph an open tab shows. It is taken from
the rendered graph, so it does not depend on the plugin that owns the data: any
graph can be exported, attached to a bug report, kept as a test fixture or
replayed in a pure graph document. See [[framework/graphs]] for the elements
and [[framework/graph-views]] for \`ctx.graphs\`.

## Commands

The built-in \`graph-dump\` plugin adds two palette-only commands (no button, no
menu), valid for the graph of the active tab:

- **Graph: export as JSON file** (\`graph-dump/export\`) opens the save dialog;
- **Graph: copy as JSON** (\`graph-dump/copy\`) copies the text;
- **Graph: open in graph-lab** (\`graph-dump/open\`) opens the dump as a
  \`graph-lab\` document (the plugin must be installed). \`graph-lab\` also opens a
  dump file through the normal Open command.

A plugin that renders graphs needs nothing to benefit from them. Both events
accept \`{ tabId }\` to target another tab.

## API

\`\`\`ts
const dump = ctx.graphs.dump();                  // active tab; { tabId } for another
const text = ctx.graphs.formatDump(dump!);       // indented JSON, trailing newline
const result = ctx.graphs.parseDump(text);       // string or parsed value; never throws
if (result.ok) use(result.dump, result.warnings);
else report(result.errors);
\`\`\`

\`dump\` returns \`null\` when no graph is mounted in the tab. The shell never
loads a dump: it owns no state. A plugin parses it and decides what to store
(the \`graph-lab\` sample plugin turns one into a document).

## Format

\`\`\`json
{
  "format": "scflow.graph",
  "version": 1,
  "nodes": [{ "id": "a", "label": "A", "position": { "x": 40, "y": 80 }, "shape": "diamond" }],
  "edges": [{ "id": "a>b", "source": "a", "target": "b", "routing": "taxi" }],
  "lanes": [{ "id": "todo", "title": "To do", "x": 0, "y": 0, "width": 320, "height": 480 }],
  "laneOrientation": "vertical",
  "annotations": [{ "id": "n1", "text": "**note**", "target": { "type": "node", "id": "a" }, "offset": { "x": 0, "y": -40 } }],
  "legend": { "sections": [{ "id": "s", "title": "Legend", "items": [{ "id": "i", "label": "Task", "kind": "node" }] }] }
}
\`\`\`

- Nodes, edges, lanes and annotations carry the fields of the \`Graph\`
  contract. Every id is mandatory and unique per kind. An edge without id gets
  \`source>target\` (\`#2\`, \`#3\` for duplicates), so a dump is stable and diffable.
- \`position\` is absolute, the node centre as rendered (\`x\`/\`y\` are folded
  into it). Measured sizes are never stored: a declared \`width\`/\`height\` is kept,
  an automatic size stays automatic.
- The legend is resolved: value sources are read and every text is already
  translated, so the dump does not need the owner's message catalogue.
- Viewport and legend visibility are view state, not part of the dump.

## Parsing rules

\`parseDump\` rejects (\`ok: false\`, one message per problem with its location):
invalid JSON, another \`format\`, a \`version\` newer than supported, a missing or
duplicate id, an edge without \`source\`/\`target\`, a lane without geometry and
an annotation without \`text\` or \`offset\`.

It accepts with a warning and drops the offending part: a known field of the
wrong type or with an unknown enum value, and an edge pointing to an unknown
node. Unknown parent or lane ids are reported but kept, because the graph
ignores them at render time. Unknown fields survive a parse/format round trip.
`;export{e as default};