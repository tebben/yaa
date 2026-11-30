# 0070 Panels across views: one element per kind, moved with moveBefore

Status: decided, 2026-11-30. Spike, branch `spike/panel-views` (`spikes/panel-views/probe.cjs`).

Question: when a worktree shows another view, can a panel keep its state, though dockview rebuilds its grid from the view's layout?

Tried: Electron 45.5.0 (Chromium 156) under Xvfb, reading a scrolled element's `scrollTop` after each way of moving its ancestor.

| Move | Scroll kept |
| --- | --- |
| `remove` then `append`, or `append` alone | no |
| `moveBefore` to another connected element | yes |
| `moveBefore` into a `visibility: hidden` element and back | yes |
| `append` into a `visibility: hidden` element and back | no |
| `moveBefore` into a `display: none` element and back | no |
| An ancestor set to `display: none` and shown again | yes |

The spike did not try Monaco or xterm. The build checked in the app that the editor keeps its element and scroll position and the terminal its size and last lines across views; the chat's virtualized list is unverified.

Decision:
- A worktree's dock owns one element per panel kind, mounted when the kind first shows and kept while it is in a view. dockview's content renderer is only a place to put it.
- The element moves only with `moveBefore`, between that place and a hidden parking element, so a parked panel keeps its component, DOM and scroll positions. While parked it keeps the size it had: taking the grid's size instead reflowed the terminal twice for each switch and lost its last lines.
- Tabs behind others keep dockview's default renderer, which takes their place out of the document, as before.
- A panel's element is removed when the user closes it and no view of the project has its kind. A change made from another worktree only parks it, so that never discards unsaved text there.

Consequences: switching views mounts nothing that has been mounted before. Parked panels keep their subscriptions; their commands cannot run while they are not in the view.
