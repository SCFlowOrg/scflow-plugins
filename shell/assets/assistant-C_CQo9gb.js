var e=`---
id: scflow/assistant
title: Ask the help assistant
summary: Ask the AI help assistant how to do something; it reads the documentation and the commands of the application.
kind: how-to
audience: user
locale: en
context: []
uses: []
generated: false
---
# Ask the help assistant

Press **Ctrl+Shift+H** (**Cmd+Shift+H** on a Mac) or run **Help: how do I…?** to open the help assistant in the left side bar, then ask your question in your own words.

- The assistant reads the documentation topics and the commands, panels and settings actually installed before it answers.
- It can run a command for you, but asks for your approval first.
- **Auto mode**, the lightning button beside the question box, applies every change without asking, deletions included; you can still undo them. It is off each time the application starts.
- It needs an API key and a model in Settings › AI Support. Without one, use the help topics (**F1**): [[scflow/help]].
- A **Strong model** can be added there beside the **Fast model**: the fast one answers first, and the strong one takes over for the rest of the request when the fast one fails (a short note in italics says so). The brain button beside the question box asks the strong model from the start.

Related: [[scflow/commands]].
`;export{e as default};