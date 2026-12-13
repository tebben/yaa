import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorktreeFiles } from "../files.ts";
import {
	branchPrompt,
	createGeneratedText,
	fitPatches,
	generatedName,
	issuePrompt,
	issueText,
	readIssueTemplates,
	requestPrompt,
	requestText,
	splitPatch,
	unwrapReply,
} from "../generate.ts";
import { createGitService } from "../git.ts";
import { localMachine } from "../machine.ts";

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
			projectPath: () => dir,
			git: createGitService({ machineAt: () => localMachine }),
			files: createWorktreeFiles(() => localMachine.files),
		}).commitMessage("w", dir, hint);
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
			projectPath: () => dir,
			git: createGitService({ machineAt: () => localMachine }),
			files: createWorktreeFiles(() => localMachine.files),
		});
		expect(await text.changeRequest("w", dir, "main", "")).toEqual({
			title: "Title",
			description: "Body",
		});
		expect(prompt).toContain("feature commit");
		expect(prompt).not.toContain("base commit");
		expect(prompt).toContain("+changed");
		await expect(text.changeRequest("w", dir, "nowhere", "")).rejects.toThrow(
			"does not exist",
		);
		git("checkout", "-q", "main");
		await expect(text.changeRequest("w", dir, "main", "")).rejects.toThrow(
			"no commits",
		);
	});

	it("generates a branch name only when enabled on the project, by the settings in use at the project", async () => {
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
			projectPath: () => dir,
			git: createGitService({ machineAt: () => localMachine }),
			files: createWorktreeFiles(() => localMachine.files),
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
			projectPath: () => dir,
			git: createGitService({ machineAt: () => localMachine }),
			files: createWorktreeFiles(() => localMachine.files),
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
			projectPath: () => dir,
			git: createGitService({ machineAt: () => localMachine }),
			files: createWorktreeFiles(() => localMachine.files),
		});
		await expect(withDefaults.worktreeName("p1", issue)).resolves.toBe(
			"feat/157-resize",
		);
		expect(usedModel).toEqual({ provider: "fake", model: "global" });
		expect(usedPrompt).toContain("Global prompt");
		expect(usedPrompt).toContain("Key: 157");

		const withOverrides = createGeneratedText({
			settings: ({ project }) =>
				project === "p1"
					? {
							"generate.branchModel": { provider: "claude", model: "haiku" },
							"generate.branchPrompt": "Project prompt",
						}
					: {
							"generate.branchModel": { provider: "fake", model: "global" },
							"generate.branchPrompt": "Global prompt",
						},
			projectConfig: () => ({
				sourceControl: null,
				issueTracker: null,
				config: { "branchName.auto": true },
			}),
			complete: async (choice, prompt) => {
				usedModel = choice;
				usedPrompt = prompt;
				return "fix/157-drag";
			},
			projectPath: () => dir,
			git: createGitService({ machineAt: () => localMachine }),
			files: createWorktreeFiles(() => localMachine.files),
		});
		await expect(withOverrides.worktreeName("p1", issue)).resolves.toBe(
			"fix/157-drag",
		);
		expect(usedModel).toEqual({ provider: "claude", model: "haiku" });
		expect(usedPrompt).toContain("Project prompt");
		expect(usedPrompt).not.toContain("Global prompt");
	});

	describe("issueDraft", () => {
		const input = {
			note: "crash on resize",
			quote: "",
			labels: ["bug", "ui"],
			similar: [],
		};
		const drafted = (
			config: Record<string, unknown>,
			project: Record<string, unknown> = {},
		) => {
			const asked: { model?: unknown; prompt: string } = { prompt: "" };
			const text = createGeneratedText({
				settings: (at) => ({
					"generate.issueModel": { provider: "fake", model: "global" },
					"generate.issuePrompt": "Global prompt",
					...(at.project === "p1" ? project : {}),
				}),
				projectConfig: () => ({
					sourceControl: null,
					issueTracker: null,
					config,
				}),
				projectPath: () => dir,
				complete: async (choice, prompt) => {
					asked.model = choice;
					asked.prompt = prompt;
					return "Fix the crash on resize\n\nIt crashes.\n\nLabels: Bug, docs";
				},
				git: createGitService({ machineAt: () => localMachine }),
				files: createWorktreeFiles(() => localMachine.files),
			});
			return { asked, draft: text.issueDraft("p1", input) };
		};

		it("drafts with Generated text's model and the repository's templates", async () => {
			mkdirSync(join(dir, ".github/ISSUE_TEMPLATE"), { recursive: true });
			write(".github/ISSUE_TEMPLATE/bug.md", "## Steps\n");
			const { asked, draft } = drafted({});
			await expect(draft).resolves.toEqual({
				title: "Fix the crash on resize",
				body: "It crashes.",
				labels: ["bug"],
			});
			expect(asked.model).toEqual({ provider: "fake", model: "global" });
			expect(asked.prompt).toContain("Global prompt");
			expect(asked.prompt).toContain("### .github/ISSUE_TEMPLATE/bug.md");
		});

		it("takes the project's model and prompt, and leaves templates out when it says so", async () => {
			mkdirSync(join(dir, ".github/ISSUE_TEMPLATE"), { recursive: true });
			write(".github/ISSUE_TEMPLATE/bug.md", "## Steps\n");
			const { asked, draft } = drafted(
				{ "issue.templates": false },
				{
					"generate.issueModel": { provider: "claude", model: "haiku" },
					"generate.issuePrompt": "Project prompt",
				},
			);
			await draft;
			expect(asked.model).toEqual({ provider: "claude", model: "haiku" });
			expect(asked.prompt).toContain("Project prompt");
			expect(asked.prompt).not.toContain("Global prompt");
			expect(asked.prompt).not.toContain("ISSUE_TEMPLATE");
		});

		it("asks for a model when neither the project nor Settings has one", async () => {
			const text = createGeneratedText({
				settings: () => ({}),
				projectPath: () => dir,
				complete: async () => "",
				git: createGitService({ machineAt: () => localMachine }),
				files: createWorktreeFiles(() => localMachine.files),
			});
			await expect(text.issueDraft("p1", input)).rejects.toThrow(
				"Pick a model for issues",
			);
		});
	});
});

