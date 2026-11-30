import { describe, expect, it } from "vitest";
import { parseVersion } from "../cli.ts";

describe("parseVersion", () => {
	it("reads a semver version from agy --version", () => {
		expect(parseVersion("1.5.20\n")).toBe("1.5.20");
		expect(parseVersion("1.5.20-rc.1\nUpdate available\n")).toBe("1.5.20-rc.1");
		expect(parseVersion("command not found")).toBeUndefined();
	});
});
