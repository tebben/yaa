# 0124 Yap's games

Status: decided, 2026-12-12. Built beside the milestones at the user's request.

Context: Yap's minigames were planned for later (`0123-yap-and-scenes.md`). The user asked for the wall-jump tower first, from a mockup that also had Drip, a cave game for the drop. Mockups showed that a game played over the panels cannot be fair to score: every window has other panels in other places. The user wanted a real game screen with the app still faintly visible, as big as the window, a menu with all-time top tens (not daily ones), sound and music that are free to use, and a menu that does not change size with what it shows.

Decision:
- **The games run in Yap's scene, over the whole window.** The arena is an element of the `mascot` scene that dims the app behind it and takes the keys with `captureKeys`, as Yap does when played. No API change. Rejected: a panel or an overlay, which the grid lays out or which dims with its own frame.
- **A fixed field, scaled by whole device pixels.** Every game plays in a field of 240 by 150 art pixels, scaled up by the largest whole number of device pixels that fits the window, so a run is the same on any screen and the pixels stay sharp. The menu is a fixed 480 by 300 pixel canvas, scaled the same way, so it never changes shape.
- **The menu and the games are pixel art on canvases**, in the plugin's art palette and Yap's 5 by 7 font, like Yap itself. Rejected: a menu built from the app's components, which did not look like Yap's.
- **Boards are all time, top ten per game, in the plugin's storage.** Each run records its score, its detail (such as the height), its date, its seed and the form it was played as. Rejected: daily boards, which the user did not want.
- **Music and sounds are made as they play with WebAudio**, from pulse, triangle and noise voices, so nothing is sampled or licensed. N and V turn them off, and the choice is kept.
- **Yap can wall slide and wall jump everywhere**, not only in the tower: at the window's sides too. The tower needs it, and it was planned anyway.

Consequences: a game is a class with `update` and draw methods behind one `Game` type, listed in the catalog, so Drip and the other games of the plan's later Yap step can follow without changes to the arena. A game lists the forms it can be played as; Drip, the second game, is the drop's alone. The hall of fame across games comes with the menu's tabs per form.
