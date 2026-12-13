import { programNames } from "@yaa/contracts/program-names";
import { describe, expect, it } from "vitest";

describe("programNames", () => {
	it("finds a program by its name alone outside Windows", () => {
		expect(programNames("git", "linux", ".EXE")).toEqual(["git"]);
	});

	it("tries each of PATHEXT's extensions on Windows", () => {
		expect(programNames("npm", "win32", ".EXE;.CMD")).toEqual([
			"npm.exe",
			"npm.cmd",
		]);
	});

	it("takes a name with one of the extensions as it is", () => {
		expect(programNames("ssh.EXE", "win32", ".EXE;.CMD")).toEqual(["ssh.EXE"]);
	});

	it("falls back to the system's extensions without PATHEXT", () => {
		expect(programNames("gh", "win32", undefined)).toEqual([
			"gh.com",
			"gh.exe",
			"gh.bat",
			"gh.cmd",
		]);
	});
});
