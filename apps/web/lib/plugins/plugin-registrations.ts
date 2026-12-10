import type { Disposable } from "@yaa/contracts/protocol";

// What a loaded plugin registers in the app, as one unit: its signature
// changes when the plugin hot reloads, and each step registers one part.
export type PluginRegistration = {
	id: string;
	signature: string;
	steps: readonly (() => Disposable)[];
};

// One registration per loaded plugin, undone and made again when a plugin
// hot reloads, and undone when it is removed
// (docs/decisions/0049-plugin-reload-restarts-the-host.md). A plugin whose
// step fails, as when its commands clash with another contributor's, loses
// all its parts; the others still register.
export const createPluginRegistrations = (
	failed: (plugin: string, error: unknown) => void,
) => {
	const registered = new Map<string, { signature: string; undo(): void }>();
	const undoAll = (parts: readonly Disposable[]) => {
		for (const part of parts.toReversed()) part.dispose();
	};
	return {
		sync(plugins: readonly PluginRegistration[]) {
			const present = new Set(plugins.map(({ id }) => id));
			for (const [id, entry] of [...registered]) {
				if (present.has(id)) continue;
				entry.undo();
				registered.delete(id);
			}
			for (const { id, signature, steps } of plugins) {
				const existing = registered.get(id);
				if (existing?.signature === signature) continue;
				existing?.undo();
				registered.delete(id);
				const parts: Disposable[] = [];
				try {
					for (const step of steps) parts.push(step());
				} catch (error) {
					undoAll(parts);
					failed(id, error);
					continue;
				}
				registered.set(id, { signature, undo: () => undoAll(parts) });
			}
		},
	};
};
