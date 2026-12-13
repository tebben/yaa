import {
	ArrowRightLeft,
	Bell,
	Bookmark,
	Bot,
	FilePlus,
	FileText,
	GitBranch,
	GitCommitHorizontal,
	GitFork,
	GitPullRequest,
	Globe,
	Hand,
	Hourglass,
	ListChecks,
	ListOrdered,
	type LucideIcon,
	MessageSquare,
	MessageSquareReply,
	Puzzle,
	Repeat,
	ScanSearch,
	Search,
	Signpost,
	Split,
	SquareTerminal,
	ThumbsUp,
	Workflow,
} from "@lucide/svelte";
import {
	builtInSteps,
	type WorkflowCatalog,
	type WorkflowStep,
} from "@yaa/contracts/workflow";
import { type BuiltInType, pluginPick, type StepPick } from "./editing.ts";

// How the editor shows each step type: its name in the picker, what it
// does, its icon, and its group, whose colour edges the node
// (docs/design/ui.md, Workflows).

export type StepGroup =
	| "git"
	| "agent"
	| "flow"
	| "ask"
	| "shell"
	| "tracker"
	| "knowledge"
	| "plugin";

export type StepKind = {
	label: string;
	description: string;
	icon: LucideIcon;
	group: StepGroup;
};

export const STEP_KINDS: Record<BuiltInType, StepKind> = {
	"worktree.create": {
		label: "Create worktree",
		description:
			"A worktree for an issue, a change request or a worktree input",
		icon: GitBranch,
		group: "git",
	},
	"agent.prompt": {
		label: "Agent prompt",
		description: "Prompts the agent, with structured output if asked",
		icon: Bot,
		group: "agent",
	},
	"agent.review": {
		label: "Agent review",
		description: "Reviews the worktree's branch, with Must and Could findings",
		icon: ScanSearch,
		group: "agent",
	},
	shell: {
		label: "Shell",
		description: "Runs a command in the worktree; its output as text or JSON",
		icon: SquareTerminal,
		group: "shell",
	},
	git: {
		label: "Git",
		description: "Commits, pushes, or both",
		icon: GitCommitHorizontal,
		group: "git",
	},
	"change.create": {
		label: "Create change request",
		description: "Opens a pull or merge request for the branch",
		icon: GitPullRequest,
		group: "git",
	},
	"change.waitChecks": {
		label: "Wait for checks",
		description: "Waits for the change request's checks to pass or fail",
		icon: ListChecks,
		group: "git",
	},
	ask: {
		label: "Ask",
		description: "A form for you to fill in before the run goes on",
		icon: Hand,
		group: "ask",
	},
	approve: {
		label: "Approve",
		description: "Approve or reject, with a note",
		icon: ThumbsUp,
		group: "ask",
	},
	notify: {
		label: "Notify",
		description: "A notification",
		icon: Bell,
		group: "ask",
	},
	"issue.read": {
		label: "Read issue",
		description: "Reads an issue from the tracker",
		icon: FileText,
		group: "tracker",
	},
	"issue.comment": {
		label: "Comment on issue",
		description: "Comments on an issue",
		icon: MessageSquare,
		group: "tracker",
	},
	"issue.move": {
		label: "Move issue",
		description: "Moves an issue to a status",
		icon: ArrowRightLeft,
		group: "tracker",
	},
	"kb.search": {
		label: "Search knowledge",
		description: "Searches what the project may read",
		icon: Search,
		group: "knowledge",
	},
	"kb.ingest": {
		label: "Add to knowledge",
		description: "Adds a document to the project's space",
		icon: FilePlus,
		group: "knowledge",
	},
	"kb.remember": {
		label: "Propose a fact",
		description: "Proposes a fact for review in the Knowledge inbox",
		icon: Bookmark,
		group: "knowledge",
	},
	"bot.answer": {
		label: "Bot answers",
		description:
			"Answers the message that started a bot's run, from the spaces it reads",
		icon: Bot,
		group: "knowledge",
	},
	"message.reply": {
		label: "Reply in thread",
		description:
			"Posts a bot's reply in the message's thread, asking you first while it reads private spaces",
		icon: MessageSquareReply,
		group: "ask",
	},
	"workflow.run": {
		label: "Run workflow",
		description: "Runs another workflow and waits for it",
		icon: Workflow,
		group: "flow",
	},
	http: {
		label: "Web request",
		description: "Calls a URL; its status and body, parsed when JSON",
		icon: Globe,
		group: "shell",
	},
	wait: {
		label: "Wait",
		description: "Waits some minutes, or for an event, up to a timeout",
		icon: Hourglass,
		group: "flow",
	},
	if: {
		label: "If",
		description: "Goes one way or the other on a condition",
		icon: Split,
		group: "flow",
	},
	switch: {
		label: "Switch",
		description: "Goes the way its value names, or default",
		icon: Signpost,
		group: "flow",
	},
	forEach: {
		label: "For each",
		description: "Runs its body once per item of a list, up to a limit",
		icon: ListOrdered,
		group: "flow",
	},
	parallel: {
		label: "Parallel",
		description: "Runs branches at once and goes on when all have succeeded",
		icon: GitFork,
		group: "flow",
	},
	repeat: {
		label: "Repeat",
		description: "Runs its body again until a condition holds, up to a limit",
		icon: Repeat,
		group: "flow",
	},
};

