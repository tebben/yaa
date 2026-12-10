import type { PluginManifest } from "@yaa/contracts/plugin-manifest";

// What the renderer has of a plugin when core reports it anew.
export type PluginNow = {
	// Undefined for a plugin the renderer has not seen.
	manifest: PluginManifest | undefined;
	revision: number | undefined;
	// The revision of its loaded UI module, if one is loaded.
	loadedRevision: number | undefined;
	// Whether one of its views is mounted.
	open: boolean;
};

// What to do with a plugin core reports: load its new UI and swap it into
// the views that show it, or keep the UI and take the new manifest when it
// changed (docs/spec/03-plugins.md, hot reload).
export type PluginStep =
	| { kind: "swap" }
	| {
			kind: "keep";
			// The plugin no longer has a UI: unload the module it had.
			dropModule: boolean;
			changed: boolean;
			// A past UI error no longer holds: the UI is gone or rebuilt.
			clearError: boolean;
	  };

export const pluginStep = (
	now: PluginNow,
	next: { manifest: PluginManifest; revision: number },
): PluginStep => {
	const loaded = now.loadedRevision !== undefined;
	if (
		next.manifest.ui !== undefined &&
		(loaded || now.open) &&
		now.loadedRevision !== next.revision
	) {
		return { kind: "swap" };
	}
	const revisionChanged = now.revision !== next.revision;
	const changed =
		now.manifest === undefined ||
		revisionChanged ||
		JSON.stringify(now.manifest) !== JSON.stringify(next.manifest);
	return {
		kind: "keep",
		dropModule: next.manifest.ui === undefined && loaded,
		changed,
		clearError: changed && (next.manifest.ui === undefined || revisionChanged),
	};
};
