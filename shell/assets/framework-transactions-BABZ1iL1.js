var e=`---
id: framework/transactions
title: "Transactions and events"
summary: "Primary events, the two-phase transaction commit, and why undo and redo belong to the plugin."
kind: explanation
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Transactions and events

A **primary** event is one that carries an origin: \`{ origin: "ui" }\` for a user
action (later, \`"macro"\`). The bus opens a *transaction* on a primary event and
keeps it open for every event that cascades from it, including \`async\` handlers.

While a transaction is open:

- store writes are buffered — handlers see them via \`slice.get()\`, but no
  component re-renders yet;
- on success everything is published in one refresh;
- on failure everything is dropped, so the UI never shows a partial state.

Always pass \`{ origin: "ui" }\` when you emit from your own UI:

\`\`\`js
onClick: () => ctx.emit("notes/document.select", { docId }, { origin: "ui" }),
\`\`\`

Commands, menus, toolbars and shell buttons already emit with a \`"ui"\` origin.

Some work can only run after the change it completes is committed, such as an
automatic layout that needs the rendered graph. Emit it with \`{ origin: "ui",
followUp: true }\`: it still runs in its own transaction (\`info.followUp\` is
true), and \`documents\` merges it into the undo step of the transaction just
before it, so one undo reverts both. It keeps its own step when that transaction
recorded nothing on the same document, or was an undo or a redo.

Subscribe to the boundaries to snapshot and restore your own model:

\`\`\`js
ctx.onTransaction({
  onBegin: (info) => { /* snapshot your model */ },
  onPrepareCommit: async (info) => { /* phase 1: persist, throw to veto */ },
  onCommit: (info) => { /* writes are published: record undo, etc. */ },
  onRollback: (info, error) => { /* writes were dropped: restore */ },
});
\`\`\`

## Lifecycle and two-phase commit

\`\`\`text
primary event
  -> onBegin          may be async: the event is dispatched once all resolve
  -> handlers         cascades and async handlers are awaited
  -> onPrepareCommit  may be async (database, file…); throw/reject to veto
  -> onCommit | onRollback   synchronous; store published or dropped
\`\`\`

\`onPrepareCommit\` is phase 1: flush your I/O there. If any participant
rejects, the whole transaction rolls back and **every** participant gets
\`onRollback\`, including those that already prepared — undo your I/O there.
Store writes are dropped by the kernel, but a model kept outside the store
(graph-lab keeps its graphs in memory) must be restored by the plugin.

Transactions never nest. A primary event emitted while a transaction is open
(a user click during an async save) is queued and runs in its own, fresh
transaction once the current one has settled. Emitting \`{ origin: "ui" }\` from
a handler is therefore discouraged: it will not join the current work.
\`kernel.transactions.waitSettled()\` waits for the queue too.

A handler can also fail the current transaction explicitly with
\`tx.fail(error)\` from its context, or simply throw.

The kernel emits \`transaction/started\`, \`transaction/committed\` and
\`transaction/failed\`; the Events panel shows the transaction id per event.

## Undo / redo belongs to the plugin

The kernel has no undo stack. A transaction is the natural atom for one, so a
plugin records history in \`onCommit\`. For documents, the \`documents\` plugin does
it: a document type gives \`snapshot\` and \`restore\` (or a \`history\` of its own,
see [[framework/documents-plugin]]) and gets undo / redo, one step per committed
transaction.
`;export{e as default};