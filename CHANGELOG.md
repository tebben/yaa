# Changelog

## [0.2.0](https://github.com/tebben/yaa/compare/v0.1.0...v0.2.0) (2026-12-08)


### Features

* a default permission setting, and "Bypass" in the composer ([#93](https://github.com/tebben/yaa/issues/93)) ([abe9916](https://github.com/tebben/yaa/commit/abe99166ef7447c749ed60157bc056ba12b89a7a))
* add a setting that keeps yaa's tools from agents ([#104](https://github.com/tebben/yaa/issues/104)) ([369002b](https://github.com/tebben/yaa/commit/369002b024df19c8df5d7be5eaf6b4c153dbae89))
* add Antigravity CLI chat provider ([#95](https://github.com/tebben/yaa/issues/95)) ([953257e](https://github.com/tebben/yaa/commit/953257ee4ac1bd3dcd0929b16c9305758c9b580d))
* add connectors, keyring secrets, polling cache and built-in connectors ([#119](https://github.com/tebben/yaa/issues/119)) ([2ccab5b](https://github.com/tebben/yaa/commit/2ccab5b28e385e09e57cb9281ba46b33159fa14d))
* add worktree creation tools to yaa MCP server ([#186](https://github.com/tebben/yaa/issues/186)) ([9f5936d](https://github.com/tebben/yaa/commit/9f5936d6c225849d3a1d41faa6e04047dc175743))
* added kanagawa wave and dragon theme ([#166](https://github.com/tebben/yaa/issues/166)) ([c18eaa7](https://github.com/tebben/yaa/commit/c18eaa7bfa078d31dd626014ef41a576bf5f80d0))
* added option to resize left menu ([#162](https://github.com/tebben/yaa/issues/162)) ([fdb7472](https://github.com/tebben/yaa/commit/fdb747227d798ee6ba5fe66430dc0932f222fb75)), closes [#157](https://github.com/tebben/yaa/issues/157)
* annotations on diffs and files, sent to the agent ([#89](https://github.com/tebben/yaa/issues/89)) ([ac16bc9](https://github.com/tebben/yaa/commit/ac16bc9c177ca1e8d64e53cefbc73e90cf451cfd))
* **appearance:** add app-wide monochrome file icons setting ([1eba2f5](https://github.com/tebben/yaa/commit/1eba2f56b3adc330f9817bad7bb908b3402209d6))
* better file search, a files tree that follows the editor, and vim keys in diffs ([#91](https://github.com/tebben/yaa/issues/91)) ([666b230](https://github.com/tebben/yaa/commit/666b23005f7fb0b0f25734c920857fcf461e31d7))
* build and load the user's plugins in the installed app ([#99](https://github.com/tebben/yaa/issues/99)) ([358670a](https://github.com/tebben/yaa/commit/358670ac0a525d47adccab96a76a6f80362e8b40))
* **chat:** @ suggests the worktree's files ([#80](https://github.com/tebben/yaa/issues/80)) ([62f17b4](https://github.com/tebben/yaa/commit/62f17b4f2768d61830ff432e727b3c2bddb345bf))
* **chat:** a bar of the files the agent changed above the prompt ([#81](https://github.com/tebben/yaa/issues/81)) ([5a762d9](https://github.com/tebben/yaa/commit/5a762d94f2a8cfa442e861cff9cfae390b9d5583))
* **chat:** a reading column, message bubbles and one markdown style ([#74](https://github.com/tebben/yaa/issues/74)) ([3bc3b9e](https://github.com/tebben/yaa/commit/3bc3b9ee392280e3e7b86868579941b80e3d31e2))
* **chat:** a rounder composer with menus on its buttons ([#75](https://github.com/tebben/yaa/issues/75)) ([a7e96c5](https://github.com/tebben/yaa/commit/a7e96c55906d177190c3e5f7cd77af2c1016d2de))
* **chat:** a shorter composer bar, and save the picked permission mode ([#176](https://github.com/tebben/yaa/issues/176)) ([a7bbf67](https://github.com/tebben/yaa/commit/a7bbf6700b7b92da18ec6a2826dfa016d88e4e9e))
* **chat:** agent questions one step at a time ([#77](https://github.com/tebben/yaa/issues/77)) ([2e0d587](https://github.com/tebben/yaa/commit/2e0d587ad14d87ed58f3dc7e8765c1a91f87db5b))
* **chat:** queued messages and steering ([#79](https://github.com/tebben/yaa/issues/79)) ([a105990](https://github.com/tebben/yaa/commit/a105990de3bfa36bbac596a92c129aa4c275d0f2))
* **chat:** refine composer geometry, alignment, height, and send/stop states ([#96](https://github.com/tebben/yaa/issues/96)) ([7f44e56](https://github.com/tebben/yaa/commit/7f44e567b74a20d0fed834deaa25b47b2a90ff69))
* **chat:** the agent's activity as rows that fold ([#76](https://github.com/tebben/yaa/issues/76)) ([d4312dd](https://github.com/tebben/yaa/commit/d4312dd13b4404ead1b3d4c7adca55387be990df))
* **chat:** the model, tokens, time and cost of a response on hover ([#78](https://github.com/tebben/yaa/issues/78)) ([6db57bc](https://github.com/tebben/yaa/commit/6db57bccfa5a1e8c42bf8ed9fee760b32608d501))
* **chat:** wider reading column, thinking switch, leader keys end in the prompt ([#103](https://github.com/tebben/yaa/issues/103)) ([cb5f5ca](https://github.com/tebben/yaa/commit/cb5f5caa4c202fd014b7cf84c55332e07d29fd62))
* check a plugin's types in plugin_validate ([#101](https://github.com/tebben/yaa/issues/101)) ([9e391c1](https://github.com/tebben/yaa/commit/9e391c1213691948b2e475a7bbfc1fc4dd3a70d1))
* dev-mode plugin hot reload and plugin manager panel ([#97](https://github.com/tebben/yaa/issues/97)) ([76a20e9](https://github.com/tebben/yaa/commit/76a20e985f937db313ac3bafeaece4babed0a8eb))
* **dock:** make full screen opt-in per panel ([#180](https://github.com/tebben/yaa/issues/180)) ([45bb83f](https://github.com/tebben/yaa/commit/45bb83fbf4b8bdc747b75866e16b83496d68f884)), closes [#145](https://github.com/tebben/yaa/issues/145)
* **editor:** compact modal for text search and go to file ([#155](https://github.com/tebben/yaa/issues/155)) ([#193](https://github.com/tebben/yaa/issues/193)) ([d7e151e](https://github.com/tebben/yaa/commit/d7e151ef6f1661a36ec70ca8e062f7f8bb61f11b))
* **editor:** let Ctrl+B through to the app by default ([#168](https://github.com/tebben/yaa/issues/168)) ([196a92c](https://github.com/tebben/yaa/commit/196a92ce99cf3bd994e730ea93d1ecbb49f70a3b))
* **editor:** wrap long lines at the panel edge by default ([#151](https://github.com/tebben/yaa/issues/151)) ([#160](https://github.com/tebben/yaa/issues/160)) ([67d2267](https://github.com/tebben/yaa/commit/67d2267b04beba771aea211097051fed5bf2d62e))
* **files:** add tree indent guides and folder icon setting ([ae4cbd8](https://github.com/tebben/yaa/commit/ae4cbd84d4f13309c5a9642ab7d35849d54f3a51))
* **files:** sticky folders, a filter that shows on demand, new folders ([#181](https://github.com/tebben/yaa/issues/181)) ([663c40f](https://github.com/tebben/yaa/commit/663c40f693038c3742c57d2aa0d2491509f1d7da))
* generated commit messages and branch names ([#72](https://github.com/tebben/yaa/issues/72)) ([0dc4c7b](https://github.com/tebben/yaa/commit/0dc4c7b0a3876d091f5c51f0e3d4a4dafb8a0719))
* **git:** a cleaner git panel ([#178](https://github.com/tebben/yaa/issues/178)) ([e47a907](https://github.com/tebben/yaa/commit/e47a9076d7f6e7cc8097c6a32fa83b4ae805afc0))
* **git:** stack section headers, default to flat list, and add indent guides ([5a34f67](https://github.com/tebben/yaa/commit/5a34f67139b047ca122d42f551e25b23981a87c8))
* give agents MCP tools that write yaa plugins ([#100](https://github.com/tebben/yaa/issues/100)) ([6c61012](https://github.com/tebben/yaa/commit/6c61012fb4cad8c187666af2db50159218c329f9))
* issue trackers (M4 step 5) ([#122](https://github.com/tebben/yaa/issues/122)) ([1255549](https://github.com/tebben/yaa/commit/125554991c4ff131147087e143d53dfa5f6b7a91))
* **issues:** issue details in a modal; labels, assignees, Jira title and priority ([#192](https://github.com/tebben/yaa/issues/192)) ([484cd1a](https://github.com/tebben/yaa/commit/484cd1a951fdd50a11bf64846bc4a7dff0b91b96))
* Jira panels (M4 step 6) ([#123](https://github.com/tebben/yaa/issues/123)) ([1f8a91d](https://github.com/tebben/yaa/commit/1f8a91dd8ae6eaa242a83bb1af7b4cd6960a5a4d))
* project overview grid with project panels (M4 step 3) ([#120](https://github.com/tebben/yaa/issues/120)) ([09b3f47](https://github.com/tebben/yaa/commit/09b3f47df620f25e6598b012a1cb4e7c611e5ebd))
* **projects:** a calmer left menu: on-demand search, button row, state glyphs ([#183](https://github.com/tebben/yaa/issues/183)) ([490b540](https://github.com/tebben/yaa/commit/490b5402bb34ae34dddcdf6f197714a8869861e0))
* pull and merge requests (M4 step 4) ([#121](https://github.com/tebben/yaa/issues/121)) ([1361b33](https://github.com/tebben/yaa/commit/1361b333867cbb076103765d48ff8475a9c87d0e))
* push and pull, merge and rebase, conflicts, stash, a commit graph and a dev demo project ([#90](https://github.com/tebben/yaa/issues/90)) ([c614ffe](https://github.com/tebben/yaa/commit/c614ffee6d79bf778528b1ba297028c3d7a24004))
* record usage per turn and show it in the footer ([#118](https://github.com/tebben/yaa/issues/118)) ([d801779](https://github.com/tebben/yaa/commit/d8017797479ce9b7ec5700146092ae289685d127))
* redesign left navigation with sections, persistent rail and plugin section API ([#108](https://github.com/tebben/yaa/issues/108)) ([3cebfc2](https://github.com/tebben/yaa/commit/3cebfc279eb4f26d39793db8cd5758ab6346464d))
* redesign new-chat picker, chat header history menu and agent icons ([#98](https://github.com/tebben/yaa/issues/98)) ([ff7763b](https://github.com/tebben/yaa/commit/ff7763bbe8492af9387172ee0e45bc204c1cd1b5))
* **settings:** customize left menu title ([ff10c14](https://github.com/tebben/yaa/commit/ff10c14fca8c9826b0a3f0739f2e1f63ed0d634c))
* show images in the chat and open them in an image view ([#94](https://github.com/tebben/yaa/issues/94)) ([0a89d6d](https://github.com/tebben/yaa/commit/0a89d6d1f032dfc0725d069917c95cea6ba40538))
* show when an agent works on its own or waits on a background task ([#92](https://github.com/tebben/yaa/issues/92)) ([f29b3f6](https://github.com/tebben/yaa/commit/f29b3f67dc5e16e2134e150b65b05a5ac7c45f64))
* **ui:** built-in themes and a theme picker ([#84](https://github.com/tebben/yaa/issues/84)) ([6264c15](https://github.com/tebben/yaa/commit/6264c15b52d76652d60f648917461dc32239f11f))
* **ui:** default panel spacing 4px and panel rounding 10px ([#191](https://github.com/tebben/yaa/issues/191)) ([fdb4694](https://github.com/tebben/yaa/commit/fdb46940a2372deece8b7d66eb46d06cb2c541ca))
* **ui:** polish typography scale, surface layering, shell chrome and panels ([#188](https://github.com/tebben/yaa/issues/188)) ([b889883](https://github.com/tebben/yaa/commit/b88988354b8d77db8c7a2b630f905e4e4c25debb))
* **ui:** soften the highlight of list rows ([#170](https://github.com/tebben/yaa/issues/170)) ([b1713b0](https://github.com/tebben/yaa/commit/b1713b07503700a55a69defad50da229a63dad71))
* **usage:** cost at API rates, five token buckets and worktree details ([#187](https://github.com/tebben/yaa/issues/187)) ([ef1b361](https://github.com/tebben/yaa/commit/ef1b361ccb380ea18558faeb81894565bf92c6ad))
* **usage:** price each model that ran, from the agent's own record of its requests ([#190](https://github.com/tebben/yaa/issues/190)) ([ec24ef7](https://github.com/tebben/yaa/commit/ec24ef7f39ae8e409bd2fcf0f64a6b84b5ab86b9))
* views, several named grids of panels per project ([#88](https://github.com/tebben/yaa/issues/88)) ([f697f43](https://github.com/tebben/yaa/commit/f697f436bbac12c35f2f6f7ec426ade06cbee420))
* **worktrees:** list what each state means from the footer or the palette ([#185](https://github.com/tebben/yaa/issues/185)) ([8fb9bb8](https://github.com/tebben/yaa/commit/8fb9bb8676845defe90c7152681723a9dfbd90b5))
* **worktrees:** unread replies are a state, and Done is called Ready to finish ([#184](https://github.com/tebben/yaa/issues/184)) ([2961268](https://github.com/tebben/yaa/commit/2961268d72a7b8b3fb397836fbf3fb56ffa4ab49))


### Bug Fixes

* **chat:** smaller chat text and composer, evenly spaced figures ([#83](https://github.com/tebben/yaa/issues/83)) ([50a50e0](https://github.com/tebben/yaa/commit/50a50e0fcd7a1caf5c82c5fe82ef1df5e4f51804))
* **core:** clean repeated config values out of stored chats ([#82](https://github.com/tebben/yaa/issues/82)) ([3757621](https://github.com/tebben/yaa/commit/37576217a1d3789edeb9e19bee193525dfce2724))
* **core:** keep a message whose chat fails to resume, and quit without storing errors ([#86](https://github.com/tebben/yaa/issues/86)) ([5490ad0](https://github.com/tebben/yaa/commit/5490ad050c0a1c7ee0a1a748e9580f4c176a1749))
* **desktop:** enable Secret Service keyring on unrecognized Linux desktops ([aa7586c](https://github.com/tebben/yaa/commit/aa7586c6a198301d273cc394a2df9ca138c6345f))
* detach worktree checkout when request branch is already checked out elsewhere ([efe2621](https://github.com/tebben/yaa/commit/efe26210c4245c9bf45c89a274f24b48747436e8))
* **dock:** hide the shown tab's buttons in a group of tabs ([#175](https://github.com/tebben/yaa/issues/175)) ([1e4494c](https://github.com/tebben/yaa/commit/1e4494c00b68c4d809ddf9c157495b9b0f02963f)), closes [#136](https://github.com/tebben/yaa/issues/136)
* **editor:** detach models before disposing closed tabs ([#174](https://github.com/tebben/yaa/issues/174)) ([8f144b1](https://github.com/tebben/yaa/commit/8f144b1c2d6c294085c845676eaefc83bbaf0423))
* **editor:** keep the view in place when the disk or git changes ([#177](https://github.com/tebben/yaa/issues/177)) ([2acb2c6](https://github.com/tebben/yaa/commit/2acb2c6bfde8c84cf11dd5f97014b2cbb1c99de4)), closes [#134](https://github.com/tebben/yaa/issues/134)
* **editor:** leave focus where the user moved it while a comment saves ([#173](https://github.com/tebben/yaa/issues/173)) ([cafe576](https://github.com/tebben/yaa/commit/cafe576014c3048bc39127ced26ccbbb979368c4))
* **editor:** scrollbars like the app's in the editor and diff ([#85](https://github.com/tebben/yaa/issues/85)) ([64994d6](https://github.com/tebben/yaa/commit/64994d66b7ae175e5c70c3d5835ea123e63fa20b))
* **git:** keep upstream visible and refresh PR and footer state after git tasks ([c68204f](https://github.com/tebben/yaa/commit/c68204f7baeb000465c012819d995f893b07efc1))
* **jira:** include underlying cause on fetch failures ([a6f6b5f](https://github.com/tebben/yaa/commit/a6f6b5feb68ea90847684869a04acbd42a11875d))
* **jira:** support scoped API tokens via Atlassian cloudId gateway ([0bf2c04](https://github.com/tebben/yaa/commit/0bf2c043c68813b659dd8187dd8b92a07d481a19))
* reuse existing local branch when creating a worktree from a request ref ([568778c](https://github.com/tebben/yaa/commit/568778c048faea2014dd201443b445c86e9ee65b))
* **shell:** align footer icons with text and group the items ([#169](https://github.com/tebben/yaa/issues/169)) ([65d3744](https://github.com/tebben/yaa/commit/65d3744fefb37368a4584078cea6fba10c6d20e9)), closes [#144](https://github.com/tebben/yaa/issues/144)
* **shell:** centre the right-hand items of project rows ([b1713b0](https://github.com/tebben/yaa/commit/b1713b07503700a55a69defad50da229a63dad71))
* size the rail and collapsed mark, show tooltips only to the pointer ([#115](https://github.com/tebben/yaa/issues/115)) ([9973392](https://github.com/tebben/yaa/commit/997339215b9f5934a4f868f318ae7a3562b54458))
* terminal can be interacted with after worktree creation ([#163](https://github.com/tebben/yaa/issues/163)) ([84e744a](https://github.com/tebben/yaa/commit/84e744a655720cdf82a67897c808fd8b33985e24))
* the four causes of flaky CI runs ([#171](https://github.com/tebben/yaa/issues/171)) ([0a24de2](https://github.com/tebben/yaa/commit/0a24de2ef1ec78ed4ff0d7c93f06f1b2d233c684))
* **ui,files,chat,git:** systemic keyboard navigation follow-ups ([#202](https://github.com/tebben/yaa/issues/202)) ([460ba69](https://github.com/tebben/yaa/commit/460ba696314f63bdeb41ac713862f7145c44fb35))
* **ui:** focus selected items on entry ([30bec6f](https://github.com/tebben/yaa/commit/30bec6f4cd7c06036c7c3903970f8a8bc6054168))


### Performance

* faster startup, chat streaming and page loads ([#87](https://github.com/tebben/yaa/issues/87)) ([afb47e3](https://github.com/tebben/yaa/commit/afb47e376da298443d05c5a13a6d19ba36e78487))
* virtual file and change lists, Node compile cache ([#179](https://github.com/tebben/yaa/issues/179)) ([07744be](https://github.com/tebben/yaa/commit/07744beb0c96d3636fb4db6ebee118c8e6ad109e))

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
