import type { YaaServerState } from "@yaa/contracts/agent-context";
import type { QueuedPrompt } from "@yaa/contracts/agent-events";
import type { AnnotationSource } from "@yaa/contracts/annotations";
import type { PublishVerdict } from "@yaa/contracts/review";
import type {
	ChangeRequest,
	DraftReviewComment,
	ReviewComment,
} from "@yaa/contracts/source-control";
import type { BranchChanges } from "@yaa/contracts/worktree-files";

// What reviews need from the rest of core, each as the review sees it.

// The worktree as a review needs it.
export type ReviewWorktree = {
	path: string;
	// The branch a review compares with when there is no request.
	target: string;
	issue: { key: string; title: string; url: string } | undefined;
	bypass: boolean;
};

// The change request of the worktree's branch on the source-control host,
// and the account signed in there.
export type HostRequest = {
	request: ChangeRequest;
	term: string;
	fork: boolean;
	account: string | undefined;
};

export type ReviewHost = {
	request(worktree: string): Promise<HostRequest | null>;
	issue(
		worktree: string,
		key: string,
	): Promise<{ title: string; description: string; url: string }>;
	submit(
		worktree: string,
		review: {
			number: number;
			headSha: string;
			outcome: PublishVerdict;
			body: string;
			comments: DraftReviewComment[];
		},
	): Promise<{ url: string; outcome: PublishVerdict }>;
	reply(
		worktree: string,
		reply: {
			number: number;
			commentId: string;
			threadId: string | undefined;
			body: string;
		},
	): Promise<ReviewComment>;
	comments(worktree: string, number: number): Promise<ReviewComment[]>;
};

export type ReviewGit = {
	branchChanges(dir: string, target: string): Promise<BranchChanges>;
	subjectsSince(dir: string, commit: string): Promise<string[]>;
	diffBetween(dir: string, from: string, to: string): Promise<string>;
	changedSince(dir: string, commit: string): Promise<string[]>;
	commitOf(dir: string, revision: string): Promise<string | undefined>;
	// The text of a file in the source; undefined when there is none.
	read(
		dir: string,
		source: AnnotationSource,
		path: string,
	): Promise<string | undefined>;
};

export type ReviewAgents = {
	start(worktree: string, provider: string): Promise<string>;
	setConfig(chat: string, configId: string, value: string): Promise<void>;
	// Whether the worktree's agents get the `yaa` server, with the review tools.
	yaaServer(worktree: string): YaaServerState;
	prompt(
		chat: string,
		text: string,
		details?: Pick<QueuedPrompt, "label" | "review">,
	): Promise<void>;
	queued(chat: string): QueuedPrompt[];
	dequeue(chat: string, message: string): QueuedPrompt;
	// The provider's name, which its findings are signed with.
	name(provider: string): string;
	// The chat's provider; undefined when the chat is gone.
	provider(chat: string): string | undefined;
};
