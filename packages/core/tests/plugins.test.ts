import type { ConnectorCallResult } from "@yaa/contracts/connectors";
import { createLogger } from "@yaa/contracts/log";
import { createPortPair } from "@yaa/contracts/port-pair";
import { describe, expect, it } from "vitest";
import {
	CRASH_LIMIT,
	CRASH_WINDOW_MS,
	createPluginHostSupervisor,
	manifestChanges,
	type PluginFolder,
	recordCrash,
	resolvePlugins,
	resolveSinglePlugin,
} from "../plugins.ts";

const manifest = (id: string, contributes: object = {}) =>
	JSON.stringify({
		id,
		version: "1.0.0",
		main: "main.js",
		ui: "ui.js",
		contributes,
	});
const folder = (
	name: string,
	text: string | undefined,
	root = "/plugins",
): PluginFolder => ({
	folder: name,
	path: `${root}/${name}`,
	manifest: text,
});

describe("resolvePlugins", () => {
	it("loads valid plugins in folder order", () => {
		const { plugins, refused } = resolvePlugins([
			folder("a", manifest("a")),
			folder("b", manifest("b")),
		]);
		expect(plugins.map(({ manifest }) => manifest.id)).toEqual(["a", "b"]);
		expect(refused).toEqual([]);
	});

	it("keeps the first of two folders that claim one id", () => {
		const { plugins, refused } = resolvePlugins([
			folder("a", manifest("a"), "/built-in"),
			folder("a", manifest("a"), "/user"),
		]);
		expect(plugins.map(({ path }) => path)).toEqual(["/built-in/a"]);
		expect(refused.map(({ path }) => path)).toEqual(["/user/a"]);
	});

	it("refuses a folder without a manifest, with bad JSON or a bad manifest", () => {
		const { plugins, refused } = resolvePlugins([
			folder("none", undefined),
			folder("json", "{"),
			folder("schema", JSON.stringify({ id: "schema" })),
		]);
		expect(plugins).toEqual([]);
		expect(refused.map(({ folder }) => folder)).toEqual([
			"none",
			"json",
			"schema",
		]);
		expect(refused[0]?.problems).toEqual([
			{ path: [], message: "No plugin.json" },
		]);
		expect(refused[2]?.problems[0]?.path).toEqual(["version"]);
	});

	it("refuses a plugin whose id is not its folder's name", () => {
		const { refused } = resolvePlugins([folder("other", manifest("hello"))]);
		expect(refused[0]?.problems).toEqual([
			{ path: ["id"], message: "Expected the folder's name, other" },
		]);
	});

	it("refuses a when condition that does not parse", () => {
		const { refused } = resolvePlugins([
			folder(
				"a",
				manifest("a", {
					commands: [{ id: "a.go", title: "Go", when: "x &&" }],
				}),
			),
		]);
		expect(refused[0]?.problems[0]?.path).toEqual([
			"contributes",
			"commands",
			0,
			"when",
		]);
	});
});

describe("recordCrash", () => {
	it("uses up the budget with the limit's crash inside the window", () => {
		let crashes: number[] = [];
		for (let crash = 1; crash < CRASH_LIMIT; crash++) {
			const result = recordCrash(crashes, crash * 1000);
			expect(result.exhausted).toBe(false);
			crashes = result.crashes;
		}
		expect(recordCrash(crashes, CRASH_LIMIT * 1000).exhausted).toBe(true);
	});

	it("forgets crashes older than the window", () => {
		const old = Array.from({ length: CRASH_LIMIT - 1 }, (_, index) => index);
		const result = recordCrash(old, CRASH_WINDOW_MS + CRASH_LIMIT);
		expect(result).toEqual({
			crashes: [CRASH_WINDOW_MS + CRASH_LIMIT],
			exhausted: false,
		});
	});
});

