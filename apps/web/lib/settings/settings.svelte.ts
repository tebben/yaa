import Bell from "@lucide/svelte/icons/bell";
import Bot from "@lucide/svelte/icons/bot";
import Download from "@lucide/svelte/icons/download";
import Folder from "@lucide/svelte/icons/folder";
import FolderGit2 from "@lucide/svelte/icons/folder-git-2";
import Keyboard from "@lucide/svelte/icons/keyboard";
import Palette from "@lucide/svelte/icons/palette";
import Plug from "@lucide/svelte/icons/plug";
import Search from "@lucide/svelte/icons/search";
import Server from "@lucide/svelte/icons/server";
import Settings from "@lucide/svelte/icons/settings";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { pluginFileUrl } from "@yaa/contracts/app-urls";
import { errorMessage } from "@yaa/contracts/errors";
import type { NotificationSound } from "@yaa/contracts/notifications";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { Project } from "@yaa/contracts/projects";
import type { Disposable } from "@yaa/contracts/protocol";
import {
	coreSettings,
	type SettingsState,
	type ViewNames,
} from "@yaa/contracts/settings";
import type { IconSource } from "@yaa/ui";
import { SvelteMap } from "svelte/reactivity";
import * as z from "zod";
import type { CoreConnection } from "../core-connection.ts";
import type { ProjectConnectors } from "../overview/index.ts";
import type { Crumb } from "../shell/crumb.ts";
import { createAgents } from "./agents.svelte.ts";
import { appearanceVariables } from "./appearance.ts";
import { createBackground } from "./background.svelte.ts";
import { createConnectors } from "./connectors.svelte.ts";
import { coreSettingsSections } from "./core-sections.ts";
import { styleFrames } from "./frame-style.ts";
import {
	corePages,
	pluginPages,
	projectPages,
	type SettingsPage,
	searchSettings,
} from "./settings-pages.ts";
import { themeKey } from "./theme-choices.ts";
import { createThemes } from "./themes.svelte.ts";

export type SettingsValues = Readonly<Record<string, unknown>>;

type SettingsOptions = {
	core: CoreConnection;
	manifests: Promise<readonly PluginManifest[]>;
	onManifestsChanged?: (
		listener: (plugins: readonly PluginManifest[]) => void,
	) => void;
	report(message: string): void;
	// Runs after the appearance settings changed the tokens, for what reads
	// them once, such as the dock grid's gaps.
	restyle(): void;
	activeWorktree(): string | undefined;
	openTerminal(worktree: string, terminal: string): void;
	// The listed projects, which each have a page.
	projects(): readonly Project[];
	projectConnectors: ProjectConnectors;
	// Plays a notification's sound, at a volume from 0 to 100.
	playSound(sound: NotificationSound, volume: number): void;
};

const appearance = z.object(coreSettings).pick({
	"appearance.theme": true,
	"appearance.followSystem": true,
	"appearance.lightTheme": true,
	"appearance.customAccent": true,
	"appearance.accent": true,
	"appearance.monoFileIcons": true,
	"appearance.textSize": true,
	"appearance.uiFont": true,
	"appearance.codeFont": true,
	"appearance.panelGap": true,
	"appearance.panelRadius": true,
	"appearance.focusEdge": true,
	"appearance.dimInactive": true,
});

const coreIcons: Record<string, IconSource> = {
	agents: Bot,
	connectors: Plug,
	appearance: Palette,
	worktrees: FolderGit2,
	notifications: Bell,
	keyboard: Keyboard,
	updates: Download,
	background: Server,
	generate: Sparkles,
};

