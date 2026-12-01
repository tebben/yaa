// A new plugin's files, by their paths in its folder: a command in the
// backend and a panel, which an agent changes into what was asked for.
export const pluginTemplate = (
	id: string,
	title: string,
): Record<string, string> => {
	const manifest = {
		id,
		version: "0.1.0",
		main: "dist/main.js",
		ui: "dist/ui.js",
		styles: "dist/ui.css",
		contributes: {
			commands: [{ id: `${id}.run`, title: `${title}: run`, category: title }],
			panels: [{ id, title, category: "App", icon: "icon.svg" }],
		},
	};
	return {
		"plugin.json": `${JSON.stringify(manifest, null, "\t")}\n`,
		"icon.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>\n`,
		"main.ts": `import type { PluginBackend } from "@yaa/plugin-api";

export const activate: PluginBackend["activate"] = ({ commands, log }) => {
	commands.register("${id}.run", () => {
		log.info("${id} ran");
	});
};
`,
		"ui.ts": `import type { PluginUi } from "@yaa/plugin-api/ui";
import Panel from "./lib/Panel.svelte";

export const panels: PluginUi["panels"] = { "${id}": Panel };
`,
		"lib/Panel.svelte": `<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";

let { panel }: PanelProps = $props();
</script>

<div class="panel">
	<p>On {panel.worktree.branch}</p>
</div>

<style>
.panel {
	padding: var(--spacing-3);
	color: var(--color-text);
}
</style>
`,
	};
};
