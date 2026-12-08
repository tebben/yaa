import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	branchPrompt,
	createGeneratedText,
	fitPatches,
	generatedName,
	requestPrompt,
	requestText,
	splitPatch,
	unwrapReply,
} from "../generate.ts";
import { createGitService } from "../git.ts";

describe("fitPatches", () => {
	it("keeps what fits", () => {
		expect(fitPatches(["aa", "bb"], 10)).toBe("aabb");
	});

	it("keeps short patches whole and cuts the long ones evenly", () => {
		expect(fitPatches(["a".repeat(20), "bb", "c".repeat(20)], 12)).toBe(
			"aaaaa\n[cut]\nbbccccc\n[cut]\n",
		);
	});
});

describe("splitPatch", () => {
	it("gives one string for each file", () => {
		const patch = "diff --git a/a b/a\n+1\ndiff --git a/b b/b\n+2\n";
		expect(splitPatch(patch)).toEqual([
			"diff --git a/a b/a\n+1\n",
			"diff --git a/b b/b\n+2\n",
		]);
		expect(splitPatch("")).toEqual([]);
	});
});

describe("unwrapReply", () => {
	it("takes off a code fence or quotes", () => {
		expect(unwrapReply("```text\nfix: a\n\nbody\n```\n")).toBe(
			"fix: a\n\nbody",
		);
		expect(unwrapReply('"fix: a"')).toBe("fix: a");
		expect(unwrapReply("fix `a` and `b`")).toBe("fix `a` and `b`");
	});
});

describe("requestText", () => {
	it("takes the first line as the title and the rest as the description", () => {
		expect(requestText("Parse nested blocks\n\nNow a tree.\n- one\n")).toEqual({
			title: "Parse nested blocks",
			description: "Now a tree.\n- one",
		});
	});

	it("drops a heading mark and a code fence", () => {
		expect(requestText("```markdown\n# Fix it\nbody\n```")).toEqual({
			title: "Fix it",
			description: "body",
		});
	});

	it("gives an empty description for a one-line reply", () => {
		expect(requestText("Fix it")).toEqual({ title: "Fix it", description: "" });
	});
});

describe("requestPrompt", () => {
	it("lists the subjects and the changes below the instructions", () => {
		expect(
			requestPrompt("Write it", {
				subjects: ["feat: a", "fix: b"],
				patches: ["diff --git a/x b/x\n+1\n"],
				hint: "",
			}),
		).toBe(
			"Write it\n\n## Commit subjects, oldest first\nfeat: a\nfix: b\n\n## Changes\ndiff --git a/x b/x\n+1",
		);
	});

	it("passes on what the author typed, before the changes", () => {
		expect(
			requestPrompt("Write it", {
				subjects: ["feat: a"],
				patches: ["diff --git a/x b/x\n+1\n"],
				hint: "Mention the migration",
			}),
		).toBe(
			"Write it\n\n## Commit subjects, oldest first\nfeat: a\n\n## What the author typed: follow it where it gives instructions, build on it where it drafts the title and description\nMention the migration\n\n## Changes\ndiff --git a/x b/x\n+1",
		);
	});
});

describe("generatedName", () => {
	it("takes the first non-empty line without code fences", () => {
		expect(generatedName("feat/fix-logout\n\nwhy")).toBe("feat/fix-logout");
		expect(generatedName("```text\n\nfix/157-resize\n```")).toBe(
			"fix/157-resize",
		);
	});

	it("formats the issue key, title, description and optional hint into the branch prompt", () => {
		expect(
			branchPrompt(
				"Name it",
				{ key: "GEO-12", title: "Log out broken", description: "Details" },
				"prefer fix/",
			),
		).toBe(
			"Name it\n\n## Issue\nKey: GEO-12\nTitle: Log out broken\n\nDetails\n\n## Hint\nprefer fix/",
		);
	});
});

