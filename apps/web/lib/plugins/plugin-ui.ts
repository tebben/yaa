import { pluginFileUrl } from "@yaa/contracts/app-urls";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { PluginUi } from "@yaa/plugin-api/ui";
import { version as svelteVersion } from "svelte/package.json";
import * as z from "zod";

const isFunction = (value: unknown) => typeof value === "function";

// Only that each export is a function can be checked; that it is a component
// is the plugin build's promise.
const components = <C>() =>
	z.record(z.string(), z.custom<C>(isFunction, "Expected a component"));

// A plugin's built UI module.
const uiModule = z.object({
	svelteVersion: z.string(),
	panels: components<NonNullable<PluginUi["panels"]>[string]>().default({}),
	overlays: components<NonNullable<PluginUi["overlays"]>[string]>().default({}),
});

// The component of each contribution, which the module has to export.
const contributed = <C>(
	plugin: string,
	what: "panel" | "overlay",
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

const loadStylesheet = (href: string) =>
	new Promise<void>((resolve, reject) => {
		const link = document.createElement("link");
		link.rel = "stylesheet";
		link.href = href;
		link.onload = () => resolve();
		link.onerror = () => reject(new Error(`Could not load ${href}`));
		document.head.append(link);
	});

// Imports a plugin's UI module and its styles. It runs only on the Svelte it
// was built with: compiled components call Svelte's internals, which change
// between releases (docs/decisions/0015-plugin-ui-loading.md).
export const loadPluginUi = async ({
	id,
	ui,
	styles,
	contributes,
}: PluginManifest) => {
	if (ui === undefined) throw new Error(`Plugin ${id} has no UI module`);
	const module = uiModule.parse(
		await import(/* @vite-ignore */ pluginFileUrl(id, ui)),
	);
	if (module.svelteVersion !== svelteVersion) {
		throw new Error(
			`Plugin ${id} was built with Svelte ${module.svelteVersion} and the app runs ${svelteVersion}. Rebuild it with yaa-plugin-build, or pnpm run plugins:build for the built-in plugins.`,
		);
	}
	const panel = contributed(id, "panel", contributes.panels, module.panels);
	const overlay = contributed(
		id,
		"overlay",
		contributes.overlays,
		module.overlays,
	);
	if (styles !== undefined) await loadStylesheet(pluginFileUrl(id, styles));
	return { panel, overlay };
};

export type PluginUiModule = Awaited<ReturnType<typeof loadPluginUi>>;
