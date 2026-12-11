import { DatabaseSync } from "node:sqlite";
import { coreEvent } from "@yaa/contracts/core-events";
import { describe, expect, it } from "vitest";
import * as z from "zod";
import {
	createChatStore,
	createContextStore,
	createEventLog,
	createMenuStore,
	createNewIssueStore,
	createOverviewStore,
	createPlaceStore,
	createPluginAppStore,
	createPluginProjectStore,
	createPluginStore,
	createProjectConnectorStore,
	createSecretStore,
	createUsageStore,
	createViewStore,
	migrate,
	migrations,
	openDatabase,
	type SecretCipher,
	schemaVersion,
} from "../storage.ts";

const tables = (db: DatabaseSync) =>
	db
		.prepare(
			"SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
		)
		.all()
		.map((row) => row["name"]);

describe("menu width", () => {
	it("restores the saved width from app state in a new store", () => {
		const db = openDatabase(":memory:");
		const menu = createMenuStore(db);
		expect(menu.getWidth()).toBeUndefined();
		menu.saveWidth(360);
		expect(createMenuStore(db).getWidth()).toBe(360);
	});

	it("rejects out-of-range widths without replacing the saved width", () => {
		const menu = createMenuStore(openDatabase(":memory:"));
		menu.saveWidth(248);
		for (const width of [179, 481, Number.NaN]) {
			expect(() => menu.saveWidth(width)).toThrow();
		}
		expect(menu.getWidth()).toBe(248);
	});
});

describe("migrate", () => {
	const migrations = [
		"CREATE TABLE a (x INTEGER)",
		"CREATE TABLE b (x INTEGER)",
	];

	it("takes an empty database to the latest version", () => {
		const db = new DatabaseSync(":memory:");
		migrate(db, migrations);
		expect(schemaVersion(db)).toBe(2);
		expect(tables(db)).toEqual(["a", "b"]);
	});

	it("applies only the migrations after the current version", () => {
		const db = new DatabaseSync(":memory:");
		migrate(db, migrations.slice(0, 1));
		db.exec("INSERT INTO a VALUES (1)");
		migrate(db, migrations);
		expect(schemaVersion(db)).toBe(2);
		expect(db.prepare("SELECT x FROM a").all()).toEqual([{ x: 1 }]);
	});

	it("rolls a failing migration back and keeps the last good version", () => {
		const db = new DatabaseSync(":memory:");
		const broken = [...migrations, "CREATE TABLE c (x INTEGER); NOT SQL"];
		expect(() => migrate(db, broken)).toThrow("schema version 3");
		expect(schemaVersion(db)).toBe(2);
		expect(tables(db)).toEqual(["a", "b"]);
	});

	it("refuses a database from a newer app", () => {
		const db = new DatabaseSync(":memory:");
		migrate(db, migrations);
		expect(() => migrate(db, migrations.slice(0, 1))).toThrow("newer");
	});
});

describe("event log", () => {
	it("stores events and reads them back in order after a sequence number", () => {
		let clock = 100;
		const log = createEventLog(
			openDatabase(":memory:"),
			coreEvent,
			() => clock++,
		);
		const first = log.append({ type: "core.started", pid: 1 }).seq;
		log.append({ type: "core.started", pid: 2 });
		expect(log.read()).toEqual([
			{ seq: first, at: 100, event: { type: "core.started", pid: 1 } },
			{ seq: first + 1, at: 101, event: { type: "core.started", pid: 2 } },
		]);
		expect(log.read({ after: first }).map(({ event }) => event)).toEqual([
			{ type: "core.started", pid: 2 },
		]);
	});

	it("rejects an event that breaks its schema, on write and on read", () => {
		const db = openDatabase(":memory:");
		const log = createEventLog(db, coreEvent);
		expect(() =>
			log.append(JSON.parse('{"type": "core.started", "pid": "x"}')),
		).toThrow();
		expect(log.read()).toEqual([]);

		const narrower = z.discriminatedUnion("type", [
			z.object({ type: z.literal("core.started"), pid: z.literal(1) }),
		]);
		log.append({ type: "core.started", pid: 2 });
		expect(() => createEventLog(db, narrower).read()).toThrow();
	});
});

