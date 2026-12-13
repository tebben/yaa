import type { WorkflowDefinitionIn } from "@yaa/contracts/workflow";

// The workflows yaa ships, which Add workflow from template copies into a
// project or the app (docs/spec/10-workflows.md, Examples). A copy is the
// user's to change.

const pickUpAnIssue: WorkflowDefinitionIn = {
	id: "pick-up-an-issue",
	name: "Pick up an issue",
	description:
		"Plan an issue with your approval, build it until the check passes, review and fix it, push and open a change request, and fix CI until it is green.",
	inputs: {
		issue: { type: "issue", title: "Issue" },
		agent: {
			type: "agent",
			title: "Agent",
			default: { provider: "claude", permissionMode: "risky" },
		},
		check: { type: "text", title: "Check command", default: "pnpm run check" },
	},
	stages: [
		{ id: "plan", title: "Plan" },
		{ id: "build", title: "Build" },
		{ id: "review", title: "Review" },
		{ id: "ship", title: "Ship" },
		{ id: "ci", title: "CI" },
	],
	start: "worktree",
	steps: {
		worktree: {
			type: "worktree.create",
			title: "Create the worktree",
			stage: "plan",
			with: { from: "issue" },
			next: "planning",
		},
		planning: {
			type: "repeat",
			title: "Plan until approved",
			stage: "plan",
			with: {
				body: "plan",
				until: { path: "steps.approvePlan.approved", op: "truthy" },
				limit: 5,
			},
			next: "build",
		},
		plan: {
			type: "agent.prompt",
			title: "Write the plan",
			stage: "plan",
			with: {
				agent: "agent",
				prompt:
					'Plan the work for issue {{ inputs.issue.key }}: {{ inputs.issue.title }}.\n\n{{ quote(inputs.issue.description) }}\n\nRead the code it touches first. Do not change any files yet.\n\n{{ default(steps.approvePlan.note, "") }}',
				output: {
					plan: { type: "string", description: "The plan in Markdown" },
					steps: { type: "list", description: "The steps, one line each" },
					risk: { type: "string", enum: ["low", "medium", "high"] },
				},
			},
			next: "approvePlan",
		},
		approvePlan: {
			type: "approve",
			title: "Approve the plan",
			stage: "plan",
			with: {
				title: "Approve the plan for {{ inputs.issue.key }}",
				body: "{{ steps.plan.plan }}\n\nRisk: {{ steps.plan.risk }}",
				show: [{ step: "plan" }],
			},
		},
		build: {
			type: "agent.prompt",
			title: "Build it",
			stage: "build",
			with: {
				agent: "agent",
				prompt:
					"Carry out the plan you wrote and the user approved. Add or change tests where the change needs them. Do not commit.",
				output: {
					summary: {
						type: "string",
						description:
							"A commit message: a one-line subject, a blank line and what changed and why",
					},
				},
			},
			next: "checking",
		},
		checking: {
			type: "repeat",
			title: "Check until it passes",
			stage: "build",
			with: {
				body: "check",
				until: { path: "steps.check.ok", op: "truthy" },
				limit: 3,
			},
			next: "reviewing",
		},
		check: {
			type: "shell",
			title: "Run the check",
			stage: "build",
			with: { command: "{{ inputs.check }}", allowFailure: true },
			next: "checkFailed",
		},
		checkFailed: {
			type: "if",
			title: "Did the check fail?",
			stage: "build",
			with: { condition: { path: "steps.check.ok", op: "falsy" } },
			next: { true: "fixCheck" },
		},
		fixCheck: {
			type: "agent.prompt",
			title: "Fix the check",
			stage: "build",
			with: {
				agent: "agent",
				prompt:
					"The check `{{ inputs.check }}` failed. Fix what it reports. Do not commit.\n\n{{ quote(steps.check.output) }}",
			},
		},
		reviewing: {
			type: "repeat",
			title: "Review until no Must findings",
			stage: "review",
			with: {
				body: "review",
				until: { path: "steps.review.must", op: "eq", value: 0 },
				limit: 3,
			},
			next: "shipping",
		},
		review: {
			type: "agent.review",
			title: "Review and fix Must findings",
			stage: "review",
			with: { agent: "agent" },
		},
		shipping: {
			type: "repeat",
			title: "Push once approved",
			stage: "ship",
			with: {
				body: "push",
				until: { path: "steps.push.approved", op: "truthy" },
				limit: 5,
			},
			next: "commit",
		},
		push: {
			type: "approve",
			title: "Review and push",
			stage: "ship",
			with: {
				title: "Review and push {{ inputs.issue.key }}",
				body: "The changes are committed and pushed as one commit, and a change request is opened. Reject with a note to have the agent change something first.",
				fields: [
					{
						id: "message",
						type: "longText",
						label: "Commit message",
						default: "{{ default(steps.build.summary, inputs.issue.title) }}",
					},
					{
						id: "draft",
						type: "yesNo",
						label: "Open as a draft",
						default: "no",
					},
				],
				show: ["changes"],
			},
			next: { rejected: "amend" },
		},
		amend: {
			type: "agent.prompt",
			title: "Change it before pushing",
			stage: "ship",
			with: {
				agent: "agent",
				prompt:
					"Before this is pushed, the user asks for this change. Do not commit.\n\n{{ steps.push.note }}",
			},
		},
		commit: {
			type: "git",
			title: "Commit and push",
			stage: "ship",
			with: { action: "commitAndPush", message: "{{ steps.push.message }}" },
			next: "openChange",
		},
		openChange: {
			type: "change.create",
			title: "Open the change request",
			stage: "ship",
			with: {
				title: "{{ inputs.issue.key }}: {{ inputs.issue.title }}",
				description: "{{ steps.plan.plan }}\n\nCloses {{ inputs.issue.key }}.",
				draft: "{{ steps.push.draft }}",
			},
			next: "ci",
		},
		ci: {
			type: "repeat",
			title: "Fix CI until it is green",
			stage: "ci",
			with: {
				body: "checks",
				until: { path: "steps.checks.passed", op: "truthy" },
				limit: 3,
			},
		},
		checks: {
			type: "change.waitChecks",
			title: "Wait for the checks",
			stage: "ci",
			with: {},
			next: "ciFailed",
		},
		ciFailed: {
			type: "if",
			title: "Did CI fail?",
			stage: "ci",
			with: { condition: { path: "steps.checks.passed", op: "falsy" } },
			next: { true: "fixCi" },
		},
		fixCi: {
			type: "agent.prompt",
			title: "Fix CI",
			stage: "ci",
			with: {
				agent: "agent",
				prompt:
					"CI failed on the change request. Fix the cause. Do not commit.\n\n{{ quote(steps.checks.log) }}",
			},
			next: "pushFix",
		},
		pushFix: {
			type: "git",
			title: "Push the fix",
			stage: "ci",
			with: {
				action: "commitAndPush",
				message: "fix: CI for {{ inputs.issue.key }}",
			},
		},
	},
};