describe("readIssueTemplates", () => {
	let dir = "";
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "yaa-templates-"));
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	it("reads GitHub's and GitLab's templates, without GitHub's chooser config", async () => {
		mkdirSync(join(dir, ".github/ISSUE_TEMPLATE/nested"), { recursive: true });
		mkdirSync(join(dir, ".gitlab/issue_templates"), { recursive: true });
		writeFileSync(join(dir, ".github/ISSUE_TEMPLATE/feature.yml"), "name: F\n");
		writeFileSync(join(dir, ".github/ISSUE_TEMPLATE/bug.md"), "Bug\n");
		writeFileSync(join(dir, ".github/ISSUE_TEMPLATE/config.yml"), "x\n");
		writeFileSync(join(dir, ".github/ISSUE_TEMPLATE/notes.txt"), "x\n");
		writeFileSync(join(dir, ".gitlab/issue_templates/Default.md"), "GL\n");
		await expect(
			readIssueTemplates(
				createWorktreeFiles(() => localMachine.files),
				dir,
			),
		).resolves.toEqual([
			{ path: ".github/ISSUE_TEMPLATE/bug.md", text: "Bug\n" },
			{ path: ".github/ISSUE_TEMPLATE/feature.yml", text: "name: F\n" },
			{ path: ".gitlab/issue_templates/Default.md", text: "GL\n" },
		]);
	});

	it("gives none for a repository without templates", async () => {
		await expect(
			readIssueTemplates(
				createWorktreeFiles(() => localMachine.files),
				dir,
			),
		).resolves.toEqual([]);
	});
});

describe("issuePrompt", () => {
	it("puts the note, quote, labels, similar issues and templates below the instructions, then the reply's format", () => {
		const prompt = issuePrompt("Write it", {
			note: "crash",
			quote: "> log",
			labels: ["bug"],
			similar: [{ key: "#204", title: "Crash on start" }],
			templates: [{ path: "t.md", text: "## Steps" }],
		});
		expect(prompt).toMatch(
			/^Write it\n\n## Note\ncrash\n\n## Quote[^\n]*\n> log\n\n## Labels of the repository\nbug\n\n## Similar open issues\n#204 Crash on start\n\n## Issue templates[^\n]*\n### t\.md\n## Steps\n\n## Reply format\n/,
		);
	});

	it("leaves out what is empty", () => {
		const prompt = issuePrompt("Write it", {
			note: "crash",
			quote: "",
			labels: [],
			similar: [],
			templates: [],
		});
		expect(prompt).not.toContain("## Quote");
		expect(prompt).not.toContain("## Labels");
		expect(prompt).not.toContain("## Issue templates");
	});
});

describe("issueText", () => {
	it("reads the title, the body and only the repository's labels", () => {
		expect(
			issueText(
				"```markdown\n# Fix it\n\n## Problem\nIt breaks.\n\nLabels: `UI`, bug, wontfix, ui\n```",
				["bug", "ui"],
			),
		).toEqual({
			title: "Fix it",
			body: "## Problem\nIt breaks.",
			labels: ["ui", "bug"],
		});
	});

	it("reads a reply without a labels line", () => {
		expect(issueText("Fix it\n\nBody", ["bug"])).toEqual({
			title: "Fix it",
			body: "Body",
			labels: [],
		});
		expect(issueText("Fix it\nLabels:", ["bug"])).toEqual({
			title: "Fix it",
			body: "",
			labels: [],
		});
	});
});
