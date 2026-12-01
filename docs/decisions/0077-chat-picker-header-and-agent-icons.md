# 0077 Chat agent picker, header actions and provider icons

Status: decided, 2026-11-30.

Context: the new-chat provider list rendered plain stacked buttons with no keyboard navigation, the chat header showed both a chat title chevron and a separate agent name next to an always-visible `+` button, and switching chats still opened the command palette rather than a menu like the composer's pickers.

Decision:
- **Menu-styled new-chat picker.** Starting a chat renders a centred `overlay` card in the chat panel with `Menu`-style selectable rows (agent icon, name, subtitle and mono version or sign-in cue), `j`/`k` and arrow navigation via `panel.list`, `Enter` to activate and `Escape` to return to the active chat when one exists.
- **Chat history is a `Menu`.** Supersedes the part of `docs/decisions/0062-chat-composer-menus.md` that kept chat switching in the command palette. Switching chats (`Alt+H`, `Space ,`, `Space a s`) opens a `Menu` from a Lucide `History` icon button in the header, listing chats with each chat's agent icon, agent name and status.
- **Quiet chat header.** The active agent's official icon replaces the generic chat icon (with the agent name as its tooltip), removing the redundant agent-name label. Both the `History` and `+` buttons hide until the header is hovered, focused or its menu is open, matching the dock's header actions.
- **Provider icons in manifests.** Providers declare an optional `icon` SVG file in `plugin.json`, rendered as a monochrome mask through `Icon` (fallback: Lucide `Bot`), following `docs/decisions/0021-plugin-host-lifecycle-and-panel-icons.md`.

Consequences: every chat picker (permissions, mode, model, effort, history and new chat) shares one visual language and keyboard model, and third-party provider plugins can ship their own icons without touching the chat plugin.
