import { describe, expect, it } from "vitest";
import { pluginFileUrl } from "../app-urls.ts";
import { pluginsState } from "../plugins.ts";

describe("pluginFileUrl", () => {
	it("omits the version query for initial load and adds it for positive revisions", () => {
		expect(pluginFileUrl("hello", "dist/ui.js")).toBe(
			"yaa://plugins/hello/dist/ui.js",
		);
		expect(pluginFileUrl("hello", "dist/ui.js", 0)).toBe(
			"yaa://plugins/hello/dist/ui.js",
		);
		expect(pluginFileUrl("hello", "dist/ui.js", 3)).toBe(
			"yaa://plugins/hello/dist/ui.js?v=3",
		);
	});
});

describe("pluginsState", () => {
	it("accepts loaded plugins with optional errors and refused folders", () => {
		const parsed = pluginsState.parse({
			plugins: [
				{
					manifest: { id: "hello", version: "0.1.0", ui: "dist/ui.js" },
					revision: 2,
					active: true,
					buildError: "syntax error",
				},
			],
			refused: [
				{
					folder: "broken",
					path: "/plugins/broken",
					problems: [{ path: [], message: "No plugin.json" }],
				},
			],
			watching: true,
			hostStopped: false,
		});
		expect(parsed.plugins[0]?.revision).toBe(2);
		expect(parsed.refused[0]?.folder).toBe("broken");
	});

	it("rejects a negative revision", () => {
		expect(
			pluginsState.safeParse({
				plugins: [
					{
						manifest: { id: "hello", version: "0.1.0" },
						revision: -1,
						active: false,
					},
				],
				refused: [],
				watching: false,
				hostStopped: false,
			}).success,
		).toBe(false);
	});
});
