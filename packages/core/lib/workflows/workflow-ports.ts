import type { AgentEvent, QueuedPrompt } from "@yaa/contracts/agent-events";
import type { Annotation } from "@yaa/contracts/annotations";
import type { IssueRef } from "@yaa/contracts/issue-tracker";
import type { PermissionMode } from "@yaa/contracts/permission-modes";
import type {
	CreateWorktreeResult,
	Project,
	Worktree,
} from "@yaa/contracts/projects";
import type { ReviewReference, ReviewView } from "@yaa/contracts/review";
import type { ChangeRequest } from "@yaa/contracts/source-control";
import type { MachineProcess } from "../machine/machine.ts";

// What workflows need from the rest of core, each as a run sees it.

export type WorkflowAgents = {
	start(
		worktree: string,
		provider: string,
		config: { model?: string; effort?: string },
	): Promise<string>;
	prompt(
		chat: string,
		text: string,
		details: Pick<QueuedPrompt, "label" | "workflow">,
	): Promise<void>;
	cancel(chat: string): void;
	// The chat's provider; undefined when the chat is gone.
	provider(chat: string): string | undefined;
	events(chat: string): readonly AgentEvent[];
	// Has the worktree's agents use the mode from now on.
	setPermissionMode(worktree: string, mode: PermissionMode): Promise<void>;
};

export type WorkflowReviews = {
	get(worktree: string): ReviewView | null;
	prepare(
		worktree: string,
	): Promise<{ references: ReviewReference[]; skill: boolean }>;
	start(
		worktree: string,
		options: {
			provider: string;
			references: ReviewReference[];
			focus?: string | undefined;
			skill: boolean;
		},
	): Promise<void>;
	fix(worktree: string, ids: readonly string[]): Promise<void>;
	rereview(worktree: string): Promise<void>;
	findings(worktree: string): readonly Annotation[];
};

export type WorkflowGit = {
	// The files with changes, staged or not.
	changed(dir: string): Promise<number>;
	// Stages every change and commits it; undefined when there was nothing.
	commitAll(dir: string, message: string): Promise<string | undefined>;
	push(worktree: string): Promise<void>;
	head(dir: string): Promise<string | undefined>;
};

export type WorkflowSourceControl = {
	// The latest request of the branch, or the one with the number.
	request(
		project: string,
		by: { branch: string } | { number: number },
	): Promise<ChangeRequest | null>;
	create(
		project: string,
		request: {
			title: string;
			description: string;
			sourceBranch: string;
			targetBranch: string;
			draft: boolean;
		},
	): Promise<ChangeRequest>;
	jobLog(project: string, number: number, job: string): Promise<string>;
	issue(
		project: string,
		key: string,
	): Promise<{ title: string; description: string; url: string }>;
	// The project's issue lists and requests are read again.
	refresh(project: string): void;
};

export type WorkflowPorts = {
	projects(): readonly Project[];
	createWorktree(params: {
		project: string;
		branch: string;
		base: string;
		issue?: IssueRef;
	}): Promise<CreateWorktreeResult>;
	createWorktreeFromRef(params: {
		project: string;
		branch: string;
		ref: string;
	}): Promise<CreateWorktreeResult>;
	// Ends when the worktree's setup steps end; their problem, if any.
	setupDone(worktree: string): Promise<string | undefined>;
	// A branch name for an issue by the project's automatic naming; undefined
	// when the project does not name branches by a model.
	branchName(
		project: string,
		issue: { key: string; title: string; description: string },
	): Promise<string | undefined>;
	agents: WorkflowAgents;
	reviews: WorkflowReviews;
	git: WorkflowGit;
	sourceControl: WorkflowSourceControl;
	// Starts a shell command in the folder, on the folder's machine.
	shell(dir: string, command: string): MachineProcess;
	notify(worktree: string, title: string, body: string): void;
};

export type WorkflowWorktree = Pick<Worktree, "id" | "path" | "branch">;
