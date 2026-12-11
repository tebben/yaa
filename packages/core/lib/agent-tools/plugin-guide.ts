// What an agent reads before it writes a plugin. The API's own types, with
// their comments, are the reference; this says how the parts fit.
export const pluginGuide = (
	userDir: string,
	modulesDir: string,
) => `# Writing a yaa plugin

A plugin adds panels, overlays, sections, footer items, scenes, commands, keys, settings, connectors or an agent provider to yaa. The user's plugins are folders in ${userDir}. yaa builds each one from its sources on every change and reloads it in the running app. Never build it yourself, and never edit its dist folder.

## Steps
1. plugin_scaffold makes a new folder with a working command and panel.
2. plugin_api_reference gives the types: part "backend" for main.ts, part "ui" for ui.ts and its components.
3. Edit the files with your own tools. Remove what the plugin does not need.
4. plugin_validate builds and reloads it and says what is wrong. Call it after every round of edits, and go on until it reports no problem.
5. plugin_logs shows what the plugin logged.

## Files
- plugin.json, the manifest: id (the folder's name), version, activationEvents ("onStartup" only if it must run before anything asks for it), main, ui and styles (the built files), contributes. Command, panel, overlay, section, footer item and scene ids are the plugin's id, or start with it and a dot. Panels declare scopes ("worktree", "project", or both; defaults to ["worktree"]); fullscreen: true lets a panel be shown full screen.
- main.ts, optional: the backend, run in a Node process. Exports activate(context). Its context provides connectors, secrets, app-wide storage, commands and programs. A view needs no backend for git, files, search, storage, connectors or terminals: its context has them.
- ui.ts, optional: exports panels, projectPanels, overlays, sections, footerItems and scenes, one Svelte 5 component per id the manifest contributes. A component gets its context as the "panel", "overlay", "section", "item" or "scene" prop. A scene draws over the whole window and lets clicks through, for something like a mascot.
- lib/: components (.svelte), rune modules (.svelte.ts) and plain modules. Relative imports keep their extension.

## Rules
- Import only @yaa/plugin-api, @yaa/contracts, @yaa/ui, @yaa/commands, @yaa/syntax, @lucide/svelte (one icon per import, as @lucide/svelte/icons/check), svelte and zod. Other packages need a node_modules in the plugin folder.
- Svelte runes only. Take components from @yaa/ui where one fits.
- Style in scoped <style> blocks with the theme's CSS variables, such as var(--color-text), var(--color-surface) and var(--spacing-3). No colour literals and no Tailwind classes.
- Commands are declared in the manifest and registered in activate (backend) or by the component (a command with "panel", "overlay", "section" or "scene"). Never add a key listener.
- Everything registered returns a disposable. Keep state in storage, not in module variables: a reload loses them.
- The API is unstable. If it lacks what the plugin needs, tell the user; do not work around it.

## Sources
The types and components above are in ${modulesDir}: @yaa/plugin-api, @yaa/contracts and @yaa/ui. Read them for the shapes the API types name.
`;
