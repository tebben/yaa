import { describe, expect, it } from "vitest";
import {
	pluginManifest,
	pluginSettingDefinitions,
} from "../plugin-manifest.ts";
import {
	coreSettings,
	originAt,
	settingChange,
	settingSpec,
	settingSpecs,
	valuesAt,
} from "../settings.ts";

const withSettings = (settings: Record<string, unknown>) => ({
	id: "editor",
	version: "0.1.0",
	contributes: {
		settings: {
			title: "Editor",
			description: "The editor.",
			groups: [{ title: "Text", settings }],
		},
	},
});

const messages = (manifest: unknown) => {
	const result = pluginManifest.safeParse(manifest);
	return result.success
		? []
		: result.error.issues.map(({ message }) => message);
};

const fontSize = {
	type: "number",
	title: "Font size",
	default: 14,
	min: 8,
	max: 32,
	step: 1,
};

describe("setting specs", () => {
	it("rejects a default outside the range or the options", () => {
		expect(settingSpec.safeParse({ ...fontSize, default: 40 }).success).toBe(
			false,
		);
		const choice = {
			type: "choice",
			title: "Wrap",
			default: "maybe",
			options: [{ value: "on", label: "On" }],
		};
		expect(settingSpec.safeParse(choice).success).toBe(false);
	});

	it("gives every core setting a spec", () => {
		for (const schema of Object.values(coreSettings)) {
			expect(settingSpecs.get(schema)).toBeDefined();
		}
	});

	it("defaults the left menu title to yaa! and accepts an empty value", () => {
		const title = coreSettings["appearance.title"];
		expect(title.parse(undefined)).toBe("yaa!");
		expect(title.parse("")).toBe("");
	});
});

describe("plugin settings", () => {
	it("checks a contributed setting's value with its spec", () => {
		const manifest = pluginManifest.parse(
			withSettings({ "editor.fontSize": fontSize }),
		);
		const schema = pluginSettingDefinitions(manifest)["editor.fontSize"];
		expect(schema?.parse(undefined)).toBe(14);
		expect(schema?.safeParse(40).success).toBe(false);
		expect(schema && settingSpecs.get(schema)?.title).toBe("Font size");
	});

	it("requires keys in the plugin's namespace, and not core's", () => {
		expect(messages(withSettings({ "other.size": fontSize }))).toEqual([
			"Expected editor.<name>",
		]);
	});

	it("requires the switch a setting waits for in the same group", () => {
		expect(
			messages(
				withSettings({ "editor.fontSize": { ...fontSize, enabledBy: "x" } }),
			),
		).toEqual(["Expected a setting of this group"]);
	});

	it("gives Ctrl B to the app while the editor has focus", () => {
		const spec = settingSpecs.get(coreSettings["keyboard.editorAppKeys"]);
		expect(spec?.default).toContain("ctrl+b");
	});
});

describe("settings in layers", () => {
	it("takes a change without a value, which removes the setting", () => {
		// A value of undefined does not survive JSON, so it arrives absent.
		const sent = JSON.parse(JSON.stringify({ key: "a.one", value: undefined }));
		expect(settingChange.parse(sent)).toEqual({ key: "a.one" });
	});

	const state = {
		values: { "a.one": 1, "a.two": 2, "a.three": 3 },
		set: ["a.two"],
		projects: { p: { values: { "a.two": 20, "a.three": 30 }, problems: [] } },
		worktrees: { w: { values: { "a.three": 300 }, problems: [] } },
	};

	it("takes the worktree's over the project's over settings.json's", () => {
		expect(valuesAt(state, { project: "p", worktree: "w" })).toEqual({
			"a.one": 1,
			"a.two": 20,
			"a.three": 300,
		});
		expect(valuesAt(state, { project: "p" })).toEqual({
			"a.one": 1,
			"a.two": 20,
			"a.three": 30,
		});
		expect(valuesAt(state, {})).toEqual(state.values);
	});

	it("says where each value comes from", () => {
		const at = { project: "p", worktree: "w" };
		expect(originAt(state, "a.one", at)).toBe("default");
		expect(originAt(state, "a.two", at)).toBe("project");
		expect(originAt(state, "a.three", at)).toBe("worktree");
		expect(originAt(state, "a.two", {})).toBe("app");
	});
});
