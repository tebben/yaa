import type { FileProblem } from "@yaa/contracts/file-problem";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { LoadedPlugin, PluginsState } from "@yaa/contracts/plugins";
import type { PluginUiError } from "./plugin-registry.svelte.ts";

export type PluginStatus =
	| { kind: "ok"; label: string }
	| {
			kind: "svelte-mismatch";
			builtVersion: string;
			appVersion: string;
			rebuildCommand: string;
			keptPrevious: boolean;
	  }
	| { kind: "refused"; problems: readonly FileProblem[] }
	| { kind: "error"; label: string; message: string; keptPrevious: boolean };

export type PluginSummary = {
	// Tells apart two folders of one name, one of which is refused.
	key: string;
	id: string;
	version: string | undefined;
	revision: number;
	devOnly: boolean;
	parts: readonly string[];
	status: PluginStatus;
};

const plural = (count: number, word: string) =>
	`${count} ${count === 1 ? word : `${word}s`}`;

const contributionParts = (manifest: PluginManifest): string[] => {
	const parts: string[] = [];
	if (manifest.main !== undefined) parts.push("Backend");
	if (manifest.ui !== undefined) parts.push("UI");
	if (manifest.agent !== undefined) parts.push("Agent");
	const { panels, overlays, scenes, footerItems, commands, providers } =
		manifest.contributes;
	if (panels.length > 0) parts.push(plural(panels.length, "panel"));
	if (overlays.length > 0) parts.push(plural(overlays.length, "overlay"));
	if (scenes.length > 0) parts.push(plural(scenes.length, "scene"));
	if (footerItems.length > 0) {
		parts.push(plural(footerItems.length, "footer item"));
	}
	if (commands.length > 0) parts.push(plural(commands.length, "command"));
	if (providers.length > 0) parts.push(plural(providers.length, "provider"));
	return parts;
};

const statusOf = (
	{ active, buildError, activationError }: LoadedPlugin,
	uiError: PluginUiError | undefined,
): PluginStatus => {
	if (buildError !== undefined) {
		return {
			kind: "error",
			label: "Build error",
			message: buildError,
			keptPrevious: true,
		};
	}
	if (uiError !== undefined) {
		if (uiError.kind === "svelte-mismatch") {
			return {
				kind: "svelte-mismatch",
				builtVersion: uiError.mismatch.builtVersion,
				appVersion: uiError.mismatch.appVersion,
				rebuildCommand: uiError.mismatch.rebuildCommand,
				keptPrevious: uiError.keptPrevious,
			};
		}
		if (uiError.kind === "load-error") {
			return {
				kind: "error",
				label: "UI load error",
				message: uiError.message,
				keptPrevious: uiError.keptPrevious,
			};
		}
		return {
			kind: "error",
			label: "Render error",
			message: uiError.message,
			keptPrevious: false,
		};
	}
	if (activationError !== undefined) {
		return {
			kind: "error",
			label: "Activation error",
			message: activationError,
			keptPrevious: false,
		};
	}
	return { kind: "ok", label: active ? "Active" : "Loaded" };
};

// Combines core's plugin state and renderer UI load/render errors for the
// Plugin Manager panel, placing plugins with problems first.
export const summarizePlugins = (
	state: PluginsState,
	uiError: (id: string) => PluginUiError | undefined,
): PluginSummary[] => {
	const refused: PluginSummary[] = state.refused.map(
		({ folder, path, problems }) => ({
			key: path,
			id: folder,
			version: undefined,
			revision: 0,
			devOnly: false,
			parts: [],
			status: { kind: "refused", problems },
		}),
	);
	const loaded: PluginSummary[] = state.plugins.map((entry) => ({
		key: entry.manifest.id,
		id: entry.manifest.id,
		version: entry.manifest.version,
		revision: entry.revision,
		devOnly: entry.manifest.devOnly === true,
		parts: contributionParts(entry.manifest),
		status: statusOf(entry, uiError(entry.manifest.id)),
	}));
	return [...refused, ...loaded].sort((a, b) => {
		const aBad = a.status.kind === "ok" ? 1 : 0;
		const bBad = b.status.kind === "ok" ? 1 : 0;
		return aBad - bBad || a.id.localeCompare(b.id);
	});
};
