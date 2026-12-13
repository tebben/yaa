import { pluginFileUrl } from "@yaa/contracts/app-urls";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { PluginUi } from "@yaa/plugin-api/ui";
import { version as svelteVersion } from "svelte/package.json";
import * as z from "zod";

export const appSvelteVersion: string = svelteVersion;

export type SvelteMismatch = {
	plugin: string;
	builtVersion: string;
	appVersion: string;
	rebuildCommand: string;
};

export class SvelteVersionMismatchError extends Error {
	readonly mismatch: SvelteMismatch;

	constructor(mismatch: SvelteMismatch) {
		super(
			`Plugin ${mismatch.plugin} was built with Svelte ${mismatch.builtVersion} and the app runs ${mismatch.appVersion}. Rebuild it with ${mismatch.rebuildCommand}.`,
		);
		this.name = "SvelteVersionMismatchError";
		this.mismatch = mismatch;
	}
}

const isFunction = (value: unknown) => typeof value === "function";

// Only that each export is a function can be checked; that it is a component
// is the plugin build's promise.
const components = <C>() =>
	z.record(z.string(), z.custom<C>(isFunction, "Expected a component"));

// A plugin's built UI module.
const uiModule = z.object({
	svelteVersion: z.string(),
	panels: components<NonNullable<PluginUi["panels"]>[string]>().default({}),
	projectPanels: components<
		NonNullable<PluginUi["projectPanels"]>[string]
	>().default({}),
	overlays: components<NonNullable<PluginUi["overlays"]>[string]>().default({}),
	sections: components<NonNullable<PluginUi["sections"]>[string]>().default({}),
	footerItems: components<
		NonNullable<PluginUi["footerItems"]>[string]
	>().default({}),
	scenes: components<NonNullable<PluginUi["scenes"]>[string]>().default({}),
	workflowViews: components<
		NonNullable<PluginUi["workflowViews"]>[string]
	>().default({}),
});

// The component of each contribution, which the module has to export.
const contributed = <C>(
	plugin: string,
	what:
		| "panel"
		| "project panel"
		| "overlay"
		| "section"
		| "footer item"
		| "scene"
		| "workflow view",
	ids: readonly { id: string }[],
	exported: Readonly<Record<string, C>>,
) => {
	const found = new Map<string, C>();
	for (const { id } of ids) {
		const component = exported[id];
		if (component === undefined) {
			throw new Error(`Plugin ${plugin} exports no ${what} ${id}`);
		}
		found.set(id, component);
	}
	return (id: string): C => {
		const component = found.get(id);
		if (component === undefined) {
			throw new Error(`Plugin ${plugin} contributes no ${what} ${id}`);
		}
		return component;
	};
};

// Loads a stylesheet and returns a cleanup that removes its <link>. On error
// the element is removed immediately so failed reloads leave nothing behind.
const loadStylesheet = (href: string) =>
	new Promise<() => void>((resolve, reject) => {
		const link = document.createElement("link");
		link.rel = "stylesheet";
		link.href = href;
		link.onload = () => resolve(() => link.remove());
		link.onerror = () => {
			link.remove();
			reject(new Error(`Could not load ${href}`));
		};
		document.head.append(link);
	});

// Imports a plugin's UI module and its styles at `version`. It runs only on
// the Svelte it was built with: compiled components call Svelte's internals,
// which change between releases (docs/decisions/0015-plugin-ui-loading.md).
export const loadPluginUi = async (
	{ id, ui, styles, contributes }: PluginManifest,
	version?: number,
) => {
	if (ui === undefined) throw new Error(`Plugin ${id} has no UI module`);
	const module = uiModule.parse(
		await import(/* @vite-ignore */ pluginFileUrl(id, ui, version)),
	);
	if (module.svelteVersion !== svelteVersion) {
		throw new SvelteVersionMismatchError({
			plugin: id,
			builtVersion: module.svelteVersion,
			appVersion: svelteVersion,
			rebuildCommand: `yaa-plugin-build plugins/${id} (or pnpm run plugins:build)`,
		});
	}
	const panel = contributed(
		id,
		"panel",
		contributes.panels.filter(({ scopes }) => scopes.includes("worktree")),
		module.panels,
	);
	const projectPanel = contributed(
		id,
		"project panel",
		contributes.panels.filter(({ scopes }) => scopes.includes("project")),
		module.projectPanels,
	);
	const overlay = contributed(
		id,
		"overlay",
		contributes.overlays,
		module.overlays,
	);
	const section = contributed(
		id,
		"section",
		contributes.sections,
		module.sections,
	);
	const footerItem = contributed(
		id,
		"footer item",
		contributes.footerItems,
		module.footerItems,
	);
	const scene = contributed(id, "scene", contributes.scenes, module.scenes);
	const workflowView = contributed(
		id,
		"workflow view",
		contributes.workflowViews,
		module.workflowViews,
	);
	const removeStyles =
		styles === undefined
			? () => undefined
			: await loadStylesheet(pluginFileUrl(id, styles, version));
	return {
		panel,
		projectPanel,
		overlay,
		section,
		footerItem,
		scene,
		workflowView,
		removeStyles,
	};
};

export type PluginUiModule = Awaited<ReturnType<typeof loadPluginUi>>;
