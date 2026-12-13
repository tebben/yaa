import { describe, expect, it } from "vitest";
import { doctorItems, parseGitVersion } from "../doctor.ts";
import { createDoctorStore, openDatabase } from "../storage.ts";

const claude = {
	id: "claude",
	title: "Claude Code",
	capabilities: [],
	login: "claude /login",
	install: "https://code.claude.com/docs/en/setup",
};
const github = {
	id: "github",
	title: "GitHub",
	categories: ["source-control" as const],
	auth: { kind: "terminal" as const, login: "gh auth login" },
	install: "https://cli.github.com",
};
const git = { installed: true as const, version: "2.43.0" };
const identity = { name: "Ann", email: "ann@example.com" };
const nothing = { git, identity, providers: [], connectors: [] };

describe("doctorItems", () => {
	it("links the install page of what is missing", () => {
		const items = doctorItems({
			...nothing,
			git: { installed: false, problem: "git was not found." },
			identity: undefined,
			providers: [
				{
					provider: claude,
					status: { state: "missing", problem: "No claude" },
				},
			],
			connectors: [
				{ connector: github, report: { state: "missing", problem: "No gh" } },
			],
			sandboxed: undefined,
		});
		expect(items).toEqual([
			expect.objectContaining({
				id: "git",
				state: "missing",
				url: "https://git-scm.com/downloads/linux",
			}),
			expect.objectContaining({
				id: "provider.claude",
				state: "missing",
				message: "No claude",
				url: claude.install,
			}),
			expect.objectContaining({
				id: "connector.github",
				state: "missing",
				url: github.install,
			}),
		]);
	});

	it("gives the sign-in command of what is signed out", () => {
		const items = doctorItems({
			...nothing,
			providers: [
				{ provider: claude, status: { state: "signed-out", version: "2.1.0" } },
			],
			connectors: [
				{
					connector: github,
					report: { state: "signed-out", how: "Run gh auth login." },
				},
			],
			sandboxed: true,
		});
		expect(items.map(({ id, state, command }) => [id, state, command])).toEqual(
			[
				["git", "ok", undefined],
				["git.identity", "ok", undefined],
				["provider.claude", "signed-out", "claude /login"],
				["connector.github", "signed-out", "gh auth login"],
				["sandbox", "ok", undefined],
			],
		);
	});

	it("warns of a missing git identity and a disabled sandbox", () => {
		const items = doctorItems({
			...nothing,
			identity: { name: "Ann", email: "" },
			sandboxed: false,
		});
		expect(items.find(({ id }) => id === "git.identity")).toMatchObject({
			state: "warning",
			message: expect.stringContaining("user.email"),
			command: expect.stringContaining("git config --global user.email"),
		});
		expect(items.find(({ id }) => id === "sandbox")).toMatchObject({
			state: "warning",
			message: expect.stringContaining("AppArmor"),
		});
	});

	it("shows who an agent and a connector are signed in as", () => {
		const items = doctorItems({
			...nothing,
			providers: [
				{
					provider: claude,
					status: { state: "ready", version: "2.1.0", account: "ann" },
				},
			],
			connectors: [
				{
					connector: github,
					report: { state: "connected", version: "2.80.0", account: "ann-v" },
				},
			],
			sandboxed: undefined,
		});
		expect(items.slice(2)).toEqual([
			expect.objectContaining({
				state: "ok",
				version: "2.1.0",
				account: "ann",
			}),
			expect.objectContaining({
				state: "ok",
				version: "2.80.0",
				account: "ann-v",
			}),
		]);
	});
});

describe("parseGitVersion", () => {
	it("reads the version git prints", () => {
		expect(parseGitVersion("git version 2.43.0\n")).toBe("2.43.0");
		expect(parseGitVersion("git version 2.39.5 (Apple Git-154)")).toBe(
			"2.39.5",
		);
		expect(parseGitVersion("nope")).toBeUndefined();
	});
});

describe("the first run", () => {
	it("is first only once", () => {
		const store = createDoctorStore(openDatabase(":memory:"));
		expect(store.takeFirstRun()).toBe(true);
		expect(store.takeFirstRun()).toBe(false);
	});
});
