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
const draft: AnnotationDraft = {
	path: "a.txt",
	source: "worktree",
	startLine: 2,
	endLine: 2,
	snippet: snippetAt(textLines(before), 2, 2),
	text: "Say deux",
};

const setUp = () => {
	const db = openDatabase(":memory:");
	migrate(db, migrations);
	db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0);
		INSERT INTO worktrees VALUES ('a', 'p', 'main', '/r', 0, 0, NULL, 'ask', NULL);`);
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
		expect(published()).toMatchObject([{ startLine: 3, stale: false }]);

		files.set("a.txt", "zero\none\ndeux\nthree\n");
		await annotations.refresh("a");
		expect(published()).toMatchObject([{ startLine: 3, stale: true }]);

		files.set("a.txt", before);
		expect(await annotations.list("a")).toMatchObject([
			{ startLine: 2, stale: false },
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
			{ ...draft, id: "1", state: "open", stale: false },
			{
				...draft,
				source: "head",
				snippet: { before: [], lines: ["```ts"], after: [] },
				text: "Gone?",
				id: "2",
				state: "open",
				stale: true,
			},
		]);
		expect(message).toContain(
			"1. a.txt, line 2 (new)\n```\n  1 | one\n> 2 | two\n  3 | three\n  4 | \n```\nSay deux",
		);
		expect(message).toContain(
			"2. a.txt, line 2 (old, as in HEAD)\nThe code has changed since this comment; the snippet shows it as it was.\n````\n> 2 | ```ts\n````\nGone?",
		);
	});
});
