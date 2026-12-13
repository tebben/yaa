import { kbCommandScript } from "@yaa/core/service";
import { describe, expect, it } from "vitest";

describe("kbCommandScript", () => {
	it("runs the bundle with yaa's program in Node mode", () => {
		const script = kbCommandScript({
			program: "/home/me/yaa.AppImage",
			script: "/home/me/.config/yaa/bin/yaa-kb.js",
			dataDir: "/home/me/.config/yaa",
			app: ["/home/me/yaa.AppImage"],
		});
		expect(script.split("\n")).toEqual([
			"#!/bin/sh",
			"# yaa-kb: yaa's knowledge base from the command line. Written by yaa;",
			"# installing it again from yaa replaces it.",
			"export YAA_DATA_DIR='/home/me/.config/yaa'",
			`export YAA_APP='["/home/me/yaa.AppImage"]'`,
			`ELECTRON_RUN_AS_NODE=1 exec '/home/me/yaa.AppImage' '/home/me/.config/yaa/bin/yaa-kb.js' "$@"`,
			"",
		]);
	});

	it("quotes a path with a single quote in it", () => {
		expect(
			kbCommandScript({
				program: "/opt/it's/yaa",
				script: "/s.js",
				dataDir: "/d",
				app: ["/opt/it's/yaa"],
			}),
		).toContain(`exec '/opt/it'\\''s/yaa' '/s.js'`);
	});
});
