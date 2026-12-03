import { access } from "node:fs/promises";
import { join } from "node:path";

// Where agents keep a repository's skills; a `code-review` one there can
// replace the built-in instructions (docs/spec/14-review.md).
const SKILL_FILES = [
	".claude/skills/code-review/SKILL.md",
	".agents/skills/code-review/SKILL.md",
];

export const hasReviewSkill = async (dir: string): Promise<boolean> => {
	for (const file of SKILL_FILES) {
		if (
			await access(join(dir, file)).then(
				() => true,
				() => false,
			)
		) {
			return true;
		}
	}
	return false;
};
