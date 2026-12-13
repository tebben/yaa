# 0135 yaa links: where a notification's click goes, and the yaa-open:// scheme

Status: decided, 2026-12-13. Builds on `0126-os-notifications.md`.

Context: M6 promises a URL scheme handler. `yaa://` already serves the app's own pages and plugins' files, so it cannot double as a link into the app. What the user wants from links is notifications whose click opens what needs attention: a worktree, a workflow run, and later a bot or another plugin's item.

Decision:
- **One link form,** without a scheme inside yaa: `worktree/<id>` with an optional `/<panel>`, `project/<id>`, and `section/<section>/<path>` for a plugin's section, which gets the path. `contracts/links` parses and writes them.
- **Every notification carries a link** that its click opens, through one router in the window. A worktree's opens the worktree; a workflow's Notify step opens its run's page (`section/workflows/run/<id>`).
- **Plugins post notifications** (`notifications.post` in the plugin API) with a title, a body, a link and a key: one per key of a plugin shows at a time, under the From plugins event's switch and sound. A section handles links to it through `links.watch`.
- **The OS scheme is `yaa-open://`**, wrapping the same link, as in `yaa-open://worktree/<id>`. The packages declare it in their `.desktop` file; the running app gets it through the single-instance lock, or at start, and opens it once the window has connected. A link only shows something; it never changes anything.

Rejected: `yaa://` for links, which already serves pages; actions in links (start a run, merge), since a link from outside yaa must not change anything; a separate route per plugin kind, where a section and a path cover bots and other plugin items.

Consequences: on Linux a click reaches yaa only when the notification server sends it. dunst does by default for its context menu only; `mouse_left_click = do_action, close_current` in `dunstrc` makes a left click open the link. Dev mode never registers the scheme.
