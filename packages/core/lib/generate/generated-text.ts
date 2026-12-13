import type { ProjectConnectorConfig } from "@yaa/contracts/connectors";
import { readIssueDrafting } from "@yaa/contracts/new-issue";
import { coreSettings, type ModelChoice } from "@yaa/contracts/settings";
import { readBranchNaming } from "@yaa/contracts/worktree-name";
import * as z from "zod";
import type { GitService } from "../git/git-service.ts";
import { readIssueTemplates, type TemplateFiles } from "./issue-templates.ts";
import {
	type BranchIssue,
	branchPrompt,
	commitPrompt,
	generatedName,
	type IssueInput,
	issuePrompt,
	issueText,
	requestPrompt,
	requestText,
	reviewSummaryPrompt,
	splitPatch,
	unwrapReply,
} from "./prompt-text.ts";

const SUBJECTS = 20;

const settings = z.object(coreSettings).pick({
	"generate.commitModel": true,
	"generate.commitPrompt": true,
	"generate.branchModel": true,
	"generate.branchPrompt": true,
	"generate.requestModel": true,
	"generate.requestPrompt": true,
	"generate.issueModel": true,
	"generate.issuePrompt": true,
	"generate.workflowModel": true,
	"generate.workflowPrompt": true,
});

type Options = {
	settings(): Record<string, unknown>;
	projectConfig?: (project: string) => ProjectConnectorConfig;
	// The project's main checkout, where its issue templates are read.
	projectPath(project: string): string;
	complete(choice: ModelChoice, prompt: string): Promise<string>;
	git: Pick<GitService, "changes" | "diff" | "subjects" | "branchWork">;
	// The files of the worktrees git works in.
	files: TemplateFiles;
};

const unpicked = (task: string) =>
	new Error(`Pick a model for ${task} in Settings, under Generated text`);

// The text core has a model write (docs/spec/05-agents-chat.md): what each
// task sends along, and what it takes from the reply.
export const createGeneratedText = ({
	settings: values,
	projectConfig,
	projectPath,
	complete,
	git,
	files,
}: Options) => {
	// An untracked file has no patch of git's, so its text stands for one.
	const untracked = async (dir: string, path: string) => {
		const file = await files.readText(dir, path);
		const content = file.kind === "text" ? file.text : `[${file.kind}]`;
		return `new file ${path}\n${content}\n`;
	};

	// The staged changes, or all of them when nothing is staged.
	const changed = async (dir: string) => {
		const changes = await git.changes(dir);
		if (changes.some((change) => change.staged !== null)) {
			return splitPatch(await git.diff(dir, "staged"));
		}
		if (changes.length === 0) throw new Error("There are no changes");
		const added = await Promise.all(
			changes
				.filter((change) => change.unstaged === "untracked")
				.map(({ path }) => untracked(dir, path)),
		);
		return [...splitPatch(await git.diff(dir, "unstaged")), ...added];
	};

	return {
		async commitMessage(dir: string, hint: string) {
			const read = settings.parse(values());
			const choice = read["generate.commitModel"];
			if (choice === null) throw unpicked("commit messages");
			const prompt = commitPrompt(read["generate.commitPrompt"], {
				patches: await changed(dir),
				subjects: await git.subjects(dir, SUBJECTS),
				hint,
			});
			return unwrapReply(await complete(choice, prompt));
		},
		async changeRequest(dir: string, target: string, hint: string) {
			const read = settings.parse(values());
			const choice = read["generate.requestModel"];
			if (choice === null) throw unpicked("change requests");
			const work = await git.branchWork(dir, target);
			if (work.subjects.length === 0) {
				throw new Error(`The branch has no commits beyond ${target}`);
			}
			const prompt = requestPrompt(read["generate.requestPrompt"], {
				patches: splitPatch(work.patch),
				subjects: work.subjects,
				hint,
			});
			return requestText(await complete(choice, prompt));
		},
		// By the change requests' model, which writes for the same reader.
		async reviewSummary(report: string) {
			const choice = settings.parse(values())["generate.requestModel"];
			if (choice === null) throw unpicked("change requests");
			return unwrapReply(await complete(choice, reviewSummaryPrompt(report)));
		},
		// The project's issue prompt, else Generated text's.
		issuePrompt: (project: string) =>
			readIssueDrafting(projectConfig?.(project).config ?? {}).prompt ??
			settings.parse(values())["generate.issuePrompt"],
		// With the project's issue model and prompt, else Generated text's.
		async issueDraft(project: string, input: Omit<IssueInput, "templates">) {
			const drafting = readIssueDrafting(projectConfig?.(project).config ?? {});
			const read = settings.parse(values());
			const choice = drafting.model ?? read["generate.issueModel"];
			if (choice === null) {
				throw new Error(
					"Pick a model for issues in project settings or Settings, under Generated text",
				);
			}
			const templates = drafting.templates
				? await readIssueTemplates(files, projectPath(project))
				: [];
			const prompt = issuePrompt(
				drafting.prompt ?? read["generate.issuePrompt"],
				{ ...input, templates },
			);
			return issueText(await complete(choice, prompt), input.labels);
		},
		// The workflow model's reply to its instructions and `facts`: the
		// workflow, its guide and what the user asked.
		async workflowChange(facts: string) {
			const read = settings.parse(values());
			const choice = read["generate.workflowModel"];
			if (choice === null) throw unpicked("workflows");
			return unwrapReply(
				await complete(
					choice,
					`${read["generate.workflowPrompt"]}\n\n${facts}`,
				),
			);
		},
		async worktreeName(project: string, issue: BranchIssue, hint?: string) {
			const naming = readBranchNaming(projectConfig?.(project).config ?? {});
			if (!naming.auto) {
				throw new Error(
					"Automatic branch naming is not enabled for this project",
				);
			}
			const read = settings.parse(values());
			const choice = naming.model ?? read["generate.branchModel"];
			if (choice === null) {
				throw new Error(
					"Pick a model for branch names in project settings or Settings, under Generated text",
				);
			}
			const instructions = naming.prompt ?? read["generate.branchPrompt"];
			const prompt = branchPrompt(instructions, issue, hint);
			return generatedName(await complete(choice, prompt));
		},
	};
};

export type GeneratedText = ReturnType<typeof createGeneratedText>;
