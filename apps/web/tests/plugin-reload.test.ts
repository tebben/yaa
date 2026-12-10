import { pluginManifest } from "@yaa/contracts/plugin-manifest";
import { describe, expect, it } from "vitest";
import { type PluginNow, pluginStep } from "../plugin-reload.ts";

const withUi = pluginManifest.parse({
	id: "views",
	version: "1.0.0",
	ui: "dist/ui.js",
});
const withoutUi = pluginManifest.parse({ id: "views", version: "1.0.0" });

const seen = (now: Partial<PluginNow>): PluginNow => ({
	manifest: withUi,
	revision: 1,
	loadedRevision: undefined,
	open: false,
	...now,
});

describe("pluginStep", () => {
	it("swaps a loaded UI built anew", () => {
		expect(
			pluginStep(seen({ loadedRevision: 1 }), {
				manifest: withUi,
				revision: 2,
			}),
		).toEqual({ kind: "swap" });
	});

	it("loads the UI of a view mounted before its module", () => {
		expect(
			pluginStep(seen({ open: true }), { manifest: withUi, revision: 1 }),
		).toEqual({ kind: "swap" });
	});

	it("leaves a UI nothing loaded or shows for its first view", () => {
		expect(pluginStep(seen({}), { manifest: withUi, revision: 2 })).toEqual({
			kind: "keep",
			dropModule: false,
			changed: true,
			clearError: true,
		});
	});

	it("keeps a plugin nothing changed in", () => {
		expect(
			pluginStep(seen({ loadedRevision: 1 }), {
				manifest: withUi,
				revision: 1,
			}),
		).toEqual({
			kind: "keep",
			dropModule: false,
			changed: false,
			clearError: false,
		});
	});

	it("unloads the module of a plugin that dropped its UI", () => {
		expect(
			pluginStep(seen({ loadedRevision: 1 }), {
				manifest: withoutUi,
				revision: 1,
			}),
		).toEqual({
			kind: "keep",
			dropModule: true,
			changed: true,
			clearError: true,
		});
	});

	it("takes a new plugin's manifest", () => {
		expect(
			pluginStep(seen({ manifest: undefined, revision: undefined }), {
				manifest: withoutUi,
				revision: 1,
			}),
		).toMatchObject({ kind: "keep", changed: true });
	});
});