describe("plugin store", () => {
	it("keeps values apart by plugin and worktree, and drops them with the worktree", () => {
		const db = openDatabase(":memory:");
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
			INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL, NULL);`);
		const store = createPluginStore(db);
		const at = { plugin: "editor", worktree: "a", key: "tabs" };
		store.set(at, "first");
		store.set(at, "second");
		expect(store.get(at)).toBe("second");
		expect(store.get({ ...at, plugin: "files" })).toBeUndefined();
		store.set(at, null);
		expect(store.get(at)).toBeUndefined();
		store.set(at, "kept");
		db.exec("DELETE FROM worktrees WHERE id = 'a'");
		expect(store.get(at)).toBeUndefined();
	});
});

describe("view store", () => {
	it("keeps a project's views and each worktree's active one, and drops them with what they belong to", () => {
		const db = openDatabase(":memory:");
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
			INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL, NULL);
			INSERT INTO worktrees VALUES ('b', 'p', 'x', '/w/x', 1, 0, NULL, 'ask', NULL, NULL);`);
		const store = createViewStore(db);
		expect(store.get("p")).toEqual({ views: [], active: {} });
		const code = { id: "code", name: "Code", preset: "code", layout: null };
		const review = { id: "two", name: "Review", preset: null, layout: "text" };
		store.save("p", [code]);
		store.save("p", [review, code]);
		store.activate("a", "code");
		store.activate("a", "two");
		store.activate("b", "code");
		expect(store.get("p")).toEqual({
			views: [review, code],
			active: { a: "two", b: "code" },
		});
		db.exec("DELETE FROM worktrees WHERE id = 'b'");
		expect(store.get("p").active).toEqual({ a: "two" });
		expect(() => store.activate("gone", "code")).toThrow();
		db.exec("DELETE FROM projects WHERE id = 'p'");
		expect(store.get("p")).toEqual({ views: [], active: {} });
	});
});

describe("migration 12, views", () => {
	it("makes each project's newest worktree layout its first view", () => {
		const db = new DatabaseSync(":memory:");
		migrate(db, migrations.slice(0, 11));
		db.exec(`
			INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0);
			INSERT INTO projects VALUES ('q', '/q', 'q', 'main', 1);
			INSERT INTO worktrees (id, project_id, branch, path, idx, created_at)
				VALUES ('a', 'p', 'main', '/r', 0, 0), ('b', 'p', 'x', '/w/x', 1, 0),
					('c', 'q', 'main', '/q', 0, 0);
			INSERT INTO layouts VALUES ('a', 'old', 1), ('b', 'new', 2);
		`);

		migrate(db, migrations);

		const store = createViewStore(db);
		expect(store.get("p").views).toEqual([
			{ id: "code", name: "Code", preset: "code", layout: "new" },
		]);
		expect(store.get("q").views).toEqual([]);
		expect(tables(db)).not.toContain("layouts");
	});
});

describe("chat store", () => {
	it("reads chats back oldest first and each one's events, and drops them with the worktree", () => {
		const db = openDatabase(":memory:");
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
			INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL, NULL);
			INSERT INTO worktrees VALUES ('b', 'p', 'x', '/w/x', 1, 0, NULL, 'ask', NULL, NULL);`);
		let clock = 0;
		const chats = createChatStore(db, () => clock++);
		chats.add({
			id: "one",
			worktree: "a",
			provider: "claude",
			agentSession: "s1",
		});
		chats.add({
			id: "two",
			worktree: "b",
			provider: "claude",
			agentSession: "s2",
		});
		chats.append("one", {
			type: "prompt",
			text: "hi",
			attachments: [],
			at: 1,
		});
		chats.append("one", { type: "turn.end", stopReason: "end_turn", at: 2 });
		expect(chats.all().map(({ id }) => id)).toEqual(["one", "two"]);
		expect(chats.events("one")).toEqual([
			{ type: "prompt", text: "hi", attachments: [], at: 1 },
			{ type: "turn.end", stopReason: "end_turn", at: 2 },
		]);
		expect(chats.events("two")).toEqual([]);
		expect(chats.last("one", ["prompt"])).toMatchObject({ text: "hi" });
		expect(chats.last("one", ["prompt", "turn.end"])).toMatchObject({
			type: "turn.end",
		});
		expect(chats.last("two", ["prompt"])).toBeUndefined();
		expect(() =>
			chats.append("one", { ...JSON.parse('{"type": "nothing"}'), at: 3 }),
		).toThrow();
		db.exec("DELETE FROM worktrees WHERE id = 'a'");
		expect(chats.all().map(({ id }) => id)).toEqual(["two"]);
	});

	it("stores a run of chunks of one kind as one event, after a restart too", () => {
		const db = openDatabase(":memory:");
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
			INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL, NULL);`);
		const chat = {
			id: "c",
			worktree: "a",
			provider: "claude",
			agentSession: "s",
		};
		const before = createChatStore(db);
		before.add(chat);
		before.append("c", { type: "thinking", text: "Hm", at: 1 });
		before.append("c", { type: "thinking", text: "m.", at: 2 });
		before.append("c", { type: "message", text: "Do", at: 3 });
		// A new store reads where the chat ended before it joins on.
		const after = createChatStore(db);
		after.append("c", { type: "message", text: "ne", at: 4 });
		after.append("c", { type: "turn.end", stopReason: "end_turn", at: 5 });
		after.append("c", { type: "message", text: "Again", at: 6 });
		expect(after.events("c")).toEqual([
			{ type: "thinking", text: "Hmm.", at: 1, until: 2 },
			{ type: "message", text: "Done", at: 3, until: 4 },
			{ type: "turn.end", stopReason: "end_turn", at: 5 },
			{ type: "message", text: "Again", at: 6 },
		]);
	});
});

