import { describe, expect, it } from "vitest";
import { createKeymap } from "../keymap.ts";

const all = () => ({});

describe("createKeymap", () => {
	const defaults = [
		{ key: "ctrl+w", command: "panel.close" },
		{ key: "escape", command: "input.edit", when: "focus.parked" },
		{ key: "escape", command: "panel.blur" },
	];

	it("resolves to the first binding whose condition holds", () => {
		const keymap = createKeymap(defaults, [], "space");
		expect(keymap.resolve("escape", { "focus.parked": true }, all)).toBe(
			"input.edit",
		);
		expect(keymap.resolve("escape", {}, all)).toBe("panel.blur");
		expect(keymap.resolve("ctrl+q", {}, all)).toBeUndefined();
	});

	it("checks user bindings before the defaults", () => {
		const keymap = createKeymap(
			defaults,
			[{ key: "ctrl+w", command: "tab.close" }],
			"space",
		);
		expect(keymap.resolve("ctrl+w", {}, all)).toBe("tab.close");
		expect(keymap.keysFor("panel.close")).toEqual(["ctrl+w"]);
	});

	it("removes a default with a - binding of the same key and command", () => {
		const keymap = createKeymap(
			defaults,
			[{ key: "ctrl+w", command: "-panel.close" }],
			"space",
		);
		expect(keymap.resolve("ctrl+w", {}, all)).toBeUndefined();
		expect(keymap.keysFor("panel.close")).toEqual([]);
	});

	it("skips a binding whose command cannot run", () => {
		const keymap = createKeymap(
			defaults,
			[{ key: "ctrl+w", command: "plugin.gone" }],
			"space",
		);
		const runnable = (command: string) =>
			command === "plugin.gone" ? undefined : {};
		expect(keymap.resolve("ctrl+w", {}, runnable)).toBe("panel.close");
	});

	it("puts the focused panel's binding before the app's and a global one", () => {
		const keymap = createKeymap(
			[
				{ key: "escape", command: "input.leave" },
				{ key: "escape", command: "chat.dismiss" },
				{ key: "ctrl+p", command: "editor.open", global: true },
				{ key: "ctrl+p", command: "files.previous" },
			],
			[{ key: "ctrl+p", command: "user.own" }],
			"space",
		);
		const runnable = (command: string) => {
			const [owner] = command.split(".");
			return owner === "chat" || owner === "files" ? { panel: owner } : {};
		};
		const at = (kind: string) => ({
			"focus.region": "dock",
			"panel.kind": kind,
		});
		expect(keymap.resolve("escape", at("chat"), runnable)).toBe("chat.dismiss");
		expect(keymap.resolve("escape", at("git"), runnable)).toBe("input.leave");
		expect(keymap.resolve("ctrl+p", at("files"), runnable)).toBe("user.own");
		const defaults = createKeymap(
			[
				{ key: "ctrl+p", command: "editor.open", global: true },
				{ key: "ctrl+p", command: "files.previous" },
			],
			[],
			"space",
		);
		expect(defaults.resolve("ctrl+p", at("files"), runnable)).toBe(
			"files.previous",
		);
	});

	it("keeps a panel command's key to its focused panel unless global", () => {
		const keymap = createKeymap(
			[
				{ key: "j", command: "files.next" },
				{ key: "alt+n", command: "chat.new", global: true },
			],
			[],
			"space",
		);
		const inFiles = () => ({ panel: "files" });
		const at = (region: string, kind: string) => ({
			"focus.region": region,
			"panel.kind": kind,
		});
		expect(keymap.resolve("j", at("dock", "files"), inFiles)).toBe(
			"files.next",
		);
		expect(keymap.resolve("j", at("dock", "chat"), inFiles)).toBeUndefined();
		expect(keymap.resolve("j", at("menu", "files"), inFiles)).toBeUndefined();
		expect(keymap.resolve("alt+n", at("menu", "files"), inFiles)).toBe(
			"chat.new",
		);
	});

	it("keeps an overlay command's key to its open overlay unless global", () => {
		const keymap = createKeymap(
			[
				{ key: "enter", command: "search.open" },
				{ key: "ctrl+shift+s", command: "search.show", global: true },
			],
			[],
			"space",
		);
		const inSearch = () => ({ overlay: "search" });
		const open = { "overlay.id": "search" };
		expect(keymap.resolve("enter", open, inSearch)).toBe("search.open");
		expect(keymap.resolve("enter", {}, inSearch)).toBeUndefined();
		expect(
			keymap.resolve("enter", { "overlay.id": "other" }, inSearch),
		).toBeUndefined();
		expect(keymap.resolve("ctrl+shift+s", {}, inSearch)).toBe("search.show");
	});

	it("keeps a section command's key to its active section unless global", () => {
		const keymap = createKeymap(
			[
				{ key: "n", command: "notes.new" },
				{ key: "alt+n", command: "notes.open", global: true },
			],
			[],
			"space",
		);
		const inNotes = () => ({ section: "notes" });
		expect(keymap.resolve("n", { "section.id": "notes" }, inNotes)).toBe(
			"notes.new",
		);
		expect(
			keymap.resolve("n", { "section.id": "projects" }, inNotes),
		).toBeUndefined();
		expect(keymap.resolve("alt+n", { "section.id": "projects" }, inNotes)).toBe(
			"notes.open",
		);
	});

	it("matches modifiers in any order", () => {
		const keymap = createKeymap(
			[],
			[{ key: "shift+ctrl+p", command: "a" }],
			"space",
		);
		expect(keymap.resolve("ctrl+shift+p", {}, all)).toBe("a");
	});

	it("stands the leader in for a single key and for display", () => {
		const keymap = createKeymap(
			[
				{ key: "leader", command: "leader.open" },
				{ key: "leader g s", command: "git.stage" },
			],
			[],
			",",
		);
		expect(keymap.resolve(",", {}, all)).toBe("leader.open");
		expect(keymap.resolve("space", {}, all)).toBeUndefined();
		expect(keymap.keysFor("leader.open")).toEqual([","]);
		expect(keymap.keysFor("git.stage")).toEqual([", g s"]);
	});

	it("resolves non-leader chords and reports active prefixes", () => {
		const keymap = createKeymap(
			[
				{ key: "g g", command: "list.first", when: "!inputFocus" },
				{ key: "a b c", command: "files.special", when: "!inputFocus" },
				{ key: "leader g s", command: "git.stage" },
			],
			[],
			"space",
		);
		const runnable = (command: string) =>
			command === "files.special" ? { panel: "files" } : {};
		const inFiles = {
			"focus.region": "dock",
			"panel.kind": "files",
			inputFocus: false,
		};
		const inGit = {
			"focus.region": "dock",
			"panel.kind": "git",
			inputFocus: false,
		};
		expect(keymap.isPrefix("g", inFiles, runnable)).toBe(true);
		expect(keymap.isPrefix("g", { inputFocus: true }, runnable)).toBe(false);
		expect(keymap.isPrefix("leader", inFiles, runnable)).toBe(false);
		expect(keymap.resolve("g g", inFiles, runnable)).toBe("list.first");
		expect(keymap.keysFor("list.first")).toEqual(["g g"]);
		expect(keymap.isPrefix("a", inFiles, runnable)).toBe(true);
		expect(keymap.isPrefix("a b", inFiles, runnable)).toBe(true);
		expect(keymap.isPrefix("a", inGit, runnable)).toBe(false);
		expect(keymap.resolve("a b c", inFiles, runnable)).toBe("files.special");

		const removed = createKeymap(
			[{ key: "g g", command: "list.first", when: "!inputFocus" }],
			[{ key: "g g", command: "-list.first" }],
			"space",
		);
		expect(removed.isPrefix("g", inFiles, runnable)).toBe(false);
		expect(removed.resolve("g g", inFiles, runnable)).toBeUndefined();
	});
});

