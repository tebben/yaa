# 0096 A shorter composer

Status: decided, 2026-12-04.

Context: in a narrow chat the composer's row squeezed its controls (issue 148). The issue proposed a status line under the composer that takes controls over as it narrows. It was built, and the user asked to shorten the row instead.

Decision:
- **Effort is in the model's button.** It shows both values, and its menu has the models, then the efforts. The efforts are one row at the bottom of the menu, in view while the models scroll, and each model is one line with its description in the tooltip: with two lines a value, Copilot's 18 models and 5 efforts filled the window. A menu, any menu, is at most 360px high. Alt E opens the menu at the effort. Supersedes the part of `0062-chat-composer-menus.md` that gave effort its own button. An agent with an effort and no model keeps the effort button.
- **The MCP and skill counts are in the context meter's tooltip.** The meter is its ring, with the percentage beside it from 80% full; the tooltip has the percentage, tokens, cost and counts. The meter also shows, empty, for loaded servers or skills before the agent reports usage.
- **Mode and permissions are icons alone in a narrow composer**, below 384px of row, with the value in the tooltip.
- **One row, no status line.** Long values are cut short.
- **Rejected: a warning colour for Bypass**, which the user did not want.

Consequences: changing the effort with the mouse takes the model's menu. In a narrow composer the mode and permissions are read by pointing at them, and a long model name cuts the effort off the button. The counts and percentage need the pointer.
