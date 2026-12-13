import {
	autostartEntry,
	BACKGROUND_FLAG,
	loginProgram,
} from "@yaa/desktop/autostart";
import { describe, expect, it } from "vitest";

describe("loginProgram", () => {
	it("starts an AppImage by its own file", () => {
		expect(
			loginProgram("/tmp/.mount_yaa/yaa", { APPIMAGE: "/home/u/yaa.AppImage" }),
		).toBe("/home/u/yaa.AppImage");
	});

	it("starts an installed program by its path", () => {
		expect(loginProgram("/opt/yaa/yaa", {})).toBe("/opt/yaa/yaa");
	});
});

describe("autostartEntry", () => {
	it("starts the app in the background", () => {
		const entry = autostartEntry("yaa", "/opt/yaa/yaa");
		expect(entry).toContain(`Exec=/opt/yaa/yaa ${BACKGROUND_FLAG}`);
		expect(entry.startsWith("[Desktop Entry]\n")).toBe(true);
	});

	it("quotes a path with spaces and escapes what quotes reserve", () => {
		expect(autostartEntry("yaa", '/home/a b/y"a$a')).toContain(
			'Exec="/home/a b/y\\"a\\$a" --background',
		);
	});
});
