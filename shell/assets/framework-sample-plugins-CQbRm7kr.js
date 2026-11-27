var e=`---
id: framework/sample-plugins
title: "Sample plugins"
summary: "The sample plugins of the repository and what each one shows."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Sample plugins

The app ships with a few ready-to-install examples. Paste one of these URLs into
the Plugins panel and click **Add**:

Every sample is written in TypeScript and bundled with
\`bun run plugin:build <name>\`; the sources live in \`plugins/<name>/\`.

| URL | What it demonstrates |
| --- | --- |
| \`/plugins/clock/index.js\` | The smallest plugin: slice, status bar contribution, JSON resource loading. |
| \`/plugins/graph-lab/index.js\` | A graph editor to try the graph features by hand: a document type with undo/redo, graph with lanes and notes, tables, property forms, flow layout, semantic actions, an AI assistant with a skill, declarative \`ui.json\`. |
| \`/plugins/demo-shared-a/index.js\` + \`/plugins/demo-shared-b/index.js\` | A package bundled once by the owner plugin and reused by the dependent one (also the sample of a plugin dependency). |
`;export{e as default};