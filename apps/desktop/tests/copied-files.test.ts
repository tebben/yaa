import { copiedFilePaths } from "@yaa/desktop/copied-files";
import { describe, expect, it } from "vitest";

describe("copiedFilePaths", () => {
	it("reads a URI list, leaving out comments and what is not a file here", () => {
		const list = [
			"# copied",
			"file:///home/me/a%20b.txt",
			"file://localhost/home/me/dir",
			"file://server/share/x",
			"https://example.com/c.txt",
			"",
		].join("\r\n");
		expect(copiedFilePaths(list, "linux")).toEqual([
			"/home/me/a b.txt",
			"/home/me/dir",
		]);
	});

	it("reads GNOME's list, which starts with what was done", () => {
		expect(copiedFilePaths("cut\nfile:///tmp/x", "linux")).toEqual(["/tmp/x"]);
	});

	it("reads Windows paths, shares included", () => {
		expect(
			copiedFilePaths(
				"file:///C:/My%20Files/a.txt\nfile://server/share/b",
				"win32",
			),
		).toEqual(["C:\\My Files\\a.txt", "\\\\server\\share\\b"]);
	});
});