// A plugin's step type as the editor shows it; one no loaded plugin
// contributes keeps its id.
const pluginKind = (uses: string, catalog: WorkflowCatalog): StepKind => {
	const type = catalog.steps.find(({ id }) => id === uses);
	return {
		label: type?.title ?? uses,
		description:
			type === undefined
				? "No loaded plugin contributes this step type"
				: type.description || `A step of the ${type.plugin} plugin`,
		icon: Puzzle,
		group: "plugin",
	};
};

// How the editor shows the step.
export const stepKind = (
	step: WorkflowStep,
	catalog: WorkflowCatalog,
): StepKind =>
	step.type === "plugin"
		? pluginKind(step.uses, catalog)
		: STEP_KINDS[step.type];

// What the Add a step picker lists: core's step types in the schema's
// order, then the loaded plugins'.
export const stepPicks = (
	catalog: WorkflowCatalog,
): { id: string; pick: StepPick; kind: StepKind }[] => [
	...builtInSteps.map((option) => {
		const type = option.shape.type.value;
		return { id: type, pick: { type }, kind: STEP_KINDS[type] };
	}),
	...catalog.steps.map((type) => ({
		id: type.id,
		pick: pluginPick(type),
		kind: pluginKind(type.id, catalog),
	})),
];

const firstLine = (text: string) => text.trim().split("\n")[0] ?? "";

// The line under a node's title: what the step does in short.
export const stepSummary = (step: WorkflowStep): string => {
	switch (step.type) {
		case "plugin":
			return step.uses;
		case "worktree.create":
			return `from ${step.with.from}`;
		case "agent.prompt":
			return `${step.with.agent} · ${firstLine(step.with.prompt)}`;
		case "agent.review":
			return step.with.agent;
		case "shell":
			return firstLine(step.with.command);
		case "git":
			return step.with.action;
		case "change.create":
		case "ask":
		case "approve":
		case "notify":
		case "kb.ingest":
		case "kb.remember":
			return firstLine(step.with.title);
		case "change.waitChecks":
			return `up to ${step.with.timeoutMinutes} min`;
		case "issue.read":
		case "issue.comment":
			return step.with.key;
		case "issue.move":
			return `to ${step.with.to}`;
		case "kb.search":
			return firstLine(step.with.query);
		case "bot.answer":
			return firstLine(step.with.instructions) || "the message";
		case "message.reply":
			return firstLine(step.with.text);
		case "workflow.run":
			return step.with.workflow;
		case "if":
			return "condition";
		case "repeat":
			return `until · max ${step.with.limit}`;
		case "http":
			return `${step.with.method} ${step.with.url}`;
		case "wait":
			return step.with.event === undefined
				? `${step.with.minutes ?? 0} min`
				: `for ${step.with.event}`;
		case "switch":
			return `${firstLine(step.with.value)} · ${step.with.cases.join(", ")}`;
		case "forEach":
			return `${step.with.items} · max ${step.with.limit}`;
		case "parallel":
			return step.with.branches.join(" · ");
	}
};
