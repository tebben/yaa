# 0062 The chat's options are menus on the composer

Status: decided, 2026-11-29. Named provider modes, chat switching and the separate effort button when a model is present are superseded by `0075-default-permission-mode.md`, `0077-chat-picker-header-and-agent-icons.md` and `0096-a-shorter-composer.md`, respectively.

Context: the chat panel redesign (M3 step 16) follows a mockup the user approved. Choosing a model, effort or mode opened the command palette, which is far from the button that shows the choice, and a header line repeated what the buttons show. The agents say more about a value than its name: Claude Code describes each model, Copilot CLI adds a cost multiplier (`_meta.copilotUsage`, `15x`).

Decision:
- **Menus, not the palette.** The permissions, mode, model and effort buttons each open a menu from themselves, as Copilot in VS Code does. Alt M, Alt E and Alt P open them from the panel; Escape and a pick close one and return focus to the prompt. `Menu` in `packages/ui` is the primitive, over Bits UI's dropdown menu, with J, K, Ctrl N and Ctrl P as arrow keys. Supersedes the part of `0034-chat-plugin.md` that sent these pickers to the palette; the palette still lists chats.
- **No header line.** What it showed is on the composer's buttons, and the panel header names the agent. The permission mode is shown as the agent names it, not as the worktree's yaa mode (`0038-permission-modes.md`); the worktree's mode is still set from the palette. Rejected: keeping the line, which repeated the buttons.
- **Permissions get a button.** Copilot CLI keeps allow-all in its own option, which had no picker in the chat. It joins the others, with a leader key and no Alt key.
- **Descriptions and notes travel in the config event.** A choice may carry `description` and `detail`; core reads the description as ACP gives it and the detail from Copilot CLI's `_meta.copilotUsage`. Core knowing one vendor's `_meta` key is a shortcut: a provider hook that maps `_meta` is the right home once a second vendor needs one.
- **Effort follows the model, which already held.** Verified against both agents on 2026-11-29: Copilot CLI offers no effort for Haiku 4.5, none to `none` for two GPT models and `low, high, max` for Kimi K3, each with its own default; Claude Code offers `default` and the model's levels, and does not say what `default` resolves to.

Consequences: the model and effort menus show more as agents report more. The cost multiplier is Copilot's number and may not match the credits a plan is billed.
