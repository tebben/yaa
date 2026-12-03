import { linuxPasswordStore } from "@yaa/desktop/password-store";
import { describe, expect, it } from "vitest";

describe("linuxPasswordStore", () => {
	it("defaults to gnome-libsecret on Linux compositors Chromium does not recognize", () => {
		expect(
			linuxPasswordStore({
				platform: "linux",
				hasSwitch: false,
				env: { XDG_CURRENT_DESKTOP: "Hyprland" },
			}),
		).toBe("gnome-libsecret");

		expect(
			linuxPasswordStore({
				platform: "linux",
				hasSwitch: false,
				env: {},
			}),
		).toBe("gnome-libsecret");
	});

	it("defers to Chromium on recognized Linux desktops", () => {
		for (const desktop of ["GNOME", "ubuntu:GNOME", "KDE", "XFCE"]) {
			expect(
				linuxPasswordStore({
					platform: "linux",
					hasSwitch: false,
					env: { XDG_CURRENT_DESKTOP: desktop },
				}),
			).toBeUndefined();
		}

		expect(
			linuxPasswordStore({
				platform: "linux",
				hasSwitch: false,
				env: { DESKTOP_SESSION: "kde" },
			}),
		).toBeUndefined();
	});

	it("does nothing off Linux or when --password-store is already passed", () => {
		expect(
			linuxPasswordStore({
				platform: "darwin",
				hasSwitch: false,
				env: {},
			}),
		).toBeUndefined();

		expect(
			linuxPasswordStore({
				platform: "linux",
				hasSwitch: true,
				env: { XDG_CURRENT_DESKTOP: "Hyprland" },
			}),
		).toBeUndefined();
	});
});
