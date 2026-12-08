import { parseWhen } from "@yaa/commands/when";
import type { FileProblem } from "@yaa/contracts/file-problem";
import {
	type PluginManifest,
	pluginManifest,
} from "@yaa/contracts/plugin-manifest";
import type { PluginProblems } from "@yaa/contracts/plugins";
import { issueProblems } from "../settings/issue-problems.ts";
import { parseJson } from "../settings/parse-json.ts";

// A plugin folder as read from disk: its name, its full path and its
// plugin.json, if any.
export type PluginFolder = {
	folder: string;
	path: string;
	manifest: string | undefined;
};

// A plugin core can load, and the folder it is in.
export type ResolvedPlugin = { path: string; manifest: PluginManifest };

export type ResolvedPlugins = {
	plugins: ResolvedPlugin[];
	// Plugins that were refused, each with why.
	refused: PluginProblems[];
};

const manifestProblems = (
	{ folder, manifest }: PluginFolder,
	taken: {
		commands: Set<string>;
		panels: Set<string>;
		sections: Set<string>;
		providers: Set<string>;
		connectors: Set<string>;
		ids: Set<string>;
	},
): { manifest: PluginManifest } | { problems: FileProblem[] } => {
	const json = parseJson(manifest);
	if (json.kind === "empty") {
		return { problems: [{ path: [], message: "No plugin.json" }] };
	}
	if (json.kind === "invalid") return { problems: [json.problem] };
	const parsed = pluginManifest.safeParse(json.data);
	if (!parsed.success) return { problems: issueProblems([], parsed.error) };
	const plugin = parsed.data;
	const problems: FileProblem[] = [];
	if (plugin.id !== folder) {
		problems.push({
			path: ["id"],
			message: `Expected the folder's name, ${folder}`,
		});
	}
	if (taken.ids.has(plugin.id)) {
		problems.push({
			path: ["id"],
			message: `Plugin ${plugin.id} is loaded twice`,
		});
	}
	plugin.contributes.commands.forEach(({ id, when }, index) => {
		const at = ["contributes", "commands", index];
		if (taken.commands.has(id)) {
			problems.push({
				path: [...at, "id"],
				message: `Another plugin contributes ${id}`,
			});
		}
		const condition = when === undefined ? undefined : parseWhen(when);
		if (condition?.ok === false) {
			problems.push({ path: [...at, "when"], message: condition.message });
		}
	});
	plugin.contributes.keybindings.forEach(({ when }, index) => {
		const condition = when === undefined ? undefined : parseWhen(when);
		if (condition?.ok === false) {
			problems.push({
				path: ["contributes", "keybindings", index, "when"],
				message: condition.message,
			});
		}
	});
	plugin.contributes.menus.forEach(({ when }, index) => {
		const condition = when === undefined ? undefined : parseWhen(when);
		if (condition?.ok === false) {
			problems.push({
				path: ["contributes", "menus", index, "when"],
				message: condition.message,
			});
		}
	});
	plugin.contributes.panels.forEach(({ id }, index) => {
		if (taken.panels.has(id)) {
			problems.push({
				path: ["contributes", "panels", index, "id"],
				message: `Another plugin contributes ${id}`,
			});
		}
	});
	plugin.contributes.sections.forEach(({ id }, index) => {
		if (taken.sections.has(id)) {
			problems.push({
				path: ["contributes", "sections", index, "id"],
				message: `Another plugin contributes ${id}`,
			});
		}
	});
	plugin.contributes.providers.forEach(({ id }, index) => {
		if (taken.providers.has(id)) {
			problems.push({
				path: ["contributes", "providers", index, "id"],
				message: `Another plugin contributes ${id}`,
			});
		}
	});
	plugin.contributes.connectors.forEach(({ id }, index) => {
		if (taken.connectors.has(id)) {
			problems.push({
				path: ["contributes", "connectors", index, "id"],
				message: `Another plugin contributes ${id}`,
			});
		}
	});
	return problems.length > 0 ? { problems } : { manifest: plugin };
};

