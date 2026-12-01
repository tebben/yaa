import { errorMessage } from "@yaa/contracts/errors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { MountedView, MountedViewState } from "../mounted-view.ts";
import type { PluginUiModule } from "./plugin-ui.ts";

// A view's context with its component, and what undoes the context.
type Opening<C, P extends Record<string, unknown>> = {
	context: C;
	component: Extract<MountedViewState<C, P>, { status: "ready" }>["component"];
	dispose(): void;
};

export type ViewRequest<C, P extends Record<string, unknown>> = {
	// The manifest of the plugin that contributes the view.
	plugin: PluginManifest;
	// The view's title in a manifest; undefined when it contributes it no
	// longer.
	title(manifest: PluginManifest): string | undefined;
	// Takes the view's component from the module, throwing when it has none,
	// and returns what opens the view with it. The previous opening is disposed
	// in between, so what they register does not clash.
	prepare(
		manifest: PluginManifest,
		module: PluginUiModule,
	): () => Opening<C, P>;
	// The plugin, or its contribution of the view, is gone.
	removed?(): void;
};

type ViewMountsOptions = {
	// Settles once views may render.
	ready(): Promise<unknown>;
	// The latest manifest of a plugin.
	manifest(id: string): PluginManifest | undefined;
	module(plugin: PluginManifest): Promise<{ module: PluginUiModule }>;
	renderFailed(plugin: string, error: unknown): void;
};

type Instance = {
	pluginId: string;
	apply(manifest: PluginManifest, module: PluginUiModule): void;
	fail(error: unknown): void;
	removed(): void;
};

// The plugin views on screen, of every kind: each loads its plugin's UI module
// when it opens and swaps to the new one on a hot reload.
export const createViewMounts = ({
	ready,
	manifest: latest,
	module: load,
	renderFailed,
}: ViewMountsOptions) => {
	const mounted = new Set<Instance>();
	let version = 0;

	const mount = <C, P extends Record<string, unknown>>({
		plugin,
		title,
		prepare,
		removed,
	}: ViewRequest<C, P>): MountedView<C, P> => {
		let state = $state.raw<MountedViewState<C, P>>({
			status: "loading",
			version: ++version,
			title: title(plugin) ?? plugin.id,
		});
		let opened: Opening<C, P> | undefined;
		let applied = false;
		let disposed = false;

		const cleanup = () => {
			opened?.dispose();
			opened = undefined;
		};

		const fail = (error: unknown) => {
			if (disposed) return;
			cleanup();
			state = {
				status: "error",
				version: ++version,
				title: state.title,
				message: errorMessage(error),
			};
		};

		const instance: Instance = {
			pluginId: plugin.id,
			fail,
			removed: () => removed?.(),
			apply(manifest, module) {
				if (disposed) return;
				const next = title(manifest);
				if (next === undefined) {
					instance.removed();
					return;
				}
				applied = true;
				let open: () => Opening<C, P>;
				try {
					open = prepare(manifest, module);
				} catch (error) {
					fail(error);
					return;
				}
				cleanup();
				opened = open();
				state = {
					status: "ready",
					version: ++version,
					title: next,
					context: opened.context,
					component: opened.component,
				};
			},
		};
		mounted.add(instance);

		ready()
			.then(() => load(latest(plugin.id) ?? plugin))
			.then(
				({ module }) => {
					// A hot reload may already have applied a newer version.
					if (!applied) instance.apply(latest(plugin.id) ?? plugin, module);
				},
				(error: unknown) => {
					if (!applied) fail(error);
				},
			);

		return {
			get state() {
				return state;
			},
			reportRenderError(error) {
				renderFailed(plugin.id, error);
			},
			dispose() {
				disposed = true;
				mounted.delete(instance);
				cleanup();
			},
		};
	};
	return {
		mount,
		// The views of a plugin that are open.
		of(pluginId: string) {
			const views = [...mounted].filter((view) => view.pluginId === pluginId);
			return {
				any: views.length > 0,
				apply(manifest: PluginManifest, module: PluginUiModule) {
					for (const view of views) view.apply(manifest, module);
				},
				fail(error: unknown) {
					for (const view of views) view.fail(error);
				},
				removed() {
					for (const view of views) view.removed();
				},
			};
		},
	};
};
