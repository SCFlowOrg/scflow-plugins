var e=`---
id: framework/shared-packages
title: "Packages and sharing them between plugins"
summary: "Keep data and logic in packages outside plugins and share one instance between plugins."
kind: how-to
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Packages and sharing them between plugins

Keep the *model* (types, initial values) and the *logic* (pure transitions) in
a plain package under \`packages/<name>/\` — no kernel, no React. The plugin is
only the adapter layer: events, handlers, store slice, declarative UI. See
[[framework/architecture]] and \`packages/map-core\` used by
\`plugins/map-sample\`.

## Sharing a package between plugins

When plugin B depends on plugin A and both need the same package, B must not
bundle its own copy. A registers the single instance and B marks the package
as shared:

\`\`\`ts
// plugin A (owner) — setup()
ctx.providePackage("demo-greeter", greeter);
\`\`\`

\`\`\`json
// plugins/b/plugin.json
{ "shared": ["demo-greeter"] }
\`\`\`

The builder rewrites every import of \`demo-greeter\` in B's bundle — including
imports inside other bundled packages — to a lazy bridge that resolves against
A's instance at call time. \`dependsOn: ["a"]\` guarantees activation order.
Convention: shared packages export functions and types only.

Demo: \`plugins/demo-shared-a\` + \`plugins/demo-shared-b\`
(\`bun test tests/shared-packages.test.ts\`).
`;export{e as default};