import { adapterFolder } from "@yaa/plugin-claude/adapter";
import { describe, expect, it } from "vitest";

describe("adapterFolder", () => {
	it("goes under the data folder, home's when XDG names none", () => {
		expect(adapterFolder({}, "/home/me", "a")).toMatch(
			/^\/home\/me\/\.local\/share\/yaa\/adapters\/claude-[0-9a-f]{16}$/,
		);
		expect(adapterFolder({ XDG_DATA_HOME: "/data" }, "/home/me", "a")).toMatch(
			/^\/data\/yaa\/adapters\/claude-/,
		);
		expect(adapterFolder({ XDG_DATA_HOME: "data" }, "/home/me", "a")).toMatch(
			/^\/home\/me\//,
		);
	});

	it("differs per lockfile", () => {
		expect(adapterFolder({}, "/home/me", "a")).not.toBe(
			adapterFolder({}, "/home/me", "b"),
		);
	});
});
