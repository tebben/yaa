# Changelog

## [0.5.0](https://github.com/tebben/yaa/compare/v0.4.0...v0.5.0) (2026-12-16)


### Features

* **agents:** MCP servers and skills per project, with a worktree override from the chat ([#423](https://github.com/tebben/yaa/issues/423)) ([78d1114](https://github.com/tebben/yaa/commit/78d11140b38a7e6f6dd3fff378779762cf9e621c))
* **chat:** answer any agent question in your own words ([#428](https://github.com/tebben/yaa/issues/428)) ([e78eea7](https://github.com/tebben/yaa/commit/e78eea7005e876de7d777f074ff158adb52a6157)), refs [#427](https://github.com/tebben/yaa/issues/427)
* **files:** paste files copied in other apps into the file tree ([#429](https://github.com/tebben/yaa/issues/429)) ([173619f](https://github.com/tebben/yaa/commit/173619f46977925a73c4d44a5e219fbfa3e005e4))
* **knowledge:** a space as one screen with a real document viewer ([#417](https://github.com/tebben/yaa/issues/417)) ([f4310ee](https://github.com/tebben/yaa/commit/f4310eeedb3a30bf7ea3f43c09005d8045cd05ca))
* **knowledge:** follow Proton Drive folders, moving or trashing notes after ingest ([#424](https://github.com/tebben/yaa/issues/424)) ([b11357b](https://github.com/tebben/yaa/commit/b11357bffe59b51e5e44cbf1ca90ce0c05180a5a))
* **models:** OpenAI-compatible model servers and a rebuilt Agents page ([#420](https://github.com/tebben/yaa/issues/420)) ([7a69730](https://github.com/tebben/yaa/commit/7a69730382a4c920911292633d34fc4fb6b62019))
* **projects:** make project setup easy to find ([#415](https://github.com/tebben/yaa/issues/415)) ([77dfcbd](https://github.com/tebben/yaa/commit/77dfcbde8699d9ff2b737b3abf679ec128fe77be))


### Bug Fixes

* **core:** keep a worktree's branch current when it changes quickly ([#419](https://github.com/tebben/yaa/issues/419)) ([3943231](https://github.com/tebben/yaa/commit/3943231c32098bdd6ea64d332fd930ef3b4d13ad))
* **knowledge:** following a source from a space no longer crashes ([#422](https://github.com/tebben/yaa/issues/422)) ([ac7eea0](https://github.com/tebben/yaa/commit/ac7eea06ca55ec450f4387a827ac163a5cf39721))
* **navigation:** record the pages inside plugin sections in back and forward history ([#416](https://github.com/tebben/yaa/issues/416)) ([aae7626](https://github.com/tebben/yaa/commit/aae7626fd3a58891389ee4a232e46cea56083590))

## [0.4.0](https://github.com/tebben/yaa/compare/v0.3.1...v0.4.0) (2026-12-14)


### Features

* **knowledge:** your own spaces, bulk actions, source filters, per-file activity and recall cards in chat ([#409](https://github.com/tebben/yaa/issues/409)) ([23cd45f](https://github.com/tebben/yaa/commit/23cd45f4cee05b6e6f0e7e71d7e78855cf691686))


### Bug Fixes

* **settings:** keep the settings page in a centred column on wide windows ([#413](https://github.com/tebben/yaa/issues/413)) ([7d209cf](https://github.com/tebben/yaa/commit/7d209cfd86dae8319fcadb4cf293e2f66f8106aa))
* **settings:** list Microsoft 365 and IMAP on the Connectors page ([#412](https://github.com/tebben/yaa/issues/412)) ([40135c8](https://github.com/tebben/yaa/commit/40135c8e06e7d09a831489928e88e2ce478b27b3))
* **worktrees:** add an existing worktree by the project it was listed under ([#410](https://github.com/tebben/yaa/issues/410)) ([5b237eb](https://github.com/tebben/yaa/commit/5b237eb26b6489c21e4aa7a2f8b4c94a53802e15))

## [0.3.1](https://github.com/tebben/yaa/compare/v0.3.0...v0.3.1) (2026-12-14)


### Bug Fixes

* **worktrees:** adopt existing git worktrees and open requests where their branch is checked out ([#407](https://github.com/tebben/yaa/issues/407)) ([d61b967](https://github.com/tebben/yaa/commit/d61b967e44f884656029d364f2e78347ccc7ddf6))

## [0.3.0](https://github.com/tebben/yaa/compare/v0.2.0...v0.3.0) (2026-12-13)


### ⚠ BREAKING CHANGES

* **editor:** replace Monaco with CodeMirror 6 ([#330](https://github.com/tebben/yaa/issues/330))

### Features

* **agents:** add Pi as a chat provider ([#357](https://github.com/tebben/yaa/issues/357)) ([471c438](https://github.com/tebben/yaa/commit/471c43846b4db1e73ac829a03781cf3edcd67ddc)), closes [#223](https://github.com/tebben/yaa/issues/223)
* **agents:** yaa's tools and MCP and skill switches for Pi chats ([#360](https://github.com/tebben/yaa/issues/360)) ([51189ef](https://github.com/tebben/yaa/commit/51189ef536408207a9f0689702bca030a19c7f43))
* **chat:** agents start without asking when a project names one or only one is ready ([#350](https://github.com/tebben/yaa/issues/350)) ([dc7b504](https://github.com/tebben/yaa/commit/dc7b504a6cd1b891e9bf9eb39cee3dd4acf61c4b)), closes [#339](https://github.com/tebben/yaa/issues/339)
* **chat:** bind leader a b to scroll the chat to the bottom ([#248](https://github.com/tebben/yaa/issues/248)) ([e26eb6d](https://github.com/tebben/yaa/commit/e26eb6db5942f51a8b34e504f2c262e56f41dddb))
* **chat:** HTML artifact pages use yaa's thin themed scrollbar ([#332](https://github.com/tebben/yaa/issues/332)) ([0dd9a00](https://github.com/tebben/yaa/commit/0dd9a00ebdcb846d320ba6e7f72539b89c0289c9)), closes [#268](https://github.com/tebben/yaa/issues/268)
* **chat:** issue_search and issue_draft tools, with the chat's draft card ([#262](https://github.com/tebben/yaa/issues/262)) ([8e2cbf2](https://github.com/tebben/yaa/commit/8e2cbf2b98681178394ced38524f817a42f80a49))
* **chat:** show mentions, files and images as inline chips in the prompt ([#346](https://github.com/tebben/yaa/issues/346)) ([605b54e](https://github.com/tebben/yaa/commit/605b54e2452c2c3ba7266824e4e8ef2b2de69c1e))
* **chat:** wrap code blocks with copy controls and optional line numbers ([#229](https://github.com/tebben/yaa/issues/229)) ([8f2711f](https://github.com/tebben/yaa/commit/8f2711f4f2eb7560bc9865cca68a1ef29b037352)), closes [#217](https://github.com/tebben/yaa/issues/217)
* **connectors:** issue trackers create and search issues ([#258](https://github.com/tebben/yaa/issues/258)) ([037ebf9](https://github.com/tebben/yaa/commit/037ebf9e976e61a30d94c3cd058cd44e60599542))
* **core:** draft an issue with a model and keep New issue's state ([#259](https://github.com/tebben/yaa/issues/259)) ([ef5401c](https://github.com/tebben/yaa/commit/ef5401c66a1708f5ad077a1d0120e953c6ef6512))
* **dock:** move panels and put them into tabs with the keyboard ([#247](https://github.com/tebben/yaa/issues/247)) ([1d8fd4a](https://github.com/tebben/yaa/commit/1d8fd4a763b4db29ec2a22cff7601cec2cf924e7))
* **dock:** remember where a closed panel stood and open it there again ([#242](https://github.com/tebben/yaa/issues/242)) ([94ab697](https://github.com/tebben/yaa/commit/94ab697d7a9c30e00d00e365b450dd661a113f85))
* **editor:** add canvas-style image zoom and pan ([379ea06](https://github.com/tebben/yaa/commit/379ea06033e5114df9abd97303f4ebafca708ff1)), closes [#227](https://github.com/tebben/yaa/issues/227)
* **editor:** bind leader b o to close other editor tabs ([#240](https://github.com/tebben/yaa/issues/240)) ([1d63671](https://github.com/tebben/yaa/commit/1d6367167714cfc74ff205c65b15c45f259cad09))
* **editor:** keep tabs open by default, add a preview tabs setting ([#239](https://github.com/tebben/yaa/issues/239)) ([c6e9a58](https://github.com/tebben/yaa/commit/c6e9a588ecf0a7ead473383623f45c6184479659))
* **editor:** replace Monaco with CodeMirror 6 ([#330](https://github.com/tebben/yaa/issues/330)) ([cfd0ab5](https://github.com/tebben/yaa/commit/cfd0ab5f305a60850fd1a68457a3aa2d8b7b17f2))
* environment check, themes from folders and plugins, and following the system's light or dark mode ([#395](https://github.com/tebben/yaa/issues/395)) ([86441e7](https://github.com/tebben/yaa/commit/86441e7f0611fcefa123f61dbb648fa8277c32f6))
* **git:** commit every change when none are staged, and real request heads in the demo ([#232](https://github.com/tebben/yaa/issues/232)) ([31b5f5e](https://github.com/tebben/yaa/commit/31b5f5e34b324a59b6a668a9e6e2255cd76f6d68))
* **git:** fetch a project's repository as soon as a request merges ([#214](https://github.com/tebben/yaa/issues/214)) ([604e7cb](https://github.com/tebben/yaa/commit/604e7cb72e2568afb7dffc892571725422fd1b9b))
* **git:** remember each worktree's request and finish merged worktrees cleanly ([#213](https://github.com/tebben/yaa/issues/213)) ([83502f7](https://github.com/tebben/yaa/commit/83502f75e2b29bffb88693e9d58a7d2dad4c5fa4))
* **git:** show the branch's stage and one next step in the git and pull request panels ([#231](https://github.com/tebben/yaa/issues/231)) ([95ce5cf](https://github.com/tebben/yaa/commit/95ce5cf6812f89c26f7ac1c805a48559be0afd05))
* **images:** show ico, cur, bmp, apng and jfif files, and fix extensionless names ([#245](https://github.com/tebben/yaa/issues/245)) ([f5aa13e](https://github.com/tebben/yaa/commit/f5aa13e3418d2e060b976f2b987f386491431be3))
* **issues,jira:** fold issue panel to a one-line bar when no issue is linked ([#359](https://github.com/tebben/yaa/issues/359)) ([16a50e6](https://github.com/tebben/yaa/commit/16a50e6d8bb864891d1ae6c4221c8682f92458c3))
* **kb:** a local knowledge base with a Knowledge section, searchable by agents ([#378](https://github.com/tebben/yaa/issues/378)) ([f2c8f73](https://github.com/tebben/yaa/commit/f2c8f73f4865e0379ca139a63a59747d5cb101b3))
* **kb:** bots, a headless background service, yaa-kb and messages sources (K4) ([#394](https://github.com/tebben/yaa/issues/394)) ([28ed210](https://github.com/tebben/yaa/commit/28ed210d72e12b1d661fc5d05e7147b293e1c9a3))
* **kb:** enrich documents by rules and an opt-in local summary model ([#381](https://github.com/tebben/yaa/issues/381)) ([b3a1965](https://github.com/tebben/yaa/commit/b3a19656bb0cb30495ba39da7e2fcd7054b83b4b))
* **kb:** filter search and a space's documents by kind, language, tag and date ([#383](https://github.com/tebben/yaa/issues/383)) ([f716d34](https://github.com/tebben/yaa/commit/f716d3489f6f0dfe2ccbebb403fcab9a6609c555))
* **kb:** finish K2: agent OCR and summaries, suggested tags, Models page and more ([#385](https://github.com/tebben/yaa/issues/385)) ([605ddbe](https://github.com/tebben/yaa/commit/605ddbe240f0a6dd965c71bc86c08f4425546205))
* **kb:** plugin kb API, issue and change request sources (K3) ([#387](https://github.com/tebben/yaa/issues/387)) ([58f9e1c](https://github.com/tebben/yaa/commit/58f9e1c7ee75ed8d296a59a271f0cbc9820da462))
* **kb:** read scanned pages and images with a local OCR model ([#380](https://github.com/tebben/yaa/issues/380)) ([3ffeb15](https://github.com/tebben/yaa/commit/3ffeb15305d8a97f83af79ffb1b6320b0c626b48))
* **kb:** rerank the top search results with an opt-in local reranker ([#384](https://github.com/tebben/yaa/issues/384)) ([088400a](https://github.com/tebben/yaa/commit/088400a0a6f3361f293f7a83863247ed8d597385))
* **kb:** search by meaning with a local embedding model ([#379](https://github.com/tebben/yaa/issues/379)) ([8eeacd3](https://github.com/tebben/yaa/commit/8eeacd3f9519c3e17c12573fdb27897e2a621140))
* **kb:** space settings for OCR, summaries and a tag vocabulary ([#382](https://github.com/tebben/yaa/issues/382)) ([6ebd82e](https://github.com/tebben/yaa/commit/6ebd82e68a08957bf0ff275c746b504eeaae57ef))
* **keyboard:** vim keys and the escape chord are app-wide keyboard settings ([#328](https://github.com/tebben/yaa/issues/328)) ([074ba69](https://github.com/tebben/yaa/commit/074ba69389eb722dcb8908896a26c87378c7574d))
* **knowledge:** context menu on documents, with section context menus in the plugin API ([#386](https://github.com/tebben/yaa/issues/386)) ([9ec1645](https://github.com/tebben/yaa/commit/9ec1645a323604866a62bcb428a24522cf13d58e))
* macOS and Windows packages ([#398](https://github.com/tebben/yaa/issues/398)) ([465b2f1](https://github.com/tebben/yaa/commit/465b2f166f55059dabe78904be4a11413bf17232))
* **mascot:** 32 more antics for Yap's asshole mode ([#372](https://github.com/tebben/yaa/issues/372)) ([09c4f70](https://github.com/tebben/yaa/commit/09c4f70575719f359bebb59a1ee666931d29d914))
* **mascot:** a playground for Yap while played: bugs, gems, combos and a game over ([#373](https://github.com/tebben/yaa/issues/373)) ([53e0808](https://github.com/tebben/yaa/commit/53e08086160dc782e820165bf04f99f06ba7d05b))
* **mascot:** decorations on the panels in Yap's form ([#356](https://github.com/tebben/yaa/issues/356)) ([1a020eb](https://github.com/tebben/yaa/commit/1a020ebaf51efd33a3d647d23c3f18f221a841b8))
* **mascot:** Drip, a dark cave the drop falls through ([#354](https://github.com/tebben/yaa/issues/354)) ([0d4e564](https://github.com/tebben/yaa/commit/0d4e5641a28d2e56e1a5bb01a6919d198fd05fbe))
* **mascot:** support H, J, K and L in Yap's games menu ([#368](https://github.com/tebben/yaa/issues/368)) ([3cc861b](https://github.com/tebben/yaa/commit/3cc861b4677fa78fffaca618aeed518bfaf12277))
* **mascot:** Warp, a hoverboard ride down Yap's shader tunnel ([#375](https://github.com/tebben/yaa/issues/375)) ([3addf0e](https://github.com/tebben/yaa/commit/3addf0e4a2d4801a4d1cb964a8b799b9b938ca97))
* **mascot:** Yap settings, a scarf and new looks for the dino and viking ([#351](https://github.com/tebben/yaa/issues/351)) ([ca83baa](https://github.com/tebben/yaa/commit/ca83baa820f61a20dd3e90ac0780b1452d50c416))
* **mascot:** Yap stays shown across restarts ([2fc6435](https://github.com/tebben/yaa/commit/2fc6435c2357235c66a1501fcf197a9e5d7aaa76))
* **mascot:** Yap, a mascot in a scene over the window ([#349](https://github.com/tebben/yaa/issues/349)) ([52b7989](https://github.com/tebben/yaa/commit/52b79890c1fccdf511f33eab63178433ca4e65f7))
* **mascot:** Yap's asshole mode, and Yap reading the chat ([#371](https://github.com/tebben/yaa/issues/371)) ([8687714](https://github.com/tebben/yaa/commit/8687714c7cb3e3d1145a3f747e2897b1ce64042c))
* **mascot:** Yap's games menu with a tab per form and a hall of fame ([#355](https://github.com/tebben/yaa/issues/355)) ([0c74cdf](https://github.com/tebben/yaa/commit/0c74cdf18824c611080be57e01b6f20300dd316f))
* **mascot:** Yap's games with the wall-jump tower, and a wall jump ([#352](https://github.com/tebben/yaa/issues/352)) ([2d76a2a](https://github.com/tebben/yaa/commit/2d76a2ac0b1586060c44f6e087807356676ae2d9))
* **mascot:** Yap's slam, special moves, idle animations, nap and hearts ([#353](https://github.com/tebben/yaa/issues/353)) ([9295e8c](https://github.com/tebben/yaa/commit/9295e8c9f9a4a8ada44f37d9b0ab644234a6216e))
* **notifications:** OS notifications for worktrees that need you ([#366](https://github.com/tebben/yaa/issues/366)) ([e692b22](https://github.com/tebben/yaa/commit/e692b22fbeda8944f5d3dc0ff118fdc734d437a9))
* **projects:** add a project on an SSH host ([#329](https://github.com/tebben/yaa/issues/329)) ([3358b56](https://github.com/tebben/yaa/commit/3358b563534a38995bcf26389d6ac6a16dd06288))
* **projects:** remember which projects are folded in the left menu ([#399](https://github.com/tebben/yaa/issues/399)) ([4eb1238](https://github.com/tebben/yaa/commit/4eb12385647eec765b8364a3e1eee58b016242c6)), closes [#363](https://github.com/tebben/yaa/issues/363)
* **pull-requests:** generate from what is typed and show push failures ([#211](https://github.com/tebben/yaa/issues/211)) ([1b4316c](https://github.com/tebben/yaa/commit/1b4316c6eccb331598533fc3bda5bfa5ecfb2d1b))
* **review:** a clearer review flow, with fix notes, visible verification and a richer review chat ([#331](https://github.com/tebben/yaa/issues/331)) ([d01b51b](https://github.com/tebben/yaa/commit/d01b51b32a9ad71aeca3c12a2afca75eb3033d2c))
* settings per project and worktree, a redesigned Settings screen, yaa Light, and notification links ([#397](https://github.com/tebben/yaa/issues/397)) ([195db9d](https://github.com/tebben/yaa/commit/195db9d8794424db2cdcd2d5182e369bbb45b049))
* **switcher:** pin active item on top, add mode tabs, and dismiss error/unread states ([#269](https://github.com/tebben/yaa/issues/269)) ([b89fdf8](https://github.com/tebben/yaa/commit/b89fdf81624b6239080506bb1b97ffa997b29afc))
* **terminal:** close the panel with its last terminal ([#250](https://github.com/tebben/yaa/issues/250)) ([f045139](https://github.com/tebben/yaa/commit/f0451399ecd2942c2617aa515ce09d27ded3e359))
* **ui:** add back and forward navigation history ([#235](https://github.com/tebben/yaa/issues/235)) ([4158e40](https://github.com/tebben/yaa/commit/4158e4063995d01508c5df801547809c499d6269))
* **ui:** add flash jump ([#236](https://github.com/tebben/yaa/issues/236)) ([9cced77](https://github.com/tebben/yaa/commit/9cced779388048919f1bc46639ba49ee2d7a8ea8))
* **ui:** an indent guide and stronger states in the left menu ([#254](https://github.com/tebben/yaa/issues/254)) ([f7336e3](https://github.com/tebben/yaa/commit/f7336e39c9c50fc7004c6ca455eeb3174ff5bf76))
* **ui:** an opt-in setting that dims the panels without focus ([#252](https://github.com/tebben/yaa/issues/252)) ([5d7cd8f](https://github.com/tebben/yaa/commit/5d7cd8f3963ad8c12027cb9c04286a61a519ef48))
* **ui:** app keys and vim scrolling work while an artifact page has focus ([#256](https://github.com/tebben/yaa/issues/256)) ([6f67e28](https://github.com/tebben/yaa/commit/6f67e28f167998cc16cf790978cf126ad5124715))
* **ui:** fold stacked panels to a summary line and peek from the footer ([#369](https://github.com/tebben/yaa/issues/369)) ([fc0dfa4](https://github.com/tebben/yaa/commit/fc0dfa4ac9b2019603eca5f2e3dc6c0684ff3dca))
* **ui:** keep every panel at least one tab wide, one Checks heading ([#370](https://github.com/tebben/yaa/issues/370)) ([a790ceb](https://github.com/tebben/yaa/commit/a790cebdb7c394755b06ff6fdabf757bceb85b53))
* **ui:** New issue form, its palette command and the issue panels' + ([#260](https://github.com/tebben/yaa/issues/260)) ([56bcbba](https://github.com/tebben/yaa/commit/56bcbbabd5db8e7b62360625ae8ee8f65a132f4d))
* **ui:** New issue from a selection and from a failed check ([#261](https://github.com/tebben/yaa/issues/261)) ([d875176](https://github.com/tebben/yaa/commit/d875176e5066f1c9365e4f9b1ad78192ae45ea89))
* **ui:** Ready to finish no longer counts as waiting on you ([#255](https://github.com/tebben/yaa/issues/255)) ([5e14ed7](https://github.com/tebben/yaa/commit/5e14ed7b84a56d360e6cfe51d4ce1b4ceb5a7b99))
* **ui:** take out folded panels ([#374](https://github.com/tebben/yaa/issues/374)) ([4602668](https://github.com/tebben/yaa/commit/460266882b1039813392f63a1452af6d1fa571b3))
* **usage:** show subscription limits in the footer and chat composer ([#340](https://github.com/tebben/yaa/issues/340)) ([dcde83f](https://github.com/tebben/yaa/commit/dcde83f2cbb18c5271cb3cbedbe512f48ef2efcf)), closes [#336](https://github.com/tebben/yaa/issues/336)
* **workflows:** flow control, form fields, retries and stepping in (W4) ([#392](https://github.com/tebben/yaa/issues/392)) ([122d90d](https://github.com/tebben/yaa/commit/122d90d5ddab9c7b3023e44c485bd27c8e3097b9))
* **workflows:** plugin steps, views, templates and events (W5) ([#393](https://github.com/tebben/yaa/issues/393)) ([51f5072](https://github.com/tebben/yaa/commit/51f5072d2505677068b9229bbe354abfa3940c57))
* **workflows:** the workflow editor (W3) ([#391](https://github.com/tebben/yaa/issues/391)) ([287b665](https://github.com/tebben/yaa/commit/287b665dc0fc373becfc2f87049e152f2d5052e0))
* **workflows:** the workflow engine, runs and the factory UI (W1) ([#389](https://github.com/tebben/yaa/issues/389)) ([1a759f8](https://github.com/tebben/yaa/commit/1a759f80d194be3e88955505e922c786abfe66a5))
* **workflows:** triggers, the event bus and issue and knowledge steps (W2) ([#390](https://github.com/tebben/yaa/issues/390)) ([c3d6342](https://github.com/tebben/yaa/commit/c3d6342561b15fc2bb3b107cf1ec31569e469fe9))
* **worktrees:** archive or delete a worktree, in place of settle and finish ([#345](https://github.com/tebben/yaa/issues/345)) ([dc045b5](https://github.com/tebben/yaa/commit/dc045b50d1fc0adeb9a7cc52353bb5fd58a61b65))


### Bug Fixes

* **agents:** save and reuse the permission mode for Copilot, reapply it on resume ([#241](https://github.com/tebben/yaa/issues/241)) ([c8f13c6](https://github.com/tebben/yaa/commit/c8f13c60de6023173947c6870bac591191cc9dc3))
* **app:** after a core restart the window shows what the new core holds, and a core that keeps crashing stops ([#281](https://github.com/tebben/yaa/issues/281)) ([bb736c0](https://github.com/tebben/yaa/commit/bb736c03fe7edd35b66ebffc20e8f0a59301307b))
* **chat:** centre the question stepper and bound its connector lines ([#243](https://github.com/tebben/yaa/issues/243)) ([aae77be](https://github.com/tebben/yaa/commit/aae77be4c8734cecebeac49bb83c99098c22921a))
* **chat:** keep Enter sending after composer focus changes ([e315dc3](https://github.com/tebben/yaa/commit/e315dc38b85273bd92d7da18c9ee9f770e703863)), closes [#221](https://github.com/tebben/yaa/issues/221)
* **chat:** the escape chord parks the prompt again, and a block cursor shows it is parked ([#348](https://github.com/tebben/yaa/issues/348)) ([5df2e92](https://github.com/tebben/yaa/commit/5df2e92f1a4c20c087fe15a7498bcbfaaa349116)), closes [#347](https://github.com/tebben/yaa/issues/347)
* **connectors:** show request and issue changes within seconds ([#212](https://github.com/tebben/yaa/issues/212)) ([8256947](https://github.com/tebben/yaa/commit/8256947289e76377e556dec60777e90cfdc9eefa))
* **core:** ended agents, closed watches and unwatched connector data no longer pile up ([#283](https://github.com/tebben/yaa/issues/283)) ([9a3b509](https://github.com/tebben/yaa/commit/9a3b509509326449adc2922dca4452df9e153495))
* **desktop:** quitting waits for core to end the agents it started ([#301](https://github.com/tebben/yaa/issues/301)) ([9b066cb](https://github.com/tebben/yaa/commit/9b066cbaf4ad59197318410a367493525fc8d66f))
* **editor:** an artifact page opens a web link only after a click or key press ([#273](https://github.com/tebben/yaa/issues/273)) ([378ef48](https://github.com/tebben/yaa/commit/378ef48cdb5ffa5f2c79a6bd9c517bcbc7722be3))
* **editor:** closing a background tab frees its file ([#275](https://github.com/tebben/yaa/issues/275)) ([03f7bc6](https://github.com/tebben/yaa/commit/03f7bc6c443d7763b90045d8f63b368016615695))
* **git,files:** a failed action's message stays until the next action ([#274](https://github.com/tebben/yaa/issues/274)) ([a602c24](https://github.com/tebben/yaa/commit/a602c24054f6c9caf16296a5d8f9ea28e42f7287))
* **git,pull-requests:** shorter Archive or delete button after a merge ([2fc6435](https://github.com/tebben/yaa/commit/2fc6435c2357235c66a1501fcf197a9e5d7aaa76))
* **git,review:** the latest read of the branch changes wins ([#298](https://github.com/tebben/yaa/issues/298)) ([981477a](https://github.com/tebben/yaa/commit/981477ac0b29934c2989096b7c333084a0db7372))
* **git:** a stalled remote no longer holds up a project's worktrees ([#277](https://github.com/tebben/yaa/issues/277)) ([b01e568](https://github.com/tebben/yaa/commit/b01e568cb6bab010a0bca79a6d144236a92355e2))
* **git:** an action asked for while another runs waits instead of being lost ([#317](https://github.com/tebben/yaa/issues/317)) ([fab66e8](https://github.com/tebben/yaa/commit/fab66e87a8499fe59a734aae90d78c9c297e7aed))
* **git:** section headings no longer cover the changes in a short panel ([#264](https://github.com/tebben/yaa/issues/264)) ([13b3d9e](https://github.com/tebben/yaa/commit/13b3d9ead65cd0ad31bbe4c5a255bf99da99dfa8))
* **issues:** New issue opens empty instead of with an earlier issue's text ([2fc6435](https://github.com/tebben/yaa/commit/2fc6435c2357235c66a1501fcf197a9e5d7aaa76))
* macOS package build and saving settings on Windows ([#403](https://github.com/tebben/yaa/issues/403)) ([0f652b1](https://github.com/tebben/yaa/commit/0f652b17201706eb45ebfeb9cb660e4aee902110))
* **mascot:** decorations on the panels only while Yap is played ([2fc6435](https://github.com/tebben/yaa/commit/2fc6435c2357235c66a1501fcf197a9e5d7aaa76))
* **mascot:** keep Yap's surfaces in step with window resizes and panel moves ([#401](https://github.com/tebben/yaa/issues/401)) ([689790e](https://github.com/tebben/yaa/commit/689790eb2924a9c1554ef19e5fb3913ac8e0a3c2)), closes [#365](https://github.com/tebben/yaa/issues/365)
* **packaging:** keep dev-only plugins out of the packages ([#358](https://github.com/tebben/yaa/issues/358)) ([eea57f8](https://github.com/tebben/yaa/commit/eea57f84285779ba94a1fe970fee7c5b1d4d9f32))
* **plugins:** drafts in the pull-request and review panels survive a reload ([#302](https://github.com/tebben/yaa/issues/302)) ([a354d92](https://github.com/tebben/yaa/commit/a354d92e7ddf0b7fce1d7114be988e26262766bb))
* **projects:** delete a worktree from the left menu, and drop the top row's New worktree button ([2fc6435](https://github.com/tebben/yaa/commit/2fc6435c2357235c66a1501fcf197a9e5d7aaa76))
* **review:** a second opinion's findings, replies and summary carry its own agent ([#276](https://github.com/tebben/yaa/issues/276)) ([72cbd8a](https://github.com/tebben/yaa/commit/72cbd8a4f3ca6b65aecc83a64b85d64f044de4d6))
* **review:** ticking a finding in the publish form keeps the summary you wrote ([#282](https://github.com/tebben/yaa/issues/282)) ([2307e5c](https://github.com/tebben/yaa/commit/2307e5c377384408b403896e6d17d767c81e4932))
* **ssh:** find agents that ~/.zshrc or ~/.bashrc put on PATH on an SSH host ([#337](https://github.com/tebben/yaa/issues/337)) ([8102bfd](https://github.com/tebben/yaa/commit/8102bfd04a48c358fd9ddda110d1ae8bbd0c3c42))
* **terminal:** opening a terminal no longer fails as its program ends ([#265](https://github.com/tebben/yaa/issues/265)) ([213f12e](https://github.com/tebben/yaa/commit/213f12e870201d5d4e05d079c8a09fe958b4b96b))
* **ui:** a worktree opened from the switcher takes focus ([#303](https://github.com/tebben/yaa/issues/303)) ([0e01962](https://github.com/tebben/yaa/commit/0e0196238fda020c93d76fbc46e8086424539348))
* **ui:** close an open context menu on a right click where none applies ([#244](https://github.com/tebben/yaa/issues/244)) ([dd65de8](https://github.com/tebben/yaa/commit/dd65de8553f57f0170fc9b241d7d9858c2180d55))
* **ui:** flash jump to a label or a row's title focuses its control ([#253](https://github.com/tebben/yaa/issues/253)) ([45b14b4](https://github.com/tebben/yaa/commit/45b14b4cfaf31a2346e9400ef4bd5a5f78c9a549))
* **ui:** land flash jumps on text in no control, and larger labels ([#237](https://github.com/tebben/yaa/issues/237)) ([f157e81](https://github.com/tebben/yaa/commit/f157e81aa7218eb9b91e894b7eb1dad262254b71))
* **ui:** New issue checked against its board ([#263](https://github.com/tebben/yaa/issues/263)) ([eaa442c](https://github.com/tebben/yaa/commit/eaa442ca12801e92f1d48aeeeac7b76ba2bc7e8a))
* **ui:** request badges follow a newly chosen connector and stop with their view ([#279](https://github.com/tebben/yaa/issues/279)) ([41d58e9](https://github.com/tebben/yaa/commit/41d58e916e2f1d2c0e45fe9b4534505fdd297ad7))
* **ui:** select menus fit their options and settings selects are field wide ([#344](https://github.com/tebben/yaa/issues/344)) ([fee89b5](https://github.com/tebben/yaa/commit/fee89b59c1ba79180aebdaf29c6c4ddd647bff17)), closes [#334](https://github.com/tebben/yaa/issues/334)
* **ui:** show keyboard focus on a selected list row ([#251](https://github.com/tebben/yaa/issues/251)) ([1387fe9](https://github.com/tebben/yaa/commit/1387fe969f2f22f1da8f4f9d80b7f297834a700e))
* **ui:** stop wrapped editor tabs from freezing when switching views or worktrees ([#341](https://github.com/tebben/yaa/issues/341)) ([c566950](https://github.com/tebben/yaa/commit/c566950172bca0fea8a9d0faf59d3421a5443ca3))
* **ui:** turn spinners again and tell check states apart ([#209](https://github.com/tebben/yaa/issues/209)) ([8710436](https://github.com/tebben/yaa/commit/87104366dbeb1444695b5fab57837fc0e092aaa5)), closes [#138](https://github.com/tebben/yaa/issues/138)
* **usage:** include thinking tokens in overview output totals ([#234](https://github.com/tebben/yaa/issues/234)) ([29bd4a7](https://github.com/tebben/yaa/commit/29bd4a76c887d132b56d809b34ff3b63a7b1a35d))
* **worktrees:** a setup or teardown command that closes its terminal no longer ends by SIGHUP ([#326](https://github.com/tebben/yaa/issues/326)) ([41bc4b3](https://github.com/tebben/yaa/commit/41bc4b3877efbded7206e1658b0508972231f8bb))
* **worktrees:** show the overview at once when the open worktree is finished ([#246](https://github.com/tebben/yaa/issues/246)) ([2df66dc](https://github.com/tebben/yaa/commit/2df66dcc1d9b95b876950338819c20202d480ae3))


### Performance

* **app:** load electron-updater only where the app can replace itself ([#289](https://github.com/tebben/yaa/issues/289)) ([f460785](https://github.com/tebben/yaa/commit/f460785f4904ca7732ee97d8777db574756d1f32))
* **chat:** count each edit's lines once, not on every streamed frame ([#292](https://github.com/tebben/yaa/issues/292)) ([8ee99dd](https://github.com/tebben/yaa/commit/8ee99ddcc7ffd10d8b2b55e2746f284038cbd1d5))
* **chat:** store a draft's pasted images only when they change ([#293](https://github.com/tebben/yaa/issues/293)) ([0f9ab16](https://github.com/tebben/yaa/commit/0f9ab16acd9ed95741ce5c21aac67b40b3e28754))
* **contracts:** parse each event once, however many listen to it ([#285](https://github.com/tebben/yaa/issues/285)) ([039d90b](https://github.com/tebben/yaa/commit/039d90b761d5526cb94d7196dfcc94732c84d98b))
* **core:** chats store streamed text as one row, and settled ones stay unread ([#295](https://github.com/tebben/yaa/issues/295)) ([23c8800](https://github.com/tebben/yaa/commit/23c88005f20cf0ee6ae9f896228db8ab9b3abc42))
* **core:** look a worktree up by its own row, not the whole list ([#288](https://github.com/tebben/yaa/issues/288)) ([bcd29de](https://github.com/tebben/yaa/commit/bcd29de03bdd14120dd1a5b77d5edc89935eeab9))
* **core:** removing a worktree gives the disk back the space its chats took ([#294](https://github.com/tebben/yaa/issues/294)) ([cbf987d](https://github.com/tebben/yaa/commit/cbf987de6867b8f14aabdbfd394a01771ebffba6))
* **core:** the file watcher asks git what it ignores only for new folders ([#296](https://github.com/tebben/yaa/issues/296)) ([d20dd5d](https://github.com/tebben/yaa/commit/d20dd5d5da80839baa1b6b41cd0d5fe029a2fede))
* **desktop:** a packaged launch starts core without waiting for the login shell ([#323](https://github.com/tebben/yaa/issues/323)) ([a9a8469](https://github.com/tebben/yaa/commit/a9a846960d54f063d287a9f90a0a39263329fc07))
* **git:** tell a branch without commits from HEAD alone, not a full status ([#284](https://github.com/tebben/yaa/issues/284)) ([c244436](https://github.com/tebben/yaa/commit/c24443600e74104c6f2f4633cd9b094db0d27894))
* **plugins:** a plugin UI loads what it imports lazily only when it needs it ([#325](https://github.com/tebben/yaa/issues/325)) ([d4ba809](https://github.com/tebben/yaa/commit/d4ba80972fdb1d8563ac61932e6335009297418f))
* **plugins:** backend source maps go in their own file, not the app ([#299](https://github.com/tebben/yaa/issues/299)) ([319d58d](https://github.com/tebben/yaa/commit/319d58d68762f5ddfbc32c767236396398ea7245))
* **plugins:** plugins share the app's highlighter and zod ([#324](https://github.com/tebben/yaa/issues/324)) ([e5264f6](https://github.com/tebben/yaa/commit/e5264f63904446e54369a5e03d1644a7da38b5d6))
* **review:** read reviewers' comments again only when the request changes ([#291](https://github.com/tebben/yaa/issues/291)) ([4f883a6](https://github.com/tebben/yaa/commit/4f883a635f45308e8dc4e99625e5b164f2139e2a))
* **ui:** flash skips the worktrees that are not on screen ([#286](https://github.com/tebben/yaa/issues/286)) ([f6767a9](https://github.com/tebben/yaa/commit/f6767a9b02a831b29f992353b0b5de0d02d722b2))
* **ui:** j and k look for a scrolling box only when they need one ([#290](https://github.com/tebben/yaa/issues/290)) ([c9c48d4](https://github.com/tebben/yaa/commit/c9c48d40d11b7eeff4213ca83e107a2d9714b4a4))
* **ui:** views of a worktree off screen read again once, when it shows ([#297](https://github.com/tebben/yaa/issues/297)) ([a27281b](https://github.com/tebben/yaa/commit/a27281b0867240ca52a49d57cbad0bb896730e81))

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
