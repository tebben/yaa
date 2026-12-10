import { execFileSync } from "node:child_process";
import {
	environmentCommand,
	parseEnvironment,
	storedLoginEnvironment,
	storeLoginEnvironment,
	withLoginEnvironment,
	withoutAppImage,
} from "@yaa/desktop/environment";
import { describe, expect, it } from "vitest";

describe("the login shell's environment", () => {
	it("is read from between the marks, whatever the shell prints besides", () => {
		const printed = execFileSync(
			"/bin/sh",
			["-c", `echo hello; ${environmentCommand("mark")}; echo bye`],
			{ env: { PATH: "/usr/bin:/bin", TWO_LINES: "a\nb=c" } },
		).toString();
		expect(parseEnvironment(printed, "mark")).toMatchObject({
			PATH: "/usr/bin:/bin",
			TWO_LINES: "a\nb=c",
		});
	});

	it("is undefined when the shell printed only part of it", () => {
		expect(parseEnvironment("noise", "mark")).toBeUndefined();
		expect(parseEnvironment("markPATH=/bin\0", "mark")).toBeUndefined();
	});

	it("goes over the app's own, but for what is the shell's", () => {
		expect(
			withLoginEnvironment(
				{ PATH: "/bin", DISPLAY: ":0", PWD: "/" },
				{ PATH: "/home/me/bin:/bin", PWD: "/tmp", SHLVL: "2" },
			),
		).toEqual({ PATH: "/home/me/bin:/bin", DISPLAY: ":0", PWD: "/" });
	});
});

describe("withoutAppImage", () => {
	it("takes out what the launcher added", () => {
		expect(
			withoutAppImage({
				APPDIR: "/tmp/.mount_yaa",
				APPIMAGE: "/home/me/yaa.AppImage",
				PATH: "/tmp/.mount_yaa:/tmp/.mount_yaa/usr/sbin:/usr/bin",
				LD_LIBRARY_PATH: "/tmp/.mount_yaa/usr/lib",
				XDG_DATA_DIRS: "/tmp/.mount_yaa/usr/share/:/usr/share/",
				HOME: "/home/me",
			}),
		).toEqual({
			PATH: "/usr/bin",
			XDG_DATA_DIRS: "/usr/share/",
			HOME: "/home/me",
		});
	});

	it("leaves an environment outside an AppImage as it is", () => {
		const env = { PATH: "/usr/bin", ARGV0: "zsh" };
		expect(withoutAppImage(env)).toBe(env);
	});
});

describe("the login environment a launch keeps", () => {
	const variables = { PATH: "/home/me/.cargo/bin:/usr/bin" };

	it("is read back for the same shell", () => {
		const text = storeLoginEnvironment("/bin/zsh", variables);
		expect(storedLoginEnvironment(text, "/bin/zsh")).toEqual(variables);
	});

	it("is not used for another shell", () => {
		const text = storeLoginEnvironment("/bin/zsh", variables);
		expect(storedLoginEnvironment(text, "/bin/bash")).toBeUndefined();
	});

	it("is not used when it does not parse", () => {
		expect(storedLoginEnvironment("{", "/bin/zsh")).toBeUndefined();
		expect(
			storedLoginEnvironment('{"shell":"/bin/zsh"}', "/bin/zsh"),
		).toBeUndefined();
	});
});