// Plugin folders to the plugins core loads. A plugin with any problem is
// refused whole, so nothing half-loaded reaches the renderer; the first of
// two plugins that claim the same id, command, panel, section, provider or
// connector wins.
export const resolvePlugins = (
	folders: readonly PluginFolder[],
): ResolvedPlugins => {
	const taken = {
		ids: new Set<string>(),
		commands: new Set<string>(),
		panels: new Set<string>(),
		sections: new Set<string>(),
		providers: new Set<string>(),
		connectors: new Set<string>(),
	};
	const plugins: ResolvedPlugin[] = [];
	const refused: PluginProblems[] = [];
	for (const { folder, path, manifest: text } of folders) {
		const result = manifestProblems({ folder, path, manifest: text }, taken);
		if ("problems" in result) {
			refused.push({ folder, path, problems: result.problems });
			continue;
		}
		const { manifest } = result;
		taken.ids.add(manifest.id);
		for (const { id } of manifest.contributes.commands) taken.commands.add(id);
		for (const { id } of manifest.contributes.panels) taken.panels.add(id);
		for (const { id } of manifest.contributes.sections) taken.sections.add(id);
		for (const { id } of manifest.contributes.providers) {
			taken.providers.add(id);
		}
		for (const { id } of manifest.contributes.connectors) {
			taken.connectors.add(id);
		}
		plugins.push({ path, manifest });
	}
	return { plugins, refused };
};

// Validates one plugin folder against the already-loaded plugins of every
// other folder, used when reloading a plugin.
export const resolveSinglePlugin = (
	folder: PluginFolder,
	others: readonly PluginManifest[],
): { manifest: PluginManifest } | { problems: FileProblem[] } => {
	const taken = {
		ids: new Set<string>(),
		commands: new Set<string>(),
		panels: new Set<string>(),
		sections: new Set<string>(),
		providers: new Set<string>(),
		connectors: new Set<string>(),
	};
	for (const other of others) {
		taken.ids.add(other.id);
		for (const { id } of other.contributes.commands) taken.commands.add(id);
		for (const { id } of other.contributes.panels) taken.panels.add(id);
		for (const { id } of other.contributes.sections) taken.sections.add(id);
		for (const { id } of other.contributes.providers) taken.providers.add(id);
		for (const { id } of other.contributes.connectors) {
			taken.connectors.add(id);
		}
	}
	return manifestProblems(folder, taken);
};

export type ManifestDiff = {
	changed: boolean;
	backendChanged: boolean;
	uiChanged: boolean;
	settingsChanged: boolean;
};

const backendSignature = (manifest: PluginManifest) =>
	JSON.stringify({
		main: manifest.main,
		activationEvents: manifest.activationEvents,
		commands: manifest.contributes.commands.filter(
			({ panel, overlay, section }) =>
				panel === undefined && overlay === undefined && section === undefined,
		),
		providers: manifest.contributes.providers,
		connectors: manifest.contributes.connectors,
	});

const uiSignature = (manifest: PluginManifest) =>
	JSON.stringify({
		ui: manifest.ui,
		styles: manifest.styles,
		panels: manifest.contributes.panels,
		overlays: manifest.contributes.overlays,
		sections: manifest.contributes.sections,
		commands: manifest.contributes.commands.filter(
			({ panel, overlay, section }) =>
				panel !== undefined || overlay !== undefined || section !== undefined,
		),
	});

// Tells which parts of a plugin changed between two valid manifests.
export const manifestChanges = (
	previous: PluginManifest,
	next: PluginManifest,
): ManifestDiff => ({
	changed: JSON.stringify(previous) !== JSON.stringify(next),
	backendChanged: backendSignature(previous) !== backendSignature(next),
	uiChanged: uiSignature(previous) !== uiSignature(next),
	settingsChanged:
		JSON.stringify(previous.contributes.settings) !==
		JSON.stringify(next.contributes.settings),
});

export const formatPluginProblems = (
	problems: readonly FileProblem[],
): string =>
	problems
		.map(({ path, message }) =>
			path.length === 0 ? message : `${path.join(".")}: ${message}`,
		)
		.join("\n");
