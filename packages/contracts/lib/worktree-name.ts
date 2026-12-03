import { type ModelChoice, modelChoice } from "./settings/setting-spec.ts";

// Branch naming for new worktrees (docs/spec/02-worktrees.md): user-typed
// branch names are validated verbatim without templates, and per-project
// config controls whether worktrees started from an issue auto-generate a
// branch name with an optional model and prompt override.
export type WorktreeName =
	| { branch: string; folder: string }
	| { problem: string };

export type ProjectBranchNaming = {
	auto: boolean;
	model: ModelChoice | undefined;
	prompt: string | undefined;
};

// What git accepts as a branch name, narrowed to plain characters.
const validBranch = (name: string) =>
	name !== "HEAD" &&
	/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(name) &&
	!/\.\.|\/\/|\/\.|\.lock(?:\/|$)|\.$|\/$/.test(name);

// Validates a branch name directly, turning `/` into `-` for the folder name.
export const branchName = (text: string): WorktreeName => {
	const branch = text.trim();
	if (branch === "") return { problem: "Type a branch name" };
	if (!validBranch(branch)) {
		return { problem: `“${branch}” is not a branch name git takes` };
	}
	return { branch, folder: branch.replaceAll("/", "-") };
};

// Reads a project's automatic branch naming settings from its stored config.
export const readBranchNaming = (
	config: Readonly<Record<string, unknown>>,
): ProjectBranchNaming => {
	const model = modelChoice.safeParse(config["branchName.model"]);
	const prompt = config["branchName.prompt"];
	return {
		auto: config["branchName.auto"] === true,
		model: model.success ? model.data : undefined,
		prompt:
			typeof prompt === "string" && prompt.trim() !== "" ? prompt : undefined,
	};
};