describe("context store", () => {
	it("keeps each layer apart and drops it with what it belongs to", () => {
		const db = openDatabase(":memory:");
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
			INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL, NULL);`);
		const store = createContextStore(db);
		const off = {
			mcpServers: { items: { docs: false } },
			skills: { all: false, items: {} },
		};
		const none = { mcpServers: { items: {} }, skills: { items: {} } };
		store.set({ layer: "app" }, off);
		store.set({ layer: "project", project: "p" }, off);
		store.set({ layer: "worktree", worktree: "a" }, off);
		expect(store.get({ layer: "worktree", worktree: "a" })).toEqual(off);
		db.exec("DELETE FROM projects WHERE id = 'p'");
		expect(store.get({ layer: "worktree", worktree: "a" })).toEqual(none);
		expect(store.get({ layer: "project", project: "p" })).toEqual(none);
		expect(store.get({ layer: "app" })).toEqual(off);
	});
});

describe("place store", () => {
	it("keeps the last place saved, and when each worktree was opened", () => {
		const db = openDatabase(":memory:");
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
			INSERT INTO worktrees (id, project_id, branch, path, idx, created_at)
				VALUES ('a', 'p', 'main', '/r', 0, 0), ('b', 'p', 'b', '/b', 1, 0);`);
		let clock = 10;
		const places = createPlaceStore(db, () => clock++);
		expect(places.get()).toBeUndefined();
		places.save({ project: "p" });
		places.save({ project: "p", worktree: "a" });
		places.save({ project: "p", worktree: "b" });
		places.save({ project: "p", worktree: "a" });
		expect(places.get()).toEqual({ project: "p", worktree: "a" });
		expect(places.visits()).toEqual({ a: 12, b: 11 });
	});
});

describe("migration 15, the default permission mode", () => {
	it("keeps a worktree's own mode, and has one that asked follow the default", () => {
		const db = new DatabaseSync(":memory:");
		migrate(db, migrations.slice(0, 14));
		db.exec(`
			INSERT INTO projects VALUES ('p', '/repo', 'repo', 'main', 0);
			INSERT INTO worktrees (id, project_id, branch, path, idx, created_at)
				VALUES ('a', 'p', 'main', '/repo', 0, 0), ('b', 'p', 'b', '/b', 1, 0);
			UPDATE worktrees SET permission_mode = 'allow' WHERE id = 'b';
		`);

		migrate(db, migrations);

		expect(
			db.prepare("SELECT id, permission_mode FROM worktrees ORDER BY id").all(),
		).toEqual([
			{ id: "a", permission_mode: null },
			{ id: "b", permission_mode: "allow" },
		]);
	});
});

