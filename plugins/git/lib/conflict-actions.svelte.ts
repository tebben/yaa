import { conflictedChanges, resolveRequest } from "@yaa/contracts/conflicts";
import { errorMessage } from "@yaa/contracts/errors";
import type { GitChange } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import type { Question } from "./branch-actions.svelte.ts";
import type { Repo } from "./repo.svelte.ts";

type ConflictActionsOptions = {
	panel: PanelContext;
	repo: Repo;
	changes(): readonly GitChange[];
	ask(question: Question): void;
	fail(problem: string): void;
};

// What the panel does about conflicts and what git stopped in the middle of.
export const createConflictActions = ({
	panel,
	repo,
	changes,
	ask,
	fail,
}: ConflictActionsOptions) => {
	let chat: string | undefined;
	panel.agents.watchActive(
		(sessionId) => {
			chat = sessionId;
		},
		(reason) => fail(errorMessage(reason)),
	);
	let sent = $state(false);

	// Asks the active chat's agent about these files, or all conflicted ones.
	const resolveWithAgent = async (paths?: readonly string[]) => {
		const state = repo.state;
		const files = conflictedChanges(changes()).filter(
			({ path }) => paths?.includes(path) ?? true,
		);
		if (state === undefined || files.length === 0) return;
		if (chat === undefined) {
			fail("Start a chat to resolve conflicts with an agent");
			return;
		}
		try {
			await panel.agents.prompt(chat, resolveRequest(state, files), []);
			sent = true;
		} catch (error) {
			fail(errorMessage(error));
		}
	};

	return {
		get files() {
			return conflictedChanges(changes());
		},
		// The agent was asked, and its changes wait for review.
		get sent() {
			return sent && conflictedChanges(changes()).length > 0;
		},
		resolveWithAgent: (paths?: readonly string[]) =>
			void resolveWithAgent(paths),
		open(path: string, focus: boolean, keep = false) {
			panel.openDocument({ target: { kind: "merge", path }, focus, keep });
		},
		markResolved(path: string) {
			void repo.run({ kind: "resolve", path, take: "file" });
		},
		proceed: () => void repo.run({ kind: "continue" }),
		skip: () => void repo.run({ kind: "skip" }),
		abort() {
			ask({
				title: "Abort and go back to how it was before?",
				detail: "Conflicts you resolved so far are lost.",
				action: "Abort",
				run: () => void repo.run({ kind: "abort" }),
			});
		},
	};
};

export type ConflictActions = ReturnType<typeof createConflictActions>;
