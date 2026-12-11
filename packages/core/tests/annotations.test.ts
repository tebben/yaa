import { DatabaseSync } from "node:sqlite";
import { snippetAt, textLines } from "@yaa/contracts/annotation-anchor";
import type { Annotation, AnnotationDraft } from "@yaa/contracts/annotations";
import { describe, expect, it } from "vitest";
import { createAnnotations, reviewMessage } from "../annotations.ts";
import {
	createAnnotationStore,
	migrate,
	migrations,
	openDatabase,
} from "../storage.ts";

const before = "one\ntwo\nthree\n";
const lines = {
	scope: "lines",
	path: "a.txt",
	source: "worktree",
	startLine: 2,
	endLine: 2,
	snippet: snippetAt(textLines(before), 2, 2),
} as const;
const draft: AnnotationDraft = { anchor: lines, text: "Say deux" };
const stored = (extra: Partial<Annotation>): Annotation => ({
	...draft,
	id: "1",
	author: { kind: "you" },
	state: "open",
	stale: false,
	replies: [],
	pick: "no",
	unread: false,
	at: 0,
	...extra,
});

const setUp = () => {
	const db = openDatabase(":memory:");
	migrate(db, migrations);
	db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
		INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL, NULL);`);
	const files = new Map([["a.txt", before]]);
	const sent: string[] = [];
	let published: readonly Annotation[] = [];
	let refusal: string | undefined;
	const annotations = createAnnotations({
		store: createAnnotationStore(db),
		read: async (_worktree, _source, path) => files.get(path),
		async send(_worktree, text) {
			if (refusal !== undefined) throw new Error(refusal);
			sent.push(text);
		},
		changed: (_worktree, list) => {
			published = list;
		},
	});
	return {
		annotations,
		files,
		sent,
		published: () => published,
		refuse: (reason: string) => {
			refusal = reason;
		},
	};
};

describe("createAnnotations", () => {
	it("follows its lines, and marks it stale where it was once they change", async () => {
		const { annotations, files, published } = setUp();
		await annotations.add("a", draft);
		files.set("a.txt", `zero\n${before}`);
		await annotations.refresh("a");
		expect(published()).toMatchObject([
			{ anchor: { startLine: 3 }, stale: false },
		]);

		files.set("a.txt", "zero\none\ndeux\nthree\n");
		await annotations.refresh("a");
		expect(published()).toMatchObject([
			{ anchor: { startLine: 3 }, stale: true },
		]);

		files.set("a.txt", before);
		expect(await annotations.list("a")).toMatchObject([
			{ anchor: { startLine: 2 }, stale: false },
		]);
	});

	it("sends the open ones once", async () => {
		const { annotations, sent, published } = setUp();
		await annotations.add("a", draft);
		await annotations.send("a");
		expect(sent).toHaveLength(1);
		expect(published()).toMatchObject([{ state: "sent" }]);
		await expect(annotations.send("a")).rejects.toThrow("No open annotations");
	});

	it("keeps them open when they could not be sent", async () => {
		const { annotations, refuse, published } = setUp();
		await annotations.add("a", draft);
		refuse("A turn is already running");
		await expect(annotations.send("a")).rejects.toThrow("already running");
		expect(published()).toMatchObject([{ state: "open" }]);
	});
});

describe("reviewMessage", () => {
	it("gives each file, lines, side, snippet and comment", () => {
		const message = reviewMessage([
			stored({}),
			stored({
				anchor: {
					...lines,
					source: "head",
					snippet: { before: [], lines: ["```ts"], after: [] },
				},
				text: "Gone?",
				id: "2",
				stale: true,
				replies: [
					{
						id: "r",
						author: { kind: "agent", name: "Claude" },
						text: "Yes",
						at: 0,
					},
				],
			}),
		]);
		expect(message).toContain(
			"1. a.txt, line 2 (new)\n```\n  1 | one\n> 2 | two\n  3 | three\n  4 | \n```\nSay deux",
		);
		expect(message).toContain(
			"2. a.txt, line 2 (old, as in HEAD)\nThe code has changed since this comment; the snippet shows it as it was.\n````\n> 2 | ```ts\n````\nGone?\nReply by Claude: Yes",
		);
	});
});

describe("the annotations migration", () => {
	it("moves an annotation's lines into its anchor and gives it an author", () => {
		const db = new DatabaseSync(":memory:");
		migrate(db, migrations.slice(0, 20));
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0);
			INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL);`);
		const old = {
			path: "a.txt",
			source: "head",
			startLine: 2,
			endLine: 3,
			snippet: { before: [], lines: ["x", "y"], after: [] },
			text: "Why?",
			id: "1",
			state: "sent",
			stale: true,
		};
		db.prepare(
			"INSERT INTO annotations (id, worktree_id, annotation) VALUES (?, ?, ?)",
		).run("1", "a", JSON.stringify(old));
		migrate(db, migrations);
		expect(createAnnotationStore(db).list("a")).toMatchObject([
			{
				id: "1",
				anchor: {
					scope: "lines",
					path: "a.txt",
					source: "head",
					startLine: 2,
					endLine: 3,
					snippet: old.snippet,
				},
				author: { kind: "you" },
				text: "Why?",
				state: "sent",
				stale: true,
				replies: [],
			},
		]);
	});
});
