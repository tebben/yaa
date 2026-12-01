// What a new request starts with, before a model writes it
// (docs/spec/06-git-review-pr.md): from the branch's commits.

// "feat/parse-blocks" as "Parse blocks".
export const titleFromBranch = (branch: string): string => {
	const words = (branch.split("/").pop() ?? branch)
		.replace(/[-_]+/g, " ")
		.trim();
	return words === "" ? branch : words[0]?.toUpperCase() + words.slice(1);
};

// One commit gives its subject as the title and its body to the description
// as nothing; several give the branch's name as the title and the subjects
// as a list.
export const prefill = (
	subjects: readonly string[],
	branch: string,
): { title: string; description: string } => {
	const [only] = subjects;
	if (subjects.length === 1 && only !== undefined) {
		return { title: only, description: "" };
	}
	return {
		title: titleFromBranch(branch),
		description: subjects.map((subject) => `- ${subject}`).join("\n"),
	};
};
