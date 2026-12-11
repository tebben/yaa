# 0122 Inline chips in the chat's prompt

Status: decided, 2026-12-11. Issue #343.

Context: accepting `@file` or `@issue` took the mention out of the text and put the attachment in a bar above the prompt, as were pasted images and picked files. Where the user had referred to a file or issue was lost, so a prompt such as "compare this with that" lost its meaning.

Decision:
- **The prompt is a CodeMirror 6 editor in the chat plugin,** as the code editor is (`0030-editor-codemirror.md`), bundled again into the chat's UI module, with `@codemirror/view` at the editor's exact version. Each attachment is an atomic widget: the arrows step over it, Backspace and Delete take it whole, and undo and redo bring it back with its data (the chip's data lives in a state field, restored by inverted effects).
- **A prompt keeps its shape `text` and `attachments`.** The text holds U+FFFC, the object replacement character, where each attachment sits, in their order (`packages/contracts/prompt-parts.ts`). Attachments past the last mark follow the text, so prompts that plugins and core write without marks need no change. Drafts, the queue, the prompt event and the transcript all carry the marks; core turns them into ACP content blocks in reading order.
- **A mark that arrives without its chip is dropped,** as in text pasted from elsewhere, so every mark in a prompt is an attachment. Copying a part of a prompt puts its text with the chips' names on the clipboard, and the chips themselves under a type of yaa's own, which a paste into a prompt reads back.
- **Editable content can be parked when it opts in** (`PARKABLE_CONTENT` in `@yaa/ui/focus`): Escape parks the prompt as it did the text area, input is refused while parked, and the editor makes itself read-only. The code editor does not opt in.

Rejected: a list of text and attachment parts in place of `text` and `attachments`, which changes every caller of `agents.prompt` and the stored events for no gain over a mark. Also rejected: private-use characters as chip ids, which clash with icon fonts in pasted text.

Consequences: the chat's UI module carries a copy of CodeMirror. Dragging selected text that holds a chip inside the prompt moves the text but drops the chip.