// The settings: what settings.json resolves to, with the changes on their
// way to it, applied to the page's tokens and handed to plugin panels; and
// the settings screen, its pages and its search
// (docs/spec/11-platform-services.md).
export const createSettings = ({
	core,
	manifests,
	onManifestsChanged,
	report,
	restyle,
	activeWorktree,
	openTerminal,
	projects,
	projectConnectors,
	playSound,
}: SettingsOptions) => {
	const { client, onRestart } = core;
	let state = $state<SettingsState>();
	// Changes sent to core, shown until core has written them.
	const pending = new SvelteMap<string, unknown>();
	// Values shown without writing them, such as the theme selected in the
	// theme picker.
	const previews = new SvelteMap<string, unknown>();
	const saved = $derived<SettingsValues | undefined>(
		state && { ...state.values, ...Object.fromEntries(pending) },
	);
	const values = $derived<SettingsValues | undefined>(
		saved && { ...saved, ...Object.fromEntries(previews) },
	);
	const listeners = new Set<(values: SettingsValues) => void>();
	// The variables set the last time, to take out the ones no longer set.
	let applied: readonly string[] = [];

	// Whether the system is in dark mode, which the app follows when its
	// setting says so.
	const systemScheme = window.matchMedia("(prefers-color-scheme: dark)");
	let systemDark = $state(systemScheme.matches);
	// Waits for the theme files too, so a theme from one shows without the
	// base theme first.
	const apply = () => {
		if (values === undefined || !themes.ready) return;
		const root = document.documentElement;
		const chosen = appearance.parse(values);
		const variables = appearanceVariables(
			chosen,
			themes.theme(
				chosen[themeKey(chosen["appearance.followSystem"], systemDark)],
			),
		);
		for (const name of applied) {
			if (!(name in variables)) root.style.removeProperty(`--${name}`);
		}
		for (const [name, value] of Object.entries(variables)) {
			root.style.setProperty(`--${name}`, value);
		}
		applied = Object.keys(variables);
		styleFrames();
		restyle();
		for (const listener of listeners) listener(values);
	};
	const themes = createThemes({ core, report, onChange: () => apply() });
	systemScheme.addEventListener("change", ({ matches }) => {
		systemDark = matches;
		apply();
	});
	const take = (next: SettingsState) => {
		state = next;
		apply();
	};
	// Plugin panels render once the first read is in, so a panel's `watch`
	// hears the settings before the panel shows.
	const loaded = Promise.withResolvers<void>();
	// Read at start and again from a restarted core, whose changes while it
	// was down sent no events.
	const read = () => {
		client.request("settings.get", {}).then(
			(next) => {
				take(next);
				loaded.resolve();
			},
			(reason: unknown) => {
				report(`Settings unreadable: ${errorMessage(reason)}`);
			},
		);
	};
	read();
	onRestart(read);
	client.subscribe("settings.changed", take);

	const basePages = corePages(coreSettingsSections, coreSettings);
	let plugins = $state<readonly SettingsPage[]>([]);
	const pages = $derived<readonly SettingsPage[]>([
		...basePages,
		...plugins,
		...projectPages(projects()),
	]);
	const agents = createAgents({
		client,
		manifests,
		...(onManifestsChanged === undefined ? {} : { onManifestsChanged }),
	});
	const background = createBackground(client);
	const connectors = createConnectors({
		client,
		manifests,
		...(onManifestsChanged === undefined ? {} : { onManifestsChanged }),
		activeWorktree,
		openTerminal,
		report,
	});
	const updatePages = (manifests: readonly PluginManifest[]) => {
		plugins = pluginPages(manifests);
	};
	manifests.then(
		updatePages,
		// The plugins report an unreachable core.
		() => undefined,
	);
	onManifestsChanged?.(updatePages);
	let pageId = $state("appearance");
	let query = $state("");
	const page = $derived(pages.find(({ id }) => id === pageId) ?? pages[0]);
	const iconOf = (page: SettingsPage): IconSource =>
		page.project !== undefined
			? Folder
			: page.plugin === undefined
				? (coreIcons[page.id] ?? Settings)
				: page.plugin.icon === undefined
					? Settings
					: pluginFileUrl(page.plugin.id, page.plugin.icon);

	return {
		// Which views the header shows the names of.
		get viewNames(): ViewNames {
			const setting = coreSettings["appearance.viewNames"];
			return values === undefined
				? setting.parse(undefined)
				: setting.parse(values["appearance.viewNames"]);
		},
		// The open left menu's title; an empty value keeps the wordmark.
		get menuTitle(): string {
			const setting = coreSettings["appearance.title"];
			const title =
				values === undefined
					? setting.parse(undefined)
					: setting.parse(values["appearance.title"]);
			return title.trim() || "yaa!";
		},
		// Whether the left menu shows a folder icon before each project.
		get projectIcons(): boolean {
			const setting = coreSettings["appearance.projectIcons"];
			return values === undefined
				? setting.parse(undefined)
				: setting.parse(values["appearance.projectIcons"]);
		},
		// Whether directional focus keys enter the header and footer.
		get focusHeaderFooter(): boolean {
			const setting = coreSettings["appearance.focusHeaderFooter"];
			return values === undefined
				? setting.parse(undefined)
				: setting.parse(values["appearance.focusHeaderFooter"]);
		},
		// Whether the core runs on when the window closes, as the settings
		// say now.
		get keepsRunning(): boolean {
			return (["service.keepRunning", "service.startAtLogin"] as const).some(
				(key) => coreSettings[key].parse(values?.[key]),
			);
		},
		agents,
		connectors,
		background,
		projectConnectors,
		themes,
		// The setting the theme picker sets now: the light theme while the app
		// follows a light system.
		get themeKey() {
			return themeKey(
				coreSettings["appearance.followSystem"].parse(
					values?.["appearance.followSystem"],
				),
				systemDark,
			);
		},
		loaded: loaded.promise,
		get values() {
			return values;
		},
		// The values without the previews: what is chosen.
		get saved() {
			return saved;
		},
		get problems() {
			return state?.problems ?? [];
		},
		get pages() {
			return pages;
		},
		get page() {
			return page;
		},
		// The pages the screen shows: the chosen one, or what the search found.
		get shown(): readonly SettingsPage[] {
			if (query.trim() !== "") return searchSettings(pages, query);
			return page === undefined ? [] : [page];
		},
		get query() {
			return query;
		},
		set query(text: string) {
			query = text;
		},
		iconOf,
		show(id?: string) {
			if (id !== undefined) pageId = id;
			query = "";
		},
		// The header's path while the Settings section is active.
		get crumbs(): Crumb[] {
			const root = { icon: Settings, label: "Settings" };
			if (query.trim() !== "") return [root, { icon: Search, label: "Search" }];
			return page === undefined
				? [root]
				: [root, { icon: iconOf(page), label: page.title }];
		},
		// Writes a setting; the page shows it at once.
		set(key: string, value: unknown) {
			previews.delete(key);
			pending.set(key, value);
			apply();
			// Core sends the written file's state before it answers, so the
			// change is in `state` by the time it leaves `pending`. A later
			// change to the same setting stays until its own answer.
			const settled = () => {
				if (pending.get(key) !== value) return;
				pending.delete(key);
				apply();
			};
			client
				.request("settings.set", { key, value })
				.then(settled, (reason: unknown) => {
					settled();
					report(`Setting not saved: ${errorMessage(reason)}`);
				});
		},
		// Shows a value without writing it, such as a colour while it is picked,
		// until the setting is set or the preview ends.
		preview(key: string, value: unknown) {
			if (values?.[key] === value) return;
			previews.set(key, value);
			apply();
		},
		endPreview(key: string) {
			if (previews.delete(key)) apply();
		},
		// Plays a sound as a notification would, at the chosen volume.
		playSound(sound: NotificationSound) {
			playSound(
				sound,
				coreSettings["notifications.volume"].parse(
					values?.["notifications.volume"],
				),
			);
		},
		// Calls `listener` with every setting's value, now when they are read
		// and after each change.
		watch(listener: (values: SettingsValues) => void): Disposable {
			listeners.add(listener);
			if (values !== undefined) listener(values);
			return { dispose: () => listeners.delete(listener) };
		},
	};
};

export type SettingsController = ReturnType<typeof createSettings>;
