// A plugin in the user's folder, which the app builds from its sources and
// runs: a backend command that imports one of the modules the app offers,
// and a panel with styles.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Connection } from "../cdp.ts";
import { poll } from "./app.ts";
import { ENTER, OPEN_PALETTE, PALETTE, press, type, waitFor } from "./page.ts";
import { DOCK } from "./panels.ts";

const FILES: Record<string, string> = {
	"plugin.json": JSON.stringify({
		id: "smoke-user",
		version: "0.1.0",
		main: "dist/main.js",
		ui: "dist/ui.js",
		styles: "dist/ui.css",
		contributes: {
			commands: [{ id: "smoke-user.log", title: "Log from my plugin" }],
			panels: [
				{
					id: "smoke-user",
					title: "My plugin",
					category: "App",
					icon: "icon.svg",
				},
			],
		},
	}),
	"icon.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
	"main.ts": `import { errorMessage } from "@yaa/contracts/errors";
import type { PluginBackend } from "@yaa/plugin-api";

export const activate: PluginBackend["activate"] = ({ commands, log }) => {
	commands.register("smoke-user.log", () => {
		log.info(errorMessage(new Error("Hello from the user's plugin")));
	});
};
`,
	"ui.ts": `import Panel from "./lib/Panel.svelte";

export const panels = { "smoke-user": Panel };
`,
	"lib/Panel.svelte": `<script lang="ts">
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import { Icon } from "@yaa/ui";
</script>

<p data-smoke-user><Icon icon={RefreshCw} /> Built from source</p>

<style>
p { color: var(--color-text); }
</style>
`,
};

// Written before the app starts, as a user's plugin is.
export const addUserPlugin = async (dataDir: string) => {
	for (const [name, contents] of Object.entries(FILES)) {
		const file = join(dataDir, "plugins", "smoke-user", name);
		await mkdir(dirname(file), { recursive: true });
		await writeFile(file, contents);
	}
};

const runCommand = async (page: Connection, title: string) => {
	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, title);
	await press(page, ENTER);
	await waitFor(page, `!${PALETTE}`);
};

export const useUserPlugin = async (page: Connection, logFile: string) => {
	await runCommand(page, "Log from my plugin");
	await poll("the user plugin's log line", async () =>
		(await readFile(logFile, "utf8")).includes("Hello from the user's plugin")
			? true
			: undefined,
	);
	await runCommand(page, "Go to My plugin panel");
	await waitFor(
		page,
		`(${DOCK}).querySelector("[data-smoke-user]")?.textContent.includes("Built from source")`,
	);
	// Closed again: it covers what the later steps look for.
	await runCommand(page, "Close panel");
	await waitFor(page, `!(${DOCK}).querySelector("[data-smoke-user]")`);
};
