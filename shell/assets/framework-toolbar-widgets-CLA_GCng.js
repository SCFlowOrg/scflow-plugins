var e=`---
id: framework/toolbar-widgets
title: "Toolbar widgets"
summary: "Place an input, rather than a button, in a toolbar and bind it to a value."
kind: how-to
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Toolbar widgets

A placement may render an input instead of a button. It reads its value from a
source and emits an event on validation — the store is still only written by a
handler.

\`\`\`ts
ctx.place({
  id: "title",
  toolbar: "view:notes:editor",
  order: 5,
  widget: {
    valueType: "text",
    label: ctx.i18n.key("widget.title"),
    width: "w-48",
    event: "notes/document.rename",     // payload: { value, context }
    value: valueFrom(slice, (state, context) => targetDoc(context, state)?.title ?? ""),
    // commitOn: "change" to emit on every keystroke; default is Enter / blur
    // (number spinner steps are emitted at once in both modes)
  },
});
\`\`\`
`;export{e as default};