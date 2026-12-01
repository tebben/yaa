import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginWatchEvent } from "@yaa/contracts/plugins";
import { afterEach, describe, expect, it } from "vitest";
import { buildPlugin } from "../index.ts";
import { startPluginWatcher } from "../watch.ts";

const makePlugin = async (root: string, id: string) => {
	const dir = join(root, id);
	await mkdir(join(dir, "lib"), { recursive: true });
	await writeFile(
		join(dir, "plugin.json"),
		JSON.stringify({
			id,
			version: "0.1.0",
			main: "dist/main.js",
			ui: "dist/ui.js",
			styles: "dist/ui.css",
			contributes: {
				commands: [{ id: `${id}.go`, title: "Go" }],
				panels: [
					{
						id,
						title: "Sample",
						category: "App",
						icon: "icon.svg",
					},
				],
			},
		}),
	);
	await writeFile(join(dir, "icon.svg"), "<svg></svg>");
	await writeFile(
		join(dir, "main.ts"),
		'export const activate = () => { console.log("v1"); };\n',
	);
	await writeFile(
		join(dir, "lib", "Panel.svelte"),
		`<script lang="ts">
let label = $state("v1");
</script>
<p class="box">{label}</p>
<style>
.box { color: red; }
</style>
`,
	);
	await writeFile(
		join(dir, "ui.ts"),
		`import Panel from "./lib/Panel.svelte";
export const panels = { ${id}: Panel };
`,
	);
	await buildPlugin(dir);
	return dir;
};

describe("startPluginWatcher", () => {
	const dirs: string[] = [];
	const closers: (() => Promise<void>)[] = [];

	afterEach(async () => {
		for (const close of closers.splice(0)) await close();
		for (const dir of dirs.splice(0)) {
			await rm(dir, { recursive: true, force: true });
		}
	});

	const nextEvent = (queue: PluginWatchEvent[], waiter: (() => void)[]) =>
		new Promise<PluginWatchEvent>((resolve, reject) => {
			const existing = queue.shift();
			if (existing !== undefined) {
				resolve(existing);
				return;
			}
			const timeout = setTimeout(
				() => reject(new Error("Timed out waiting for watch event")),
				5000,
			);
			waiter.push(() => {
				clearTimeout(timeout);
				const event = queue.shift();
				if (event !== undefined) resolve(event);
			});
		});

	it("builds a plugin at start, taking its imports from the modules folder", async () => {
		const root = await mkdtemp(join(tmpdir(), "yaa-watch-"));
		const modules = await mkdtemp(join(tmpdir(), "yaa-modules-"));
		dirs.push(root, modules);
		const dir = await makePlugin(root, "sample");
		await mkdir(join(modules, "offered"));
		await writeFile(
			join(modules, "offered", "index.js"),
			'export const word = "from-the-app";\n',
		);
		await writeFile(
			join(dir, "main.ts"),
			'import { word } from "offered";\nexport const activate = () => word;\n',
		);

		const events: PluginWatchEvent[] = [];
		const waiters: (() => void)[] = [];
		const watcher = await startPluginWatcher({
			dir: root,
			modulesDir: modules,
			buildAtStart: true,
			onEvent(event) {
				events.push(event);
				waiters.shift()?.();
			},
			onError(error) {
				throw error;
			},
		});
		closers.push(watcher.close);

		expect(await nextEvent(events, waiters)).toMatchObject({
			kind: "built",
			backendChanged: true,
		});
		expect(await readFile(join(dir, "dist", "main.js"), "utf8")).toContain(
			"from-the-app",
		);
	});

	it("incrementally rebuilds UI and CSS without marking backend changed, keeps old output on syntax error, and detects backend-only edits", async () => {
		const root = await mkdtemp(join(tmpdir(), "yaa-watch-"));
		dirs.push(root);
		const dir = await makePlugin(root, "sample");

		const events: PluginWatchEvent[] = [];
		const waiters: (() => void)[] = [];
		const watcher = await startPluginWatcher({
			dir: root,
			modulesDir: join(root, ".modules"),
			buildAtStart: false,
			onEvent(event) {
				events.push(event);
				waiters.shift()?.();
			},
			onError(error) {
				throw error;
			},
		});
		closers.push(watcher.close);

		// 1. UI + CSS edit: rebuilds UI and CSS, leaves backend unchanged.
		await writeFile(
			join(dir, "lib", "Panel.svelte"),
			`<script lang="ts">
let label = $state("v2");
</script>
<p class="box">{label}</p>
<style>
.box { color: blue; }
</style>
`,
		);
		const uiEdit = await nextEvent(events, waiters);
		expect(uiEdit).toEqual({
			kind: "built",
			folder: "sample",
			backendChanged: false,
			uiChanged: true,
			agentChanged: false,
		});
		const uiAfterV2 = await readFile(join(dir, "dist", "ui.js"), "utf8");
		const cssAfterV2 = await readFile(join(dir, "dist", "ui.css"), "utf8");
		expect(uiAfterV2).toContain("v2");
		expect(cssAfterV2).toContain("#00f");

		// 2. Broken Svelte syntax: reports failed and leaves dist/ui.js intact.
		await writeFile(
			join(dir, "lib", "Panel.svelte"),
			`<script lang="ts">\nconst broken = ;\n</script>\n<p>broken</p>\n`,
		);
		const failed = await nextEvent(events, waiters);
		expect(failed.kind).toBe("failed");
		expect(await readFile(join(dir, "dist", "ui.js"), "utf8")).toBe(uiAfterV2);

		// 3. Fix Svelte syntax: recovers cleanly.
		await writeFile(
			join(dir, "lib", "Panel.svelte"),
			`<script lang="ts">
let label = $state("v3");
</script>
<p class="box">{label}</p>
<style>
.box { color: green; }
</style>
`,
		);
		const fixed = await nextEvent(events, waiters);
		expect(fixed).toEqual({
			kind: "built",
			folder: "sample",
			backendChanged: false,
			uiChanged: true,
			agentChanged: false,
		});
		expect(await readFile(join(dir, "dist", "ui.js"), "utf8")).toContain("v3");
		expect(await readFile(join(dir, "dist", "ui.css"), "utf8")).toContain(
			"green",
		);

		// 4. Backend-only edit: marks backendChanged, not uiChanged.
		await writeFile(
			join(dir, "main.ts"),
			'export const activate = () => { console.log("v2-backend"); };\n',
		);
		const backendEdit = await nextEvent(events, waiters);
		expect(backendEdit).toEqual({
			kind: "built",
			folder: "sample",
			backendChanged: true,
			uiChanged: false,
			agentChanged: false,
		});
		expect(await readFile(join(dir, "dist", "main.js"), "utf8")).toContain(
			"v2-backend",
		);
	});
});