const reviewAPr: WorkflowDefinitionIn = {
	id: "review-a-pr",
	name: "Review a PR",
	description:
		"Check out a change request in a worktree, have an agent review it, and go through its findings yourself; you publish from the Review panel.",
	inputs: {
		change: { type: "change", title: "Change request" },
		agent: {
			type: "agent",
			title: "Agent",
			default: { provider: "claude", permissionMode: "risky" },
		},
	},
	stages: [{ id: "review", title: "Review" }],
	start: "worktree",
	steps: {
		worktree: {
			type: "worktree.create",
			title: "Check out the branch",
			stage: "review",
			with: { from: "change" },
			next: "review",
		},
		review: {
			type: "agent.review",
			title: "Review it",
			stage: "review",
			with: { agent: "agent" },
			next: "findings",
		},
		findings: {
			type: "ask",
			title: "Go through the findings",
			stage: "review",
			with: {
				title: "Go through the findings of #{{ inputs.change.number }}",
				body: "{{ steps.review.must }} Must and {{ steps.review.could }} Could findings. Publish from the Review panel, then mark this done.",
				show: ["chat"],
			},
		},
	},
};

const keepTicketStatus: WorkflowDefinitionIn = {
	id: "keep-ticket-status",
	name: "Keep the ticket's status",
	description:
		"Moves an issue on as its work goes: to In Progress when a worktree is made from it, to In Review when its change request opens. Arm it in a project to run it.",
	inputs: {
		issue: { type: "issue", title: "Issue" },
		started: {
			type: "text",
			title: "Status once started",
			default: "In Progress",
		},
		review: { type: "text", title: "Status in review", default: "In Review" },
	},
	triggers: [
		{
			type: "event",
			event: "worktree.created",
			when: { path: "event.issue", op: "truthy" },
		},
		{
			type: "event",
			event: "change.opened",
			when: { path: "event.issue", op: "truthy" },
		},
	],
	start: "which",
	steps: {
		which: {
			type: "if",
			title: "Started or in review?",
			with: {
				condition: {
					path: "trigger.event.type",
					op: "eq",
					value: "worktree.created",
				},
			},
			next: { true: "start", false: "review" },
		},
		start: {
			type: "issue.move",
			title: "Move to started",
			with: { key: "{{ inputs.issue.key }}", to: "{{ inputs.started }}" },
		},
		review: {
			type: "issue.move",
			title: "Move to review",
			with: { key: "{{ inputs.issue.key }}", to: "{{ inputs.review }}" },
		},
	},
};

const answerAsABot: WorkflowDefinitionIn = {
	id: "answer-as-a-bot",
	name: "Answer as a bot",
	description:
		"What a bot does with each message it hears: answers from the spaces it reads, then replies in the thread. Pick it on a bot's page. While the bot reads spaces beyond its own, each reply waits for you in the Inbox.",
	start: "answer",
	steps: {
		answer: {
			type: "bot.answer",
			title: "Answer the message",
			with: {},
			next: "reply",
		},
		reply: {
			type: "message.reply",
			title: "Reply in the thread",
			with: { text: "{{ steps.answer.text }}" },
		},
	},
};

export const TEMPLATES: readonly WorkflowDefinitionIn[] = [
	pickUpAnIssue,
	reviewAPr,
	keepTicketStatus,
	answerAsABot,
];
