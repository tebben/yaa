// What a new request starts with, before a model writes it
// (docs/spec/06-git-review-pr.md): from the branch's commits.

// "feat/parse-blocks" as "Parse blocks".
export const titleFromBranch = (branch: string): string => {
	const words = (branch.split("/").pop() ?? branch)
		.replace(/[-_]+/g, " ")
		.trim();
	return words === "" ? branch : words[0]?.toUpperCase() + words.slice(1);
};

// The description with `Closes #12` for the worktree's issue, which GitHub and
// GitLab take for a link and close the issue on merge. Their keys are plain
// numbers; another tracker's key, or an issue the description names already,
// changes nothing.
export const withClosing = (
	description: string,
	issueKey: string | undefined,
): string => {
	if (issueKey === undefined || !/^\d+$/.test(issueKey)) return description;
	const line = `Closes #${issueKey}`;
	if (new RegExp(`\\bcloses #${issueKey}\\b`, "i").test(description)) {
		return description;
	}
	const text = description.trimEnd();
	return text === "" ? line : `${text}\n\n${line}`;
};

// The title with the issue's key in front, `PROJ-123: Fix the tiles`, for a
// tracker whose keys are not plain numbers, which Jira reads to link the
// request to the ticket. A title that starts with the key already, and a
// number, which `Closes` takes, change nothing.
export const withTicket = (
	title: string,
	issueKey: string | undefined,
): string => {
	if (issueKey === undefined || /^\d+$/.test(issueKey)) return title;
	if (title.toUpperCase().startsWith(issueKey.toUpperCase())) return title;
	return `${issueKey}: ${title}`;
};

// A title and description tied to the worktree's issue, by whichever of the
// two its tracker reads.
export const withIssue = (
	draft: { title: string; description: string },
	issueKey: string | undefined,
): { title: string; description: string } => ({
	title: withTicket(draft.title, issueKey),
	description: withClosing(draft.description, issueKey),
});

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
