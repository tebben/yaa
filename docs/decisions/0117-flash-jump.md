# 0117 Flash jump

Status: decided, 2026-12-09. Brings forward an M6 polish item at the user's request.

Context: moving focus by keys goes one step at a time (`0112-generic-keyboard-navigation.md`), and a panel or a line far away takes many presses. flash.nvim in Neovim jumps anywhere on screen: type a few letters of the target, then the label next to it. The user wanted the same across all of yaa, fast, in its look. Mockups of four label styles and three jump animations were compared; the user picked the accent pill and the glide.

Decision:
- **S, where keys are not text.** Escape first while typing, as the leader. S moves out of the git, review, issue and Jira panels, which used it, to Shift S, and joins `keyboard.editorNormalKeys`, giving up vim's substitute in normal mode.
- **The app reads the page; widgets say what the page lacks.** Text, buttons, rows and text fields come from the DOM, which every panel shares. A terminal draws on a canvas and an editor's cursor is CodeMirror's, so a panel marks such a widget with `jumpText` and returns its lines, their boxes and a jump. Rejected: clicking at a match's place in the editor, which breaks with folding, wrapping and vim modes, and a provider every panel must write.
- **Read once, search in memory.** Opening reads the screen's text and leaves measuring to the matches, each measured once and checked against what is drawn at its middle, so covered, clipped and scrolled-away text gets no label. Each key then only searches strings and moves labels.
- **Labels as flash.nvim's:** home row first, then the other rows, then capitals; none that is the letter after a match; nearest to focus first; kept from one key to the next; matches past the last label need more letters. Distance is in two dimensions, since panels sit side by side.
- **A jump lands by what it is on:** the cursor in the editor and in text fields, a selection in the terminal, and focus on a control elsewhere, without pressing it, so a jump is always safe.
- **Look:** pill A of the mockup, the window dimmed with a hole over each match so canvas text keeps its colours, and the glide then pulse. Labels show with no animation.

Consequences: a plugin whose panel draws its own text adds `jumpText` or its text is found only as far as the DOM has it. The leader menu's sequences that start with S are untouched, since they follow the leader.
