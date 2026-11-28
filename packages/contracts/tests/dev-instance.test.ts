import { devInstance } from "@yaa/contracts/dev-instance";
import { expect, test } from "vitest";

test("the main checkout and a plain shell share the default instance", () => {
	expect(devInstance(undefined)).toEqual({ name: "yaa-dev", port: 5173 });
	expect(devInstance("0")).toEqual(devInstance(undefined));
});

test("each worktree has its own folder and port", () => {
	expect(devInstance("2")).toEqual({ name: "yaa-dev-2", port: 5175 });
});

test("refuses a value that is no index", () => {
	expect(() => devInstance("two")).toThrow("Not a worktree index");
});
