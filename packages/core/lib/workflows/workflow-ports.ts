import type { AgentEvent, QueuedPrompt } from "@yaa/contracts/agent-events";
import type { Annotation } from "@yaa/contracts/annotations";
import type { AppEvent } from "@yaa/contracts/app-events";
import type { IssueRef } from "@yaa/contracts/issue-tracker";
import type { PermissionMode } from "@yaa/contracts/permission-modes";
import type {
	CreateWorktreeResult,
	Project,
	RefWorktreeResult,
	Worktree,
} from "@yaa/contracts/projects";
import type { ReviewReference, ReviewView } from "@yaa/contracts/review";
import type { ChangeRequest } from "@yaa/contracts/source-control";
import type { WorkflowCatalog } from "@yaa/contracts/workflow";
import type { MachineProcess } from "../machine/machine.ts";

// What workflows need from the rest of core, each as a run sees it.

export type HeardMessage = Extract<AppEvent, { type: "message.received" }>;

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
	// The issue of the project's tracker, `tracker` naming its connector.
	issue(project: string, key: string): Promise<WorkflowIssue>;
	comment(project: string, key: string, body: string): Promise<{ url: string }>;
	// The open issues assigned to the signed-in user.
	assigned(project: string): Promise<IssueRef[]>;
	// The status the issue moved to.
	move(project: string, key: string, to: string): Promise<string>;
	// The project's issue lists and requests are read again.
	refresh(project: string): void;
};

export type WorkflowIssue = {
	tracker: string;
	key: string;
	title: string;
	description: string;
	state: string;
	url: string;
	labels: string[];
	assignee: string | null;
	comments: { author: string; body: string }[];
};

// The project's knowledge (docs/spec/16-knowledge-base.md): what the
// project may read, its own space, and facts proposed for review.
export type WorkflowKnowledge = {
	search(
		project: string,
		query: string,
		limit: number,
	): Promise<{ text: string; found: number }>;
	ingest(project: string, title: string, text: string): Promise<number>;
	remember(
		project: string,
		title: string,
		body: string,
		author: string,
	): Promise<number>;
};

// What plugins add to workflows (docs/spec/10-workflows.md, Plugins): their
// step types, events and views, the templates they offer, and running their
// steps in the plugin host.
// A bot's run answering the message that started it
// (docs/spec/16-knowledge-base.md, Bots).
export type WorkflowBots = {
	answer(
		message: HeardMessage,
		instructions: string,
	): Promise<{ text: string; found: number }>;
	// Whether its replies wait for the user's approval.
	repliesAsk(bot: string): Promise<boolean>;
	reply(message: HeardMessage, text: string): Promise<{ message: string }>;
	name(bot: string): string;
};

export type WorkflowPlugins = {
	catalog(): WorkflowCatalog;
	templates(): Promise<{ plugin: string; data: unknown }[]>;
	run(params: {
		step: string;
		call: string;
		settings: Record<string, unknown>;
		run: { id: string; workflow: string; step: string };
		project: { id: string; path: string };
		worktree: WorkflowWorktree | null;
	}): Promise<{ output: Record<string, unknown> }>;
	cancel(call: string): void;
};

export type WorkflowPorts = {
	projects(): readonly Project[];
	createWorktree(params: {
		project: string;
		branch: string;
		base: string;
		issue?: IssueRef;
	}): Promise<CreateWorktreeResult>;
	worktreeForRef(params: {
		project: string;
		branch: string;
		ref: string;
	}): Promise<RefWorktreeResult>;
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
	knowledge: WorkflowKnowledge;
	bots: WorkflowBots;
	// Starts a shell command in the folder, on the folder's machine.
	shell(dir: string, command: string): MachineProcess;
	// Notifies of the run's worktree; a click opens the run.
	notify(run: string, worktree: string, title: string, body: string): void;
	// A web request, for the HTTP step.
	fetch(url: string, init: RequestInit): Promise<Response>;
	plugins: WorkflowPlugins;
};

export type WorkflowWorktree = Pick<Worktree, "id" | "path" | "branch">;
