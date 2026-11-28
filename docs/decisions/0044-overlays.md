# 0044 Overlays

Status: decided, 2026-11-28.

Context: plugins could only contribute panels. Text search is a popup over the window (`docs/plan.md` M3 step 8), which the editor plugin draws because it owns Monaco; a search plugin of its own would need a second Monaco bundle or plugin services, which do not exist yet.

Decision:
- A plugin contributes **overlays** as it does panels: a manifest entry, a component in its UI module and commands that name it. The app opens one at a time, draws the dimmed backdrop and frame, catches the component's errors and gives focus back on close.
- **An open overlay owns the keyboard**, as the palette does (`0041-keybinding-scope.md`): only its own commands and the app's `overlay.close` have keys. The palette's special case became a layer, so there is one filter, not one per thing that can cover the window.
- `overlay.close` is the app's command, so a popup that failed to load or threw can still be closed.

Consequences: an overlay cannot open the palette or let an app key through; a plugin that needs one asks for an API change.
