import { kbCommandScript } from "@yaa/core/service";
import { describe, expect, it } from "vitest";

describe("kbCommandScript", () => {
	it("runs the bundle with yaa's program in Node mode", () => {
		const script = kbCommandScript({
			program: "/home/me/yaa.AppImage",
			script: "/home/me/.config/yaa/bin/yaa-kb.js",
			dataDir: "/home/me/.config/yaa",
			app: ["/home/me/yaa.AppImage"],
			platform: "linux",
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
				platform: "linux",
			}),
		).toContain(`exec '/opt/it'\\''s/yaa' '/s.js'`);
	});

	it("is a batch file on Windows, its values escaped for cmd", () => {
		const script = kbCommandScript({
			program: "C:\\Users\\a&b\\yaa\\yaa.exe",
			script: "C:\\Users\\a&b\\yaa-kb.js",
			dataDir: "C:\\Users\\a&b\\AppData\\Roaming\\yaa",
			app: ["C:\\Users\\a&b\\yaa\\yaa.exe"],
			platform: "win32",
		});
		expect(script.split("\r\n")).toEqual([
			"@echo off",
			"rem yaa-kb: yaa's knowledge base from the command line. Written by yaa;",
			"rem installing it again from yaa replaces it.",
			"setlocal",
			"set YAA_DATA_DIR=C:\\Users\\a^&b\\AppData\\Roaming\\yaa",
			'set YAA_APP=["C:\\\\Users\\\\a^&b\\\\yaa\\\\yaa.exe"]',
			"set ELECTRON_RUN_AS_NODE=1",
			'"C:\\Users\\a&b\\yaa\\yaa.exe" "C:\\Users\\a&b\\yaa-kb.js" %*',
			"",
		]);
	});
});
