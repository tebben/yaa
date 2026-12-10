import { pluginManifest } from "@yaa/contracts/plugin-manifest";
import { coreSettings } from "@yaa/contracts/settings";
import { describe, expect, it } from "vitest";
import { editorSettings } from "../editor-options.ts";
import manifest from "../plugin.json" with { type: "json" };

const VIM_SETTINGS = [
	"keyboard.vim",
	"keyboard.vimEscape",
	"keyboard.vimEscapeTimeout",
] as const;

describe("editor settings", () => {
	it("reads every setting plugin.json declares, and the app's vim settings, from their defaults", () => {
		const { contributes } = pluginManifest.parse(manifest);
		const defaults = Object.fromEntries([
			...(contributes.settings?.groups ?? []).flatMap(({ settings }) =>
				Object.entries(settings).map(([key, spec]) => [key, spec.default]),
			),
			...VIM_SETTINGS.map((key) => [key, coreSettings[key].parse(undefined)]),
		]);
		expect(editorSettings.strict().safeParse(defaults).success).toBe(true);
		for (const { settings } of contributes.settings?.groups ?? []) {
			for (const [key, spec] of Object.entries(settings)) {
				if (spec.type !== "choice") continue;
				for (const { value } of spec.options) {
					const chosen = { ...defaults, [key]: value };
					expect(editorSettings.safeParse(chosen).success, value).toBe(true);
				}
			}
		}
	});

	it("wraps long lines at the panel edge by default", () => {
		const { contributes } = pluginManifest.parse(manifest);
		const wrap = (contributes.settings?.groups ?? [])
			.flatMap(({ settings }) => Object.entries(settings))
			.find(([key]) => key === "editor.wordWrap")?.[1];
		expect(wrap?.default).toBe("on");
	});
});
