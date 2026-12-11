import type { DeleteCheck } from "@yaa/contracts/projects";
import { describe, expect, it } from "vitest";
import { choiceForKey, endChoices } from "../archive-or-delete.ts";

const clean: DeleteCheck = {
	folder: true,
	changes: 0,
	unpushed: 0,
	chats: 4,
	remoteBranch: "origin/fix/146",
	merged: null,
};

const facts = (
	overrides: Partial<Parameters<typeof endChoices>[0]> = {},
): Parameters<typeof endChoices>[0] => ({
	branch: "fix/146",
	defaultBranch: "main",
	archived: false,
	running: false,
	request: undefined,
	host: undefined,
	check: clean,
	...overrides,
});

const merged = {
	number: 312,
	state: "merged",
	url: "",
	headSha: "tip",
} as const;

const key = (key: string, shiftKey = false) => ({
	key,
	shiftKey,
	ctrlKey: false,
	altKey: false,
	metaKey: false,
});

describe("archive or delete", () => {
	it("suggests deleting a merged worktree, everywhere, with nothing to lose", () => {
		const choices = endChoices(
			facts({ request: merged, check: { ...clean, merged: 312 } }),
		);
		expect(choices).toEqual({
			title: "Archive or delete fix/146?",
			chips: [{ tone: "done", text: "Merged into main (#312)" }],
			archive: true,
			delete: {
				kind: "ready",
				lossy: false,
				heading: "Deletes",
				items: [
					{ kind: "files", text: "The worktree's files" },
					{ kind: "chats", text: "4 chats" },
					{ kind: "branch", text: "Branch, here and on origin" },
				],
				note: "Commits are in main via #312. Can't be undone.",
			},
			suggested: "delete",
		});
	});

	it("suggests archiving when deleting loses work, and lists the losses first", () => {
		const choices = endChoices(
			facts({
				running: true,
				check: { ...clean, changes: 3, unpushed: 1, chats: 1 },
			}),
		);
		expect(choices.suggested).toBe("archive");
		expect(choices.chips).toEqual([
			{ tone: "running", text: "Running, stops now" },
		]);
		expect(choices.delete).toEqual({
			kind: "ready",
			lossy: true,
			heading: "Deletes",
			items: [
				{ kind: "loss", text: "3 uncommitted changes" },
				{ kind: "loss", text: "1 unpushed commit" },
				{ kind: "files", text: "The worktree's files" },
				{ kind: "chats", text: "1 chat" },
				{ kind: "branch", text: "Branch on this computer" },
			],
			note: "Can't be undone.",
		});
	});

	it("suggests archiving while work goes on: an open request or something running", () => {
		const open = endChoices(
			facts({
				request: { ...merged, number: 318, state: "open" },
				host: "dev-box",
			}),
		);
		expect(open.suggested).toBe("archive");
		expect(open.chips).toEqual([{ tone: "running", text: "#318 open" }]);
		expect(open.delete).toMatchObject({
			heading: "Deletes from dev-box",
			note: "#318 and its branch on origin stay; check it out again from Pull requests. Can't be undone.",
		});
		expect(open.delete).toMatchObject({
			items: expect.arrayContaining([
				{ kind: "branch", text: "Branch on dev-box" },
			]),
		});
		expect(endChoices(facts({ running: true })).suggested).toBe("archive");
		expect(endChoices(facts()).suggested).toBe("delete");
	});

	it("suggests archiving until it knows what deleting loses", () => {
		expect(endChoices(facts({ check: undefined }))).toMatchObject({
			delete: { kind: "checking" },
			suggested: "archive",
		});
		expect(
			endChoices(facts({ check: { problem: "git failed" } })),
		).toMatchObject({
			delete: { kind: "failed", problem: "git failed" },
			suggested: "archive",
		});
	});

	it("offers an archived worktree only deleting", () => {
		const choices = endChoices(
			facts({ archived: true, running: true, check: { ...clean, changes: 2 } }),
		);
		expect(choices).toMatchObject({
			title: "Delete fix/146?",
			chips: [],
			archive: false,
			suggested: "delete",
		});
	});

	it("says when the folder is gone already", () => {
		expect(
			endChoices(facts({ check: { ...clean, folder: false, chats: 0 } }))
				.delete,
		).toMatchObject({
			items: [
				{ kind: "files", text: "Its record; the folder is gone already" },
				{ kind: "branch", text: "Branch on this computer" },
			],
		});
	});

	it("keeps each key to one choice: A archives, D deletes, Shift D deletes and loses work", () => {
		const safe = endChoices(facts());
		const lossy = endChoices(facts({ check: { ...clean, changes: 1 } }));
		expect(choiceForKey(safe, key("a"))).toBe("archive");
		expect(choiceForKey(safe, key("d"))).toBe("delete");
		expect(choiceForKey(safe, key("D", true))).toBe("delete");
		expect(choiceForKey(lossy, key("d"))).toBeUndefined();
		expect(choiceForKey(lossy, key("D", true))).toBe("delete");
		expect(choiceForKey(safe, key("Enter"))).toBeUndefined();
		expect(choiceForKey(safe, { ...key("d"), ctrlKey: true })).toBeUndefined();
		expect(
			choiceForKey(endChoices(facts({ check: undefined })), key("d")),
		).toBeUndefined();
		expect(
			choiceForKey(endChoices(facts({ archived: true })), key("a")),
		).toBeUndefined();
	});
});
