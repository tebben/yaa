# Changelog

## 0.1.0 (2026-11-29)


### ⚠ BREAKING CHANGES

* views ask core about their worktrees, without a plugin backend between ([#57](https://github.com/tebben/yaa/issues/57))
* one set of list keys for every view, and keys for the git panel ([#56](https://github.com/tebben/yaa/issues/56))
* a panel command's keys default to its focused panel
* the open palette owns the keyboard

### Features

* a leader menu of key sequences, with a configurable leader key ([#62](https://github.com/tebben/yaa/issues/62)) ([bd85d2a](https://github.com/tebben/yaa/commit/bd85d2a09881e954199f4cf6857a72ca23a1850f))
* a panel command's keys default to its focused panel ([bc7aaa9](https://github.com/tebben/yaa/commit/bc7aaa95155b5396093c76041ba453fa4c3f0638))
* a text search popup over the worktree ([#53](https://github.com/tebben/yaa/issues/53)) ([d415dfa](https://github.com/tebben/yaa/commit/d415dfab39a8a433707efb07ad4a4635f5e9a538))
* add Git panel and diff editor ([5413b89](https://github.com/tebben/yaa/commit/5413b89478e3c076910bdf0e04b527a8ad3fc65c))
* add Git panel and diff editor ([7dab81c](https://github.com/tebben/yaa/commit/7dab81cc6af6a84dc3a65052a20e37f19354fa04))
* add Markdown read view ([e03d70b](https://github.com/tebben/yaa/commit/e03d70b88a83373b56c5ccd9328daed9f18fc725))
* agent providers, with Claude Code and the fake agent as plugins ([#33](https://github.com/tebben/yaa/issues/33)) ([7b2fb4d](https://github.com/tebben/yaa/commit/7b2fb4d1f075fc7dc3ae2a941cf46f61331a9a60))
* an Agents settings page, with each agent's state and models ([#52](https://github.com/tebben/yaa/issues/52)) ([a0596c7](https://github.com/tebben/yaa/commit/a0596c773ed67dbecb3c6368f7c403caf2c75e90))
* app-level settings and keybinding files, read and watched by core ([#11](https://github.com/tebben/yaa/issues/11)) ([adf6ccc](https://github.com/tebben/yaa/commit/adf6ccc6793bd57a4cb1d5ecc724ba457b44fdb9))
* bundle the Nerd Font symbols for prompt icons ([#36](https://github.com/tebben/yaa/issues/36)) ([1092550](https://github.com/tebben/yaa/commit/109255000792022d83a29f3d4355b768f7ee3764))
* chat panel, as a plugin with the agent API for panels ([#35](https://github.com/tebben/yaa/issues/35)) ([194f1b5](https://github.com/tebben/yaa/commit/194f1b5bc6f1c708b63888b57614ebdf82b41020))
* commands, keybindings with when contexts, and the command palette ([#14](https://github.com/tebben/yaa/issues/14)) ([c917962](https://github.com/tebben/yaa/commit/c9179629be8533e1aa61db4f5613d32cbeb107fb))
* contracts, plugin API and storage for MCP and skill toggles ([#44](https://github.com/tebben/yaa/issues/44)) ([88b7025](https://github.com/tebben/yaa/commit/88b70256f80c8d9bd2647d329e53d36d73f5acf6))
* Copilot CLI provider, with sign-in from ACP's auth_required ([#40](https://github.com/tebben/yaa/issues/40)) ([d05edc2](https://github.com/tebben/yaa/commit/d05edc28052bb4a6e30d332174d924f414861cc5))
* database with migrations, event log and log files ([#9](https://github.com/tebben/yaa/issues/9)) ([2cb2498](https://github.com/tebben/yaa/commit/2cb2498da273e333aa3cdd5344bdc88624e0db94))
* debug panel, with the logs filtered by level, source and worktree ([#43](https://github.com/tebben/yaa/issues/43)) ([3876a22](https://github.com/tebben/yaa/commit/3876a229abe6d0eeaacbf9f5b5edccb074f7fbd9))
* derived worktree state with badges and a key to the next one needing attention ([#29](https://github.com/tebben/yaa/issues/29)) ([a384ab2](https://github.com/tebben/yaa/commit/a384ab274d62f246b77ea3544526b3e481770e08))
* editor, with Monaco, tabs, saving and quick open ([#31](https://github.com/tebben/yaa/issues/31)) ([36c59b5](https://github.com/tebben/yaa/commit/36c59b5de9423a249b014891517fdba77a6375f1))
* **editor:** highlight with the TextMate grammars chat uses ([#66](https://github.com/tebben/yaa/issues/66)) ([c8a23de](https://github.com/tebben/yaa/commit/c8a23debb10e5f6835dd70ef81a39fb4a9e56ee3))
* **editor:** tabs that page or wrap, and Shift H and L between files ([#68](https://github.com/tebben/yaa/issues/68)) ([25aab07](https://github.com/tebben/yaa/commit/25aab077c6f28353171d94e601d3d7ddc460d845))
* fake ACP agent streaming a turn; focus fixes ([#19](https://github.com/tebben/yaa/issues/19)) ([275e8f7](https://github.com/tebben/yaa/commit/275e8f750362b53bdc9791899e303e741bf7e358))
* files panel, with the plugin API for worktrees ([#30](https://github.com/tebben/yaa/issues/30)) ([9651f32](https://github.com/tebben/yaa/commit/9651f32fde5c5e6a219316b06115657bb35520e7))
* **git:** redesign the git panel ([#65](https://github.com/tebben/yaa/issues/65)) ([304cf36](https://github.com/tebben/yaa/commit/304cf364697c1ba4ba65c3cf2a39a81397b1d9a8))
* insert and normal modes in the terminal, and the leader in vim's normal mode ([#63](https://github.com/tebben/yaa/issues/63)) ([16fb83b](https://github.com/tebben/yaa/commit/16fb83b9dd9bd9f4015ed7b3bd96c66156e0359c))
* keyboard focus across the shell regions; quieter panel headers ([#15](https://github.com/tebben/yaa/issues/15)) ([473b69c](https://github.com/tebben/yaa/commit/473b69ce279b8ac3d730339fd21d6119a7d859fd))
* left menu header with the hide button and the name ([#17](https://github.com/tebben/yaa/issues/17)) ([cb18d60](https://github.com/tebben/yaa/commit/cb18d6014f0897cfcac7e28748b199bf6ae038fa))
* Linux packages and releases from GitHub Actions ([#69](https://github.com/tebben/yaa/issues/69)) ([e042996](https://github.com/tebben/yaa/commit/e042996ba9eca7ac9d35b19072b7b979f2622af7))
* one set of list keys for every view, and keys for the git panel ([#56](https://github.com/tebben/yaa/issues/56)) ([36f3f2d](https://github.com/tebben/yaa/commit/36f3f2d78bdb3d48df35ae34fb75a84f95824a6d))
* panel bar in the header, full-screen panels, parked text fields ([#39](https://github.com/tebben/yaa/issues/39)) ([c456ab4](https://github.com/tebben/yaa/commit/c456ab427e998132d18550745ad96bb60986eafd))
* permission modes per worktree, shown in the chat header ([#41](https://github.com/tebben/yaa/issues/41)) ([61126cf](https://github.com/tebben/yaa/commit/61126cffb2ce234570ff15dc4833811df29f1dff))
* plugin host, manifest, plugin-api, plugin build and the hello plugin ([#18](https://github.com/tebben/yaa/issues/18)) ([de43755](https://github.com/tebben/yaa/commit/de43755a63afcc1985118c29082eb3c9baae4b71))
* session restore, with stored chats that resume their agent on demand ([#37](https://github.com/tebben/yaa/issues/37)) ([03efed5](https://github.com/tebben/yaa/commit/03efed57c106e36d8f57e88a38e6dfd14dc6e112))
* settings screen, with settings that core and plugins declare ([#42](https://github.com/tebben/yaa/issues/42)) ([fd948c3](https://github.com/tebben/yaa/commit/fd948c31a6a0123b3c706ce214b2e667422fda79))
* settled worktrees, which keep their folder, branch and chats ([#38](https://github.com/tebben/yaa/issues/38)) ([8f7d0f3](https://github.com/tebben/yaa/commit/8f7d0f3643e75c780a30dc1303b63b02d5b39d14))
* setup, teardown and sign-in in the terminal ([#59](https://github.com/tebben/yaa/issues/59)) ([a904521](https://github.com/tebben/yaa/commit/a904521cb61ff306ba69ec5196f7f210598c5291))
* shell and dock grid with the layout saved in core ([#13](https://github.com/tebben/yaa/issues/13)) ([a534c03](https://github.com/tebben/yaa/commit/a534c035a1da30264578f25189a14b658c664fae))
* smoke test with launch and palette open times (M1 exit check) ([#20](https://github.com/tebben/yaa/issues/20)) ([84bed17](https://github.com/tebben/yaa/commit/84bed17edf14c2e1ac3b7dd8079494edab4f0542))
* terminal, with PTYs in core and xterm.js in a plugin ([#34](https://github.com/tebben/yaa/issues/34)) ([06b74ab](https://github.com/tebben/yaa/commit/06b74abfff8cce7a3f68bdbddd4eb40cb7fc1bdc))
* the open palette owns the keyboard ([8d6c491](https://github.com/tebben/yaa/commit/8d6c49184645aa93e14092988ca5d0c246968454))
* tokens and theming, bundled Geist fonts and the first ui primitives ([#12](https://github.com/tebben/yaa/issues/12)) ([8aaeacb](https://github.com/tebben/yaa/commit/8aaeacb9194dfdc9e013ada580f4fdeaf3a021f3))
* UI redesign: own dark theme, panel spacing, full-width header, rail card, key caps ([#22](https://github.com/tebben/yaa/issues/22)) ([1154d9f](https://github.com/tebben/yaa/commit/1154d9f3d3ff1df478850078330752047417fbc3))
* update yaa from its GitHub releases ([#70](https://github.com/tebben/yaa/issues/70)) ([4d9bc82](https://github.com/tebben/yaa/commit/4d9bc8212e45db873909dd65272a029859da7def))
* vim keys in the editor, and / stays with the focused panel ([#32](https://github.com/tebben/yaa/issues/32)) ([4de5cec](https://github.com/tebben/yaa/commit/4de5cec1354bfb6f74cf7b7c350cef0a1f5398fb))
* worktree setup and teardown steps from .yaa/worktree.json ([#27](https://github.com/tebben/yaa/issues/27)) ([3a258d0](https://github.com/tebben/yaa/commit/3a258d0644f20c67c7da9bfce661918ca3487057))
* worktrees: create, switch, finish, per-worktree layouts; branch-graph project tree ([#26](https://github.com/tebben/yaa/issues/26)) ([cb5f96d](https://github.com/tebben/yaa/commit/cb5f96db91faecafc2cf2b9339547efd437f7a27))


### Bug Fixes

* a view's own keys come first, and the editor gets the keys the app does not keep ([#55](https://github.com/tebben/yaa/issues/55)) ([0468ab7](https://github.com/tebben/yaa/commit/0468ab7eefdca51b36e853e4dfe2265d63320f45))
* focus edge only after keyboard moves; lighter panel content; clearer rail ([#23](https://github.com/tebben/yaa/issues/23)) ([c0c3ccc](https://github.com/tebben/yaa/commit/c0c3cccb2077a9a04bd99f0b724b88967a0005ca))
* hide the header name while the menu is closed, and describe yaa in the README ([#67](https://github.com/tebben/yaa/issues/67)) ([914a4cd](https://github.com/tebben/yaa/commit/914a4cde3d8c10a5331b614b318fab5063cc3ed0))
* keep git's hook variables out of the pre-push checks ([#48](https://github.com/tebben/yaa/issues/48)) ([57e5343](https://github.com/tebben/yaa/commit/57e534339d68f07f751a4cbe2a024718d1f3eb17))
* lighter grid behind the panels; panel colours restored ([#24](https://github.com/tebben/yaa/issues/24)) ([ee464b3](https://github.com/tebben/yaa/commit/ee464b3cbd4cd35cd78edd79d88ba4aeed634969))
* make smoke clicks target visible elements ([95bf4cf](https://github.com/tebben/yaa/commit/95bf4cf308c78d7b4ecfd6b07ec29c8e481724b0))
* offer an agent's repeated config value once ([#49](https://github.com/tebben/yaa/issues/49)) ([8ebf2da](https://github.com/tebben/yaa/commit/8ebf2da85d0f8232011e7f9c16e6df9985e21b6a))
* one Escape leaves the terminal's insert mode ([#64](https://github.com/tebben/yaa/issues/64)) ([79088f0](https://github.com/tebben/yaa/commit/79088f0792b07c043965d11f27d44a45046c2d75))
* show the command palette, rail tooltips beside the rail ([#16](https://github.com/tebben/yaa/issues/16)) ([b50cedf](https://github.com/tebben/yaa/commit/b50cedf5cf368de161f7e302404c8430c7df6c3b))
* stop a task command that has only just started ([#60](https://github.com/tebben/yaa/issues/60)) ([4d7a460](https://github.com/tebben/yaa/commit/4d7a46099199f088ca30e35e0bb04f9c8468046a))


### Performance Improvements

* start an agent while its MCP servers and skills are discovered ([#50](https://github.com/tebben/yaa/issues/50)) ([154946c](https://github.com/tebben/yaa/commit/154946ca16bb533a71a6178268dd281b003269da))


### Code Refactoring

* views ask core about their worktrees, without a plugin backend between ([#57](https://github.com/tebben/yaa/issues/57)) ([8ca6131](https://github.com/tebben/yaa/commit/8ca61313168da4c1fb830b761b8e4d5baff21926))