describe("migration 11, repeated config values", () => {
	it("keeps each value of a stored config once, and every other event", () => {
		const db = new DatabaseSync(":memory:");
		migrate(db, migrations.slice(0, 10));
		db.exec(`
			INSERT INTO projects VALUES ('p', '/repo', 'repo', 'main', 0);
			INSERT INTO worktrees (id, project_id, branch, path, idx, created_at)
				VALUES ('w', 'p', 'main', '/repo', 0, 0);
			INSERT INTO chats VALUES ('c', 'w', 'copilot', 's', 0);
		`);
		const config = {
			type: "config",
			options: [
				{
					id: "model",
					name: "Model",
					category: "model",
					value: "auto",
					choices: [
						{ value: "auto", label: "Auto" },
						{ value: "auto", label: "Auto again" },
						{ value: "small", label: "Small" },
					],
				},
				{ id: "fast", name: "Fast", value: true },
			],
		};
		const message = { type: "message", text: "auto auto" };
		const insert = db.prepare(
			"INSERT INTO chat_events (chat_id, seq, event) VALUES ('c', ?, ?)",
		);
		insert.run(0, JSON.stringify(config));
		insert.run(1, JSON.stringify(message));

		migrate(db, migrations);

		expect(createChatStore(db).events("c")).toEqual([
			{
				type: "config",
				options: [
					{
						id: "model",
						name: "Model",
						category: "model",
						value: "auto",
						choices: [
							{ value: "auto", label: "Auto" },
							{ value: "small", label: "Small" },
						],
					},
					{ id: "fast", name: "Fast", value: true },
				],
			},
			message,
		]);
	});
});

describe("plugin app store", () => {
	it("persists and deletes app-wide plugin values without a worktree", () => {
		const store = createPluginAppStore(openDatabase(":memory:"));
		expect(store.get({ plugin: "notes", key: "last" })).toBeUndefined();
		store.set({ plugin: "notes", key: "last" }, JSON.stringify({ id: "a" }));
		expect(store.get({ plugin: "notes", key: "last" })).toBe('{"id":"a"}');
		store.set({ plugin: "notes", key: "last" }, null);
		expect(store.get({ plugin: "notes", key: "last" })).toBeUndefined();
	});
});

describe("secret store", () => {
	it("stores encrypted ciphertext only and refuses writes when keyring is unavailable", async () => {
		const db = openDatabase(":memory:");
		let available = true;
		const cipher: SecretCipher = {
			status: async () => ({
				available,
				backend: available ? "gnome_libsecret" : "basic_text",
			}),
			encrypt: async (plain) => {
				if (!available) throw new Error("No keyring");
				return `enc:${Buffer.from(plain, "utf8").toString("base64")}`;
			},
			decrypt: async (ciphertext) => {
				if (!available) throw new Error("No keyring");
				return Buffer.from(ciphertext.slice(4), "base64").toString("utf8");
			},
		};
		const store = createSecretStore(db, cipher);
		expect(await store.status()).toEqual({
			available: true,
			backend: "gnome_libsecret",
		});
		await store.set("jira", "apiToken", "super-secret");
		const raw = z
			.object({ ciphertext: z.string() })
			.parse(
				db
					.prepare("SELECT ciphertext FROM secrets WHERE plugin = 'jira'")
					.get(),
			);
		expect(raw.ciphertext).not.toContain("super-secret");
		expect(await store.get("jira", "apiToken")).toBe("super-secret");

		available = false;
		await expect(store.set("jira", "other", "val")).rejects.toThrow(
			"No keyring",
		);
		expect(
			db.prepare("SELECT ciphertext FROM secrets WHERE key = 'other'").get(),
		).toBeUndefined();

		store.delete("jira", "apiToken");
		available = true;
		expect(await store.get("jira", "apiToken")).toBeUndefined();
	});
});

describe("project connector store", () => {
	it("persists per-project connector choices and cascades on project delete", () => {
		const db = openDatabase(":memory:");
		db.exec("INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL)");
		const store = createProjectConnectorStore(db);
		expect(store.get("p")).toEqual({
			sourceControl: null,
			issueTracker: null,
			config: {},
		});
		store.set("p", {
			sourceControl: "fake-connector",
			issueTracker: "jira",
			config: { jira: { projectKeys: ["PROJ"] } },
		});
		expect(store.get("p")).toEqual({
			sourceControl: "fake-connector",
			issueTracker: "jira",
			config: { jira: { projectKeys: ["PROJ"] } },
		});
		db.exec("DELETE FROM projects WHERE id = 'p'");
		expect(store.get("p")).toEqual({
			sourceControl: null,
			issueTracker: null,
			config: {},
		});
	});
});

