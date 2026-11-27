var e=`---
id: framework/structuring-plugins
title: "Structuring a larger plugin"
summary: "Split a growing plugin into env.ts, bindings.ts, handlers and a thin index."
kind: how-to
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Structuring a larger plugin

Once a plugin grows beyond a handful of handlers, split its \`setup\` by
concern instead of letting \`index.tsx\` accumulate everything. The reference
layout is \`plugins/graph-lab\`:

\`\`\`text
plugins/graph-lab/src/
  model.ts                  pure model and gestures: no kernel, no React
  env.ts                    session stores + shared helpers + a \`GraphLabEnv\`
                            object passed to every module
  bindings.ts               the whole \`ctx.ui.define\` (values, tables,
                            graph nodes/edges/lanes)
  handlers/
    documents.ts            the document type: create, load, save, undo
    graph.ts                moves, text edits, fit
    edit.ts                 selection, properties, creation, deletion
    lanes.ts                swimlane move, resize, groups
    tables.ts               the nodes, edges and lanes tables
  actions.ts                semantic actions, found by id or by name
  assistant.ts              the declared assistant and its read tool
  index.tsx                 thin orchestrator: \`ctx.ui.load\`, module wiring,
                            dispose
\`\`\`

Why this shape:

- **\`model.ts\`** holds everything testable without a shell: plain data and
  the changes made to it. \`bun test\` covers it without booting the app. Move it
  to \`packages/<name>\` when several plugins need it.
- **\`env.ts\`** is the single place that owns session state (in-memory stores
  that must never be persisted) and the helpers several handlers share, so
  handlers never import each other.
- **\`bindings.ts\`** keeps all reactive UI wiring together — when a \`ui.json\`
  reference breaks, there is exactly one file to check.
- **\`handlers/<domain>.ts\`** groups \`ctx.registerHandler\` calls by business
  domain. Each module receives the \`env\` object and registers its own
  handlers; adding a feature means adding one file, not editing a monolith.
- **\`index.tsx\`** stays an orchestrator you can read in one screen: what the
  plugin declares, in what order, and nothing else.

A small plugin does not need this: start with a single \`index.tsx\`, and split
out \`handlers/\` first when it grows, then \`env.ts\`/\`bindings.ts\`, and finally
extract a \`packages/<name>\` core when the logic becomes worth testing on its
own.
`;export{e as default};