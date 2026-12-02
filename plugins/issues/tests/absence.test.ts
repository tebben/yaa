import { describe, expect, it } from "vitest";
import { absenceOf } from "../absence.ts";

const match = {
	connector: "github",
	repo: {
		host: "github.com",
		owner: "acme",
		name: "maps",
		fullPath: "acme/maps",
		remoteUrl: "",
	},
};

describe("absenceOf", () => {
	it("waits for the tracker, and says when there is none", () => {
		expect(absenceOf(null, undefined)).toEqual({ kind: "loading" });
		expect(absenceOf(undefined, undefined)).toEqual({ kind: "none" });
	});

	it("waits for the first read", () => {
		expect(absenceOf(match, undefined)).toEqual({ kind: "loading" });
		expect(absenceOf(match, { status: "loading" })).toEqual({
			kind: "loading",
		});
	});

	it("tells a sign-out from a failure", () => {
		expect(
			absenceOf(match, { status: "error", errorKind: "auth", error: "no" }),
		).toEqual({ kind: "signed-out" });
		expect(
			absenceOf(match, { status: "error", errorKind: "error", error: "down" }),
		).toEqual({ kind: "failed", problem: "down" });
	});

	it("shows what the cache has, even after a later failure", () => {
		expect(
			absenceOf(match, { status: "error", error: "down", data: {} }),
		).toBeUndefined();
	});
});