describe("new issue store", () => {
	it("keeps one unsent issue and the remembered fields per project, until the project goes", () => {
		const db = openDatabase(":memory:");
		db.exec("INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL)");
		const store = createNewIssueStore(db);
		expect(store.get("p")).toEqual({ unsent: null, remembered: null });
		store.keep("p", {
			title: "Crash",
			body: "## Problem",
			note: "it crashes",
			draftedBy: "fake-large",
			quote: "",
			labels: ["bug"],
			assignee: null,
			fields: { issuetype: "10003" },
		});
		store.remember("p", {
			labels: ["ui"],
			assignee: "ana",
			fields: { project: "APP" },
		});
		expect(store.get("p")).toEqual({
			unsent: {
				title: "Crash",
				body: "## Problem",
				note: "it crashes",
				draftedBy: "fake-large",
				quote: "",
				labels: ["bug"],
				assignee: null,
				fields: { issuetype: "10003" },
			},
			remembered: {
				labels: ["ui"],
				assignee: "ana",
				fields: { project: "APP" },
			},
		});
		store.keep("p", null);
		expect(store.get("p").unsent).toBeNull();
		expect(store.get("p").remembered?.assignee).toBe("ana");
		db.exec("DELETE FROM projects WHERE id = 'p'");
		expect(store.get("p")).toEqual({ unsent: null, remembered: null });
	});
});

describe("overview store", () => {
	it("keeps a project's layout and drops it with the project", () => {
		const db = openDatabase(":memory:");
		db.exec("INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL)");
		const store = createOverviewStore(db);
		expect(store.get("p")).toBeUndefined();
		store.save("p", "first");
		store.save("p", "second");
		expect(store.get("p")).toBe("second");
		store.save("p", null);
		expect(store.get("p")).toBeUndefined();
		store.save("p", "third");
		db.exec("DELETE FROM projects WHERE id = 'p'");
		expect(store.get("p")).toBeUndefined();
	});
});

describe("plugin project store", () => {
	it("keeps values apart by plugin and project, and drops them with the project", () => {
		const db = openDatabase(":memory:");
		db.exec("INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL)");
		const store = createPluginProjectStore(db);
		const at = { plugin: "git", project: "p", key: "graphScope" };
		store.set(at, "all");
		store.set(at, "branch");
		expect(store.get(at)).toBe("branch");
		expect(store.get({ ...at, plugin: "usage" })).toBeUndefined();
		store.set(at, null);
		expect(store.get(at)).toBeUndefined();
		store.set(at, "kept");
		db.exec("DELETE FROM projects WHERE id = 'p'");
		expect(store.get(at)).toBeUndefined();
	});
});

describe("usage store, a project's usage", () => {
	const turn = (
		worktree: string,
		endedAt: number,
		model: string,
		agentTime: number,
	) => ({
		endedAt,
		project: "p",
		worktree,
		branch: `branch-${worktree}`,
		chat: "c",
		provider: "claude",
		model,
		tokens: {
			input: 1,
			output: 3,
			reasoning: null,
			cacheRead: 2,
			cacheWrite: 0,
		},
		agentTime,
		turn: true,
	});

	it("lists worktrees by their latest turn, the removed ones marked, within the range", () => {
		const db = openDatabase(":memory:");
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
			INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL, NULL);
			INSERT INTO worktrees VALUES ('b', 'p', 'x', '/w/x', 1, 0, NULL, 'ask', NULL, NULL);`);
		const store = createUsageStore(db);
		store.add(turn("a", 100, "m1", 10));
		store.add(turn("a", 200, "m2", 20));
		store.add(turn("b", 300, "m1", 5));
		store.add(turn("gone", 50, "m1", 7));
		store.add({ ...turn("other", 400, "m1", 1), project: "q" });

		expect(store.project("p", null)).toEqual([
			{
				worktree: "b",
				branch: "branch-b",
				removed: false,
				request: null,
				lastEnded: 300,
				firstStarted: 295,
				turns: 1,
				longestTurn: 5,
				chats: 1,
				groups: [
					{
						provider: "claude",
						model: "m1",
						agentTime: 5,
						tokens: {
							input: 1,
							output: 3,
							reasoning: null,
							cacheRead: 2,
							cacheWrite: 0,
						},
					},
				],
			},
			{
				worktree: "a",
				branch: "branch-a",
				removed: false,
				request: null,
				lastEnded: 200,
				firstStarted: 90,
				turns: 2,
				longestTurn: 20,
				chats: 1,
				groups: [
					expect.objectContaining({ model: "m2", agentTime: 20 }),
					expect.objectContaining({ model: "m1", agentTime: 10 }),
				],
			},
			expect.objectContaining({
				worktree: "gone",
				removed: true,
				lastEnded: 50,
			}),
		]);
		const recent = store.project("p", 150);
		expect(recent.map(({ worktree }) => worktree)).toEqual(["b", "a"]);
		expect(recent[1]?.groups).toEqual([
			expect.objectContaining({ model: "m2", agentTime: 20 }),
		]);
	});
});
