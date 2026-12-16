import Bell from "@lucide/svelte/icons/bell";
import Blocks from "@lucide/svelte/icons/blocks";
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
	originAt,
	type SettingChange,
	type SettingOrigin,
	type SettingsAt,
	type SettingsState,
	type ViewNames,
	valuesAt,
} from "@yaa/contracts/settings";
import type { IconSource } from "@yaa/ui";
import { untrack } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import * as z from "zod";
import type { CoreConnection } from "../core-connection.ts";
import type { ProjectConnectors } from "../overview/index.ts";
import type { Crumb } from "../shell/crumb.ts";
import { createAgents } from "./agents.svelte.ts";
import { appearanceVariables } from "./appearance.ts";
import { createBackground } from "./background.svelte.ts";
import { createConnectors } from "./connectors.svelte.ts";
import { createContextLists } from "./context-lists.svelte.ts";
import { coreSettingsSections } from "./core-sections.ts";
import { styleFrames } from "./frame-style.ts";
import { createModels } from "./models.svelte.ts";
import { createServers } from "./servers.svelte.ts";
import {
	narrowerScope,
	placeOf,
	type ScopePlace,
	type SettingsScope,
	scopeAt,
	scopeLayer,
	withChange,
} from "./settings-layers.ts";
import {
	corePages,
	keepSettings,
	pagesReach,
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
	"mcp-skills": Blocks,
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
	// Changes sent to core, shown until core has written them, in the order
	// they were made.
	const pending = new SvelteMap<number, SettingChange>();
	let changes = 0;
	const optimistic = $derived(
		state && [...pending.values()].reduce(withChange, state),
	);
	// Values shown without writing them, such as the theme selected in the
	// theme picker.
	const previews = new SvelteMap<string, unknown>();
	// Where the app is: the open worktree and its project, whose settings
	// are in use.
	const active = $derived(placeOf(projects(), activeWorktree()));
	const saved = $derived<SettingsValues | undefined>(
		optimistic && valuesAt(optimistic, scopeAt("worktree", active)),
	);
	const values = $derived<SettingsValues | undefined>(
		saved && { ...saved, ...Object.fromEntries(previews) },
	);
	// The settings screen's scope as chosen, and the project and worktree it
	// was moved to; by default the open worktree's. A page shows it only as
	// far as its settings reach (`scope` below).
	let chosen = $state<SettingsScope>("app");
	let picked = $state<{ project?: string; worktree?: string }>({});
	let onlySetHere = $state(false);
	let picking = $state<"project" | "worktree">();
	let selected = $state<string>();
	// The row a link asked the screen to bring into view, until it has.
	let revealing = $state<string>();
	const scopePlace = $derived.by<ScopePlace>(() => {
		const all = projects();
		const project =
			all.find(({ id }) => id === (picked.project ?? active.project?.id)) ??
			all[0];
		if (project === undefined)
			return { project: undefined, worktree: undefined };
		const wanted = picked.worktree ?? active.worktree?.id;
		const worktree =
			project.worktrees.find(({ id }) => id === wanted) ?? project.worktrees[0];
		return {
			project: { id: project.id, name: project.name },
			worktree: worktree && { id: worktree.id, branch: worktree.branch },
		};
	});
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
	// Takes a setting out of the screen's scope, so the layer below
	// applies; in settings.json, its default does.
	const reset = (key: string, fallback: unknown) => {
		const layer = scopeLayer(scope, scopePlace);
		write(
			layer === undefined
				? { key, value: fallback }
				: { key, value: undefined, layer },
		);
	};
	const settingOf = (key: string | undefined) =>
		key === undefined
			? undefined
			: pages
					.flatMap(({ groups }) => groups)
					.flatMap(({ settings }) => settings)
					.find((setting) => setting.key === key);
	// Where the value of `key` in use at the screen's scope comes from.
	const originOf = (key: string): SettingOrigin =>
		optimistic === undefined
			? "default"
			: originAt(optimistic, key, scopeAt(scope, scopePlace));
	// Sends a change to core; the page shows it until core has written it.
	const write = (change: SettingChange) => {
		previews.delete(change.key);
		changes += 1;
		const id = changes;
		pending.set(id, change);
		apply();
		// Core sends the written file's state before it answers, so the
		// change is in `state` by the time it leaves `pending`.
		const settled = () => {
			pending.delete(id);
			apply();
		};
		client.request("settings.set", change).then(settled, (reason: unknown) => {
			settled();
			report(`Setting not saved: ${errorMessage(reason)}`);
		});
	};
	// The settings in use change with the open worktree.
	$effect.root(() => {
		$effect(() => {
			scopeAt("worktree", active);
			untrack(apply);
		});
	});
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
	// Every project has a page of what only a project chooses.
	const pages = $derived<readonly SettingsPage[]>([
		...basePages,
		...plugins,
		...projectPages(projects()),
	]);
	const agents = createAgents({
		client,
		manifests,
		...(onManifestsChanged === undefined ? {} : { onManifestsChanged }),
		activeWorktree,
		openTerminal,
		report,
	});
	const servers = createServers(client);
	const context = createContextLists({
		core,
		worktree: () => scopePlace.worktree?.id,
		// A project's own page counts what the project sets.
		layer: () => (page?.project === undefined ? scope : "project"),
		providers: () => agents.listed,
	});
	const models = createModels({ agents, servers });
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
	// What the page or the search shows, and how far its settings reach.
	const listed = $derived(
		query.trim() !== ""
			? searchSettings(pages, query)
			: page === undefined
				? []
				: [page],
	);
	const reach = $derived(pagesReach(listed));
	const scope = $derived(narrowerScope(chosen, reach));
	const scopeValues = $derived<SettingsValues | undefined>(
		optimistic && {
			...valuesAt(optimistic, scopeAt(scope, scopePlace)),
			...Object.fromEntries(previews),
		},
	);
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
		servers,
		models,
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
		// The problems of the file the screen's scope writes.
		get scopeProblems() {
			const layer = scopeLayer(scope, scopePlace);
			if (layer === undefined) return state?.problems ?? [];
			const group = layer.kind === "project" ? "projects" : "worktrees";
			return state?.[group][layer.id]?.problems ?? [];
		},
		get pages() {
			return pages;
		},
		get page() {
			return page;
		},
		// The pages the screen shows: the chosen one, or what the search found.
		// A page whose view lists its own rows keeps it; the view filters them.
		get shown(): readonly SettingsPage[] {
			return onlySetHere
				? listed.flatMap((page) =>
						page.viewSettings === undefined
							? keepSettings([page], ({ key }) => originOf(key) === scope)
							: [page],
					)
				: listed;
		},
		get query() {
			return query;
		},
		set query(text: string) {
			query = text;
		},
		iconOf,
		// Shows a page; a project's page moves the scope to its project, so
		// the scope tray and the strip name the project the page saves for.
		// `target` names a row to bring into view and focus: a setting's key,
		// or a row a page marks with `data-reveal`.
		show(id?: string, target?: string) {
			if (id !== undefined && id !== pageId) {
				pageId = id;
				selected = undefined;
			}
			if (target !== undefined) {
				selected = target;
				revealing = target;
			}
			const project = pages.find((page) => page.id === id)?.project;
			if (project !== undefined) {
				chosen = "project";
				picked = { project };
			}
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
		// The values in use at a project or worktree, and where one comes
		// from there.
		valuesAt: (at: SettingsAt) =>
			optimistic && {
				...valuesAt(optimistic, at),
				...Object.fromEntries(previews),
			},
		originAt: (key: string, at: SettingsAt): SettingOrigin =>
			optimistic === undefined ? "default" : originAt(optimistic, key, at),
		// Writes a change to its file; the page shows it at once.
		write,
		// Writes a setting to settings.json, such as from the theme picker or
		// a plugin's panel; the page shows it at once.
		set(key: string, value: unknown) {
			write({ key, value });
		},
		// The settings screen's scope: which file it shows and writes, at
		// which project and worktree.
		get scope() {
			return scope;
		},
		set scope(next: SettingsScope) {
			chosen = next;
		},
		// The most specific scope the page's settings may be set in; the
		// scope tray offers the scopes up to it.
		get reach() {
			return reach;
		},
		get scopePlace() {
			return scopePlace;
		},
		// Moves the screen to a scope; to the one it is at, opens the list to
		// pick another project or worktree.
		selectScope(next: SettingsScope) {
			if (narrowerScope(next, reach) !== next) return;
			if (next === scope && next !== "app") picking = next;
			else chosen = next;
		},
		// Which list of the scope tray is open.
		get picking() {
			return picking;
		},
		set picking(next: "project" | "worktree" | undefined) {
			picking = next;
		},
		// The projects whose issues the connector serves, for its card.
		trackedBy(connector: string): readonly { id: string; name: string }[] {
			return projects().filter(
				({ id }) => projectConnectors.config(id)?.issueTracker === connector,
			);
		},
		// The projects the scope tray picks from, and the scope project's
		// worktrees.
		get projectChoices(): readonly { id: string; name: string }[] {
			return projects();
		},
		get worktreeChoices(): readonly { id: string; branch: string }[] {
			return (
				projects().find(({ id }) => id === scopePlace.project?.id)?.worktrees ??
				[]
			);
		},
		pickProject(id: string) {
			picked = { project: id };
		},
		pickWorktree(id: string) {
			picked = { ...picked, worktree: id };
		},
		// The values the screen shows: those in use at its scope.
		get scopeValues() {
			return scopeValues;
		},
		// Where the value of `key` in use at the screen's scope comes from.
		originOf,
		// The value each file has for `key`, for the screen's details.
		layersOf(key: string) {
			const at = scopeAt("worktree", scopePlace);
			const own = (values: Readonly<Record<string, unknown>> | undefined) =>
				values !== undefined && Object.hasOwn(values, key)
					? { value: values[key] }
					: undefined;
			return {
				worktree: own(
					at.worktree === undefined
						? undefined
						: optimistic?.worktrees[at.worktree]?.values,
				),
				project: own(
					at.project === undefined
						? undefined
						: optimistic?.projects[at.project]?.values,
				),
				app: optimistic?.set.includes(key)
					? { value: optimistic.values[key] }
					: undefined,
			};
		},
		// Writes a setting to the screen's scope.
		change(key: string, value: unknown) {
			const layer = scopeLayer(scope, scopePlace);
			write(layer === undefined ? { key, value } : { key, value, layer });
		},
		reset,
		// The selected setting's listing, for the screen's details.
		get selectedSetting() {
			return settingOf(selected);
		},
		// Takes the selected setting out of the screen's scope, as its row's
		// reset does.
		resetSelected() {
			const found = settingOf(selected);
			if (found === undefined) context.reset(selected);
			else if (originOf(found.key) === scope) {
				reset(found.key, found.spec.default);
			}
		},
		// The MCP and skills page's lists.
		context,
		// The folder of settings.json, and of the projects' and worktrees'
		// files beside it.
		get dir() {
			return state?.dir;
		},
		// Whether the screen lists only what its scope sets.
		get onlySetHere() {
			return onlySetHere;
		},
		set onlySetHere(next: boolean) {
			onlySetHere = next;
		},
		// The row a link asked for, until the screen has shown it.
		get revealing() {
			return revealing;
		},
		revealed() {
			revealing = undefined;
		},
		// The setting the screen's details are about.
		get selected() {
			return selected;
		},
		set selected(key: string | undefined) {
			selected = key;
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