describe("following", () => {
	const keymap = createKeymap(
		[
			{ key: "leader g s", command: "git.stage" },
			{ key: "leader g g", command: "git.toggle", global: true },
			{ key: "leader f n", command: "files.new" },
			{ key: "leader shift+e", command: "b" },
			{ key: "leader e", command: "a" },
			{ key: "leader space", command: "open" },
			{ key: "leader /", command: "search" },
			{ key: "leader x", command: "gone" },
		],
		[],
		"space",
	);
	const runnable = (command: string) => {
		if (command === "gone") return undefined;
		const [owner] = command.split(".");
		return owner === "git" || owner === "files" ? { panel: owner } : {};
	};
	const inGit = { "focus.region": "dock", "panel.kind": "git" };

	it("lists commands before groups, lower case before its capital", () => {
		expect(keymap.following("leader", inGit, runnable)).toEqual([
			{ key: "/", command: "search" },
			{ key: "space", command: "open" },
			{ key: "e", command: "a" },
			{ key: "shift+e", command: "b" },
			{ key: "g", count: 2 },
		]);
	});

	it("lists only what can run from here", () => {
		expect(keymap.following("leader g", inGit, runnable)).toEqual([
			{ key: "g", command: "git.toggle" },
			{ key: "s", command: "git.stage" },
		]);
		expect(keymap.following("leader g", {}, runnable)).toEqual([
			{ key: "g", command: "git.toggle" },
		]);
		expect(keymap.following("leader f", inGit, runnable)).toEqual([]);
	});

	it("takes a key that also starts longer sequences as a group", () => {
		const both = createKeymap(
			[
				{ key: "leader g", command: "a" },
				{ key: "leader g s", command: "b" },
			],
			[],
			"space",
		);
		expect(both.following("leader", {}, all)).toEqual([{ key: "g", count: 1 }]);
	});
});
