import type { Project } from "@yaa/contracts/projects";
import { describe, expect, it } from "vitest";
import {
	forwardsPick,
	hostPick,
	portPick,
	projectPlace,
} from "../ssh-picks.ts";

const project = (ssh?: Project["ssh"]): Project => ({
	id: "p1",
	name: "app",
	path: "/srv/app",
	defaultBranch: "main",
	worktrees: [],
	...(ssh === undefined ? {} : { ssh }),
});

describe("hostPick", () => {
	const labels = (query: string) =>
		hostPick(["build", "staging"], () => {})
			.items(query)
			.map(({ label }) => label);

	it("lists the configured hosts, and what is typed when it is not one of them", () => {
		expect(labels("")).toEqual(["build", "staging"]);
		expect(labels("build")).toEqual(["build"]);
		expect(labels("me@example.org")).toEqual(["me@example.org"]);
	});
});

describe("portPick", () => {
	const pick = portPick("build", () => {});

	it("offers a port only for a number from 1 to 65535", () => {
		expect(pick.items("3000").map(({ id }) => id)).toEqual(["3000"]);
		expect(pick.items("0")).toEqual([]);
		expect(pick.items("65536")).toEqual([]);
		expect(pick.items("30a")).toEqual([]);
		expect(pick.empty("30a")).toBe("A port is a number from 1 to 65535");
	});
});

describe("forwardsPick", () => {
	const connection = { state: "connected", problem: null } as const;

	it("lists each host's forwards once, however many projects it has", () => {
		const one = project({ host: "build", connection, forwards: [3000, 8080] });
		const closed: [string, number][] = [];
		const pick = forwardsPick([one, { ...one, id: "p2" }], (id, port) =>
			closed.push([id, port]),
		);
		const items = pick.items("");
		expect(items.map(({ label }) => label)).toEqual([
			"localhost:3000",
			"localhost:8080",
		]);
		const [, second] = items;
		if (second !== undefined) pick.accept(second, "");
		expect(closed).toEqual([["p1", 8080]]);
		expect(forwardsPick([project()], () => {}).empty("")).toBe(
			"No ports are forwarded",
		);
	});
});

describe("projectPlace", () => {
	it("names the host before the folder, and why it is not connected", () => {
		expect(projectPlace(project())).toBe("/srv/app");
		expect(
			projectPlace(
				project({
					host: "build",
					connection: { state: "connected", problem: null },
					forwards: [],
				}),
			),
		).toBe("build:/srv/app");
		expect(
			projectPlace(
				project({
					host: "build",
					connection: { state: "disconnected", problem: "Permission denied" },
					forwards: [],
				}),
			),
		).toBe("build:/srv/app, not connected: Permission denied");
	});
});
