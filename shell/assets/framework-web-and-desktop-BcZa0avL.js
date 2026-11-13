var e=`---
id: framework/web-and-desktop
title: "Web and desktop differences"
summary: "What changes for a plugin between the browser build and the Tauri desktop build."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Web and desktop differences

\`ctx.getServices()\` and the \`services\` object in handlers expose \`files\`,
\`preferences\` and \`notifications\`. On the web these use browser APIs; in the
Tauri desktop app they use native dialogs, real files and native
notifications. Plugin code stays identical.
`;export{e as default};