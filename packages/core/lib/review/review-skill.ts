import type { WorktreeFiles } from "../files/file-operations.ts";

// Where agents keep a repository's skills; a `code-review` one there can
// replace the built-in instructions (docs/spec/14-review.md).
const SKILL_FILES = [
	".claude/skills/code-review/SKILL.md",
	".agents/skills/code-review/SKILL.md",
];

export const hasReviewSkillIn =
	(files: Pick<WorktreeFiles, "exists">) =>
	async (dir: string): Promise<boolean> => {
		for (const file of SKILL_FILES) {
			if (await files.exists(dir, file)) return true;
		}
		return false;
	};
