var e=`---
id: scflow/undo
title: Undo and redo
summary: Undo and redo the changes made to the open document with the keyboard or the commands.
kind: how-to
audience: user
locale: en
context: []
uses: []
generated: false
---
# Undo and redo

Changes are kept per document, so undo and redo act on the document you are working in.

- **Undo**: **Ctrl+Z** (**Cmd+Z** on a Mac).
- **Redo**: **Ctrl+Shift+Z** (**Cmd+Shift+Z** on a Mac).
- Both are also available by name in the command palette: [[scflow/commands]].
- One edit made in the [[scflow/properties]] panel, or one gesture in a view, is one undo step. A command that changes several things at once is undone in one step too.
- With the automatic flow layout on, one undo removes a change together with the layout it triggered. A layout you run yourself is a step of its own.

Related: [[scflow/documents]].
`;export{e as default};