describe("createGeneratedText", () => {
	let dir = "";
	const git = (...args: string[]) => execFileSync("git", args, { cwd: dir });
	const write = (name: string, text: string) =>
		writeFileSync(join(dir, name), text);
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "yaa-generate-"));
		git("init", "-q", "-b", "main");
		git("config", "user.name", "Test");
		git("config", "user.email", "test@example.invalid");
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	// What the model is asked for a commit message.
	const asked = async (hint = "") => {
		let prompt = "";
		await createGeneratedText({
			settings: () => ({
				"generate.commitModel": { provider: "fake", model: "m" },
				"generate.commitPrompt": "Instructions",
			}),
			complete: async (_, sent) => {
				prompt = sent;
				return "message";
			},
			git: createGitService(),
		}).commitMessage(dir, hint);
		return prompt;
	};

	it("sends all changes, new files too, while nothing is staged", async () => {
		write("new.txt", "fresh\n");
		const prompt = await asked("my hint");
		expect(prompt).toContain("new file new.txt\nfresh");
		expect(prompt).toContain("my hint");
		expect(prompt).not.toContain("Recent commit subjects");
	});

	it("sends only the staged changes once there are some", async () => {
		write("a.txt", "one\n");
		git("add", "a.txt");
		git("commit", "-q", "-m", "first subject");
		write("a.txt", "two\n");
		git("add", "a.txt");
		write("other.txt", "unrelated\n");
		const prompt = await asked();
		expect(prompt).toContain("first subject");
		expect(prompt).toContain("+two");
		expect(prompt).not.toContain("unrelated");
	});

	it("says when there is nothing to describe", async () => {
		await expect(asked()).rejects.toThrow("There are no changes");
	});

	it("writes a change request from the commits beyond the target", async () => {
		write("a.txt", "base\n");
		git("add", "a.txt");
		git("commit", "-q", "-m", "base commit");
		git("checkout", "-q", "-b", "feature");
		write("a.txt", "changed\n");
		git("commit", "-q", "-am", "feature commit");
		let prompt = "";
		const text = createGeneratedText({
			settings: () => ({
				"generate.requestModel": { provider: "fake", model: "m" },
				"generate.requestPrompt": "Instructions",
			}),
			complete: async (_, sent) => {
				prompt = sent;
				return "Title\n\nBody";
			},
			git: createGitService(),
		});
		expect(await text.changeRequest(dir, "main", "")).toEqual({
			title: "Title",
			description: "Body",
		});
		expect(prompt).toContain("feature commit");
		expect(prompt).not.toContain("base commit");
		expect(prompt).toContain("+changed");
		await expect(text.changeRequest(dir, "nowhere", "")).rejects.toThrow(
			"does not exist",
		);
		git("checkout", "-q", "main");
		await expect(text.changeRequest(dir, "main", "")).rejects.toThrow(
			"no commits",
		);
	});

	it("generates a branch name only when enabled on the project, using project overrides over global defaults", async () => {
		const issue = {
			key: "157",
			title: "Resize menu",
			description: "Drag edge",
		};
		const disabled = createGeneratedText({
			settings: () => ({
				"generate.branchModel": { provider: "fake", model: "global" },
				"generate.branchPrompt": "Global prompt",
			}),
			projectConfig: () => ({
				sourceControl: null,
				issueTracker: null,
				config: {},
			}),
			complete: async () => "feat/157-resize",
			git: createGitService(),
		});
		await expect(disabled.worktreeName("p1", issue)).rejects.toThrow(
			"not enabled",
		);

		const noModel = createGeneratedText({
			settings: () => ({}),
			projectConfig: () => ({
				sourceControl: null,
				issueTracker: null,
				config: { "branchName.auto": true },
			}),
			complete: async () => "name",
			git: createGitService(),
		});
		await expect(noModel.worktreeName("p1", issue)).rejects.toThrow(
			"Pick a model",
		);

		let usedModel: unknown;
		let usedPrompt = "";
		const withDefaults = createGeneratedText({
			settings: () => ({
				"generate.branchModel": { provider: "fake", model: "global" },
				"generate.branchPrompt": "Global prompt",
			}),
			projectConfig: () => ({
				sourceControl: null,
				issueTracker: null,
				config: { "branchName.auto": true },
			}),
			complete: async (choice, prompt) => {
				usedModel = choice;
				usedPrompt = prompt;
				return "feat/157-resize";
			},
			git: createGitService(),
		});
		await expect(withDefaults.worktreeName("p1", issue)).resolves.toBe(
			"feat/157-resize",
		);
		expect(usedModel).toEqual({ provider: "fake", model: "global" });
		expect(usedPrompt).toContain("Global prompt");
		expect(usedPrompt).toContain("Key: 157");

		const withOverrides = createGeneratedText({
			settings: () => ({
				"generate.branchModel": { provider: "fake", model: "global" },
				"generate.branchPrompt": "Global prompt",
			}),
			projectConfig: () => ({
				sourceControl: null,
				issueTracker: null,
				config: {
					"branchName.auto": true,
					"branchName.model": { provider: "claude", model: "haiku" },
					"branchName.prompt": "Project prompt",
				},
			}),
			complete: async (choice, prompt) => {
				usedModel = choice;
				usedPrompt = prompt;
				return "fix/157-drag";
			},
			git: createGitService(),
		});
		await expect(withOverrides.worktreeName("p1", issue)).resolves.toBe(
			"fix/157-drag",
		);
		expect(usedModel).toEqual({ provider: "claude", model: "haiku" });
		expect(usedPrompt).toContain("Project prompt");
		expect(usedPrompt).not.toContain("Global prompt");
	});
});
