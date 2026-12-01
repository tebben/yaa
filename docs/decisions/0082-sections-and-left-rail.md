# 0082 Sections and persistent left rail

Status: decided, 2026-12-01.

Context: the full-width header split the sidebar from the top edge, the wordmark disappeared when the menu closed, and Settings was a single icon at the foot of the Projects drawer that vanished whenever the menu was hidden. Neither core nor plugins had a way to register another top-level destination with its own sidebar items and content area.

Decision:
- **Sections.** Top-level destinations in the left navigation are called **sections**, led by built-in Projects (`top`) and Settings (`bottom`), plus plugin-contributed sections.
- **Unified left column and content-only header.** The left navigation column (`menu` colour) runs full height above the footer (`chrome`), holding a brand row (plain `yaa` wordmark and collapse button when open, centered merge mark when collapsed) above a persistent `44px` (`size.rail`) section rail and the active section's drawer. The header sits over the content column only (`surface` colour), leading with the expand button when the drawer is hidden, followed by breadcrumbs and right-end controls (`ViewBar` in Projects, or a plugin section's controls).
- **Leader group `leader tab` (`Space` then `⇥`).** Lists `+sections` with positional slots `1` to `9`, `⇥` for previous section, `g` for the palette picker, `[` and `]` to step through the rail, `p` for Projects, and `s` for Settings.
- **Plugin section API.** Plugins contribute `contributes.sections` and `command.section` in `plugin.json`, export `PluginUi.sections` receiving `SectionContext` (`menu` and `headerEnd` portal attachments, `setCrumbs`, `commands`, `list`, `pick`, `settings`, app-wide `storage` in `plugin_app_storage`, and read-only `projects` access).

Consequences: Settings and plugin sections stay reachable via the rail and `leader tab` even when the drawer is collapsed (`Ctrl B`), `"Back to app"` is removed from the Settings drawer, and focus contexts use `section.id` instead of `settings.open`.