describe("resolveSinglePlugin and manifestChanges", () => {
	it("checks a reloaded plugin against every other loaded plugin", () => {
		const plugins = resolvePlugins([
			folder("a", manifest("a", { commands: [{ id: "a.go", title: "Go" }] })),
		]).plugins.map(({ manifest }) => manifest);
		const clash = resolveSinglePlugin(
			folder(
				"b",
				manifest("b", { commands: [{ id: "a.go", title: "Clash" }] }),
			),
			plugins,
		);
		expect("problems" in clash).toBe(true);
		const sectionClash = resolvePlugins([
			folder(
				"a",
				manifest("a", {
					sections: [{ id: "a", title: "A", icon: "icon.svg" }],
				}),
			),
			folder(
				"b",
				manifest("b", {
					sections: [{ id: "a", title: "B", icon: "icon.svg" }],
				}),
			),
		]);
		expect(sectionClash.refused).toHaveLength(1);
		const valid = resolveSinglePlugin(
			folder("b", manifest("b", { commands: [{ id: "b.go", title: "Go" }] })),
			plugins,
		);
		expect("manifest" in valid).toBe(true);
	});

	it("separates backend, UI and settings manifest changes", () => {
		const base = resolvePlugins([
			folder(
				"a",
				manifest("a", {
					commands: [{ id: "a.run", title: "Run" }],
					panels: [{ id: "a", title: "A", category: "App", icon: "icon.svg" }],
				}),
			),
		]).plugins[0]?.manifest;
		const uiOnly = resolvePlugins([
			folder(
				"a",
				manifest("a", {
					commands: [{ id: "a.run", title: "Run" }],
					panels: [{ id: "a", title: "A2", category: "App", icon: "icon.svg" }],
				}),
			),
		]).plugins[0]?.manifest;
		if (base === undefined || uiOnly === undefined) {
			throw new Error("Expected manifests");
		}
		expect(manifestChanges(base, uiOnly)).toEqual({
			changed: true,
			backendChanged: false,
			uiChanged: true,
			settingsChanged: false,
		});
	});

	it("marks section manifest and section command edits as UI changes", () => {
		const base = resolvePlugins([
			folder(
				"a",
				manifest("a", {
					sections: [{ id: "a", title: "A", icon: "icon.svg" }],
					commands: [{ id: "a.act", title: "Act", section: "a" }],
				}),
			),
		]).plugins[0]?.manifest;
		const updated = resolvePlugins([
			folder(
				"a",
				manifest("a", {
					sections: [{ id: "a", title: "A2", icon: "icon.svg" }],
					commands: [{ id: "a.act", title: "Act", section: "a" }],
				}),
			),
		]).plugins[0]?.manifest;
		if (base === undefined || updated === undefined) {
			throw new Error("Expected manifests");
		}
		expect(manifestChanges(base, updated)).toEqual({
			changed: true,
			backendChanged: false,
			uiChanged: true,
			settingsChanged: false,
		});
	});
});

const supervisorHandlers = {
	"secrets.status": () => ({ available: false, backend: "none" }),
	"secrets.get": () => ({ value: null }),
	"secrets.set": () => ({}),
	"secrets.delete": () => ({}),
	"storage.get": () => ({ value: null }),
	"storage.set": () => ({}),
	"connector.call": (): ConnectorCallResult => ({
		ok: false,
		kind: "error",
		message: "unavailable",
	}),
};

describe("createPluginHostSupervisor.restart", () => {
	it("restarts cleanly without counting against the crash budget and recovers a stopped host", async () => {
		let starts = 0;
		let request = 0;
		let stops = 0;
		let lost = 0;
		let now = 1000;
		const supervisor = createPluginHostSupervisor({
			requestHost: (id) => {
				starts += 1;
				request = id;
			},
			stopHost: () => {
				stops += 1;
			},
			write: () => undefined,
			onEvent: () => undefined,
			coreHandlers: supervisorHandlers,
			log: createLogger(() => undefined, "core"),
			onLost: () => {
				lost += 1;
			},
			now: () => now,
		});

		// Exhaust the crash budget with CRASH_LIMIT unexpected closes.
		for (let i = 0; i < CRASH_LIMIT; i += 1) {
			now += 100;
			supervisor.client();
			const [corePort, hostPort] = createPortPair();
			supervisor.attach(corePort, request);
			hostPort.close();
			await Promise.resolve();
		}
		expect(supervisor.isStopped()).toBe(true);
		expect(() => supervisor.client()).toThrow();

		// Intentional restart clears stopped state and does not count as a crash.
		supervisor.restart();
		await Promise.resolve();
		expect(supervisor.isStopped()).toBe(false);
		expect(stops).toBe(1);
		expect(lost).toBe(CRASH_LIMIT + 1);

		// Can start a fresh host and restart repeatedly without exhausting budget.
		for (let i = 0; i < CRASH_LIMIT + 1; i += 1) {
			supervisor.client();
			const [corePort] = createPortPair();
			supervisor.attach(corePort, request);
			supervisor.restart();
			await Promise.resolve();
		}
		expect(supervisor.isStopped()).toBe(false);
		expect(starts).toBe(CRASH_LIMIT * 2 + 1);
	});

	it("closes the port of a host replaced before it arrived, and fails what waited on it", async () => {
		let request = 0;
		let lost = 0;
		const supervisor = createPluginHostSupervisor({
			requestHost: (id) => {
				request = id;
			},
			stopHost: () => undefined,
			write: () => undefined,
			onEvent: () => undefined,
			coreHandlers: supervisorHandlers,
			log: createLogger(() => undefined, "core"),
			onLost: () => {
				lost += 1;
			},
		});
		const waiting = supervisor
			.client()
			.request("command.run", { command: "x" })
			.catch((error: unknown) => error);
		const replaced = request;
		supervisor.restart();
		expect(await waiting).toMatchObject({ code: "connection_lost" });

		supervisor.client();
		const [stalePort, staleHost] = createPortPair();
		let staleClosed = false;
		staleHost.onClose(() => {
			staleClosed = true;
		});
		supervisor.attach(stalePort, replaced);
		await Promise.resolve();
		expect(staleClosed).toBe(true);
		expect(lost).toBe(1);
		expect(supervisor.isRunning()).toBe(true);
	});
});
