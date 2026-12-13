import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import { errorMessage } from "@yaa/contracts/errors";
import {
	type IssueSummary,
	issueTrackerProtocol,
} from "@yaa/contracts/issue-tracker";
import type { Project } from "@yaa/contracts/projects";
import type { WorkflowInput } from "@yaa/contracts/workflow";
import type { InputValue, WorkflowEntry } from "@yaa/contracts/workflow-run";
import type { WorkflowItem } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";
import type { PaletteSource } from "../palette/index.ts";
import { createConnectorAccess } from "../plugins/index.ts";

type StartOptions = {
	core: CoreConnection;
	pick(source: PaletteSource): void;
	project(id: string): Project | undefined;
	report(message: string): void;
	// Shows the run's worktree once the run has one, or its page.
	started(project: string, run: string): void;
};

// Whether the input takes the item, as an issue input takes an issue.
const takes = (input: WorkflowInput, item: WorkflowItem) =>
	input.type === item.kind;

// The Run workflow picker (docs/spec/10-workflows.md, Starting a run): the
// workflow, then each of its inputs in turn, in the palette. An item a run
// starts from fills in the first input of its kind; an agent input offers
// the workflow's default first, then the other ready agents with its
// permission mode; a project input takes the project.
export const createWorkflowStart = ({
	core,
	pick,
	project,
	report,
	started,
}: StartOptions) => {
	const { client } = core;
	const access = createConnectorAccess({
		core,
		track: (disposable) => disposable,
	});

	// The tracker's open issues matching what is typed, as they come.
	const issueSource = (
		projectId: string,
		title: string,
		accept: (value: InputValue) => void,
	): PaletteSource => {
		let found = $state.raw<readonly IssueSummary[]>([]);
		// Not state: it is set while the palette reads the items.
		let searched = "";
		let failed = $state<string>();
		let tracker = "";
		// The open issues whose words match, and the issue a typed key names.
		const search = async (query: string) => {
			const match = await access.issueTrackerFor(projectId);
			if (match === undefined) {
				throw new Error(
					"The project has no issue tracker: choose one in its overview",
				);
			}
			tracker = match.connector;
			const client = access.client(match.connector, issueTrackerProtocol);
			const named = await client
				.request("issues.resolveId", { input: query, prefix: "" })
				.then(({ key }) =>
					client.request("issues.get", { repo: match.repo, key }),
				)
				.then(
					({ issue }) => issue,
					// Not a key: the words alone match.
					() => undefined,
				);
			const { issues } = await client.request("issues.search", {
				repo: match.repo,
				query,
			});
			return named === undefined
				? issues
				: [named, ...issues.filter(({ key }) => key !== named.key)];
		};
		return {
			label: title,
			placeholder: `${title}: type a key or words of the title`,
			items(query) {
				const typed = query.trim();
				if (typed !== "" && typed !== searched) {
					searched = typed;
					search(typed).then(
						(issues) => {
							if (searched === typed) {
								found = issues;
								failed = undefined;
							}
						},
						(reason: unknown) => {
							failed = errorMessage(reason);
						},
					);
				}
				if (typed === "") return [];
				return found.map((issue) => ({
					id: issue.key,
					label: `${issue.key} ${issue.title}`,
					...(issue.assignee === null ? {} : { detail: issue.assignee }),
				}));
			},
			empty: (query) =>
				failed ??
				(query.trim() === ""
					? "Type a key or words of the title"
					: "No open issue matches"),
			accept({ id }) {
				const issue = found.find(({ key }) => key === id);
				if (issue === undefined) return;
				accept({
					kind: "issue",
					tracker,
					key: issue.key,
					title: issue.title,
					url: issue.url,
				});
			},
		};
	};

	const textSource = (
		title: string,
		initial: string | undefined,
		accept: (text: string) => void,
	): PaletteSource => ({
		label: title,
		placeholder: title,
		...(initial === undefined ? {} : { initialQuery: initial }),
		items: (query) =>
			query.trim() === ""
				? []
				: [{ id: "text", label: query.trim(), detail: title }],
		empty: () => `Type the ${title.toLowerCase()}`,
		accept: (_, query) => accept(query.trim()),
	});

	// The workflow's agent first, then the project's other ready agents, with
	// the same permission mode.
	const agentSource = (
		found: Project,
		input: Extract<WorkflowInput, { type: "agent" }>,
		accept: (value: InputValue) => void,
	): PaletteSource => {
		let ready = $state.raw<readonly string[]>([]);
		const main = found.worktrees.find(({ index }) => index === 0);
		if (main !== undefined) {
			client.request("providers.list", { worktree: main.id }).then(
				({ providers }) => {
					ready = providers.flatMap(({ provider, status }) =>
						status?.state === "ready" && provider !== input.default.provider
							? [provider]
							: [],
					);
				},
				(reason: unknown) => report(`Workflows: ${errorMessage(reason)}`),
			);
		}
		const items = () => [
			{
				id: "",
				label: input.default.provider,
				detail: "The workflow's agent",
			},
			...ready.map((provider) => ({ id: provider, label: provider })),
		];
		return {
			label: input.title,
			placeholder: input.title,
			items: (query) => fuzzyMatch(query, items(), ({ label }) => label),
			empty: () => "No agent matches",
			accept: ({ id }) =>
				accept({
					kind: "agent",
					agent:
						id === ""
							? input.default
							: { provider: id, permissionMode: input.default.permissionMode },
				}),
		};
	};

	// The step that asks for one input, or undefined when it needs none.
	const ask = (
		found: Project,
		input: WorkflowInput,
		next: (value: InputValue | undefined) => void,
	): PaletteSource | undefined => {
		switch (input.type) {
			case "project":
				return undefined;
			case "agent":
				return agentSource(found, input, next);
			case "issue":
				return issueSource(found.id, input.title, next);
			case "change":
				return textSource(`${input.title} number`, undefined, (text) => {
					const number = Number(text.replace(/^[#!]/, ""));
					if (Number.isInteger(number) && number > 0)
						next({ kind: "change", number });
					else report(`Workflows: ${text} is not a change request number`);
				});
			case "worktree": {
				const items = found.worktrees
					.filter(({ index, archived }) => index > 0 && !archived)
					.map(({ id, branch }) => ({ id, label: branch, mono: true }));
				return {
					label: input.title,
					placeholder: input.title,
					items: (query) => fuzzyMatch(query, items, ({ label }) => label),
					empty: () => "No worktree matches",
					accept: ({ id }) => next({ kind: "worktree", id }),
				};
			}
			case "text":
				return textSource(input.title, input.default, (text) =>
					next({ kind: "text", text }),
				);
			case "choice": {
				const items = input.options.map((option) => ({
					id: option,
					label: option,
				}));
				return {
					label: input.title,
					placeholder: input.title,
					items: (query) => fuzzyMatch(query, items, ({ label }) => label),
					empty: () => "None of the choices matches",
					...(input.default === undefined
						? {}
						: { preview: { initial: input.default, show() {}, end() {} } }),
					accept: ({ id }) => next({ kind: "text", text: id }),
				};
			}
		}
	};

	const run = (
		found: Project,
		entry: WorkflowEntry,
		item: WorkflowItem | undefined,
	) => {
		const inputs: Record<string, InputValue> = {};
		const pending = Object.entries(entry.inputs);
		let used = false;
		const go = (at: number) => {
			const current = pending[at];
			if (current === undefined) {
				client
					.request("workflows.start", {
						project: found.id,
						scope: entry.scope,
						workflow: entry.id,
						inputs,
					})
					.then(
						({ run: id }) => started(found.id, id),
						(reason: unknown) => report(`Workflows: ${errorMessage(reason)}`),
					);
				return;
			}
			const [name, input] = current;
			if (item !== undefined && !used && takes(input, item)) {
				used = true;
				inputs[name] =
					item.kind === "issue"
						? { kind: "issue", ...item.issue }
						: item.kind === "change"
							? { kind: "change", number: item.number }
							: { kind: "worktree", id: item.id };
				go(at + 1);
				return;
			}
			const step = ask(found, input, (value) => {
				if (value !== undefined) inputs[name] = value;
				go(at + 1);
			});
			if (step === undefined) go(at + 1);
			else pick(step);
		};
		go(0);
	};

	return {
		start(projectId: string, item?: WorkflowItem) {
			const found = project(projectId);
			if (found === undefined) return;
			client.request("workflows.list", { project: projectId }).then(
				({ workflows }) => {
					const runnable = workflows.filter(
						(entry) =>
							entry.errors.length === 0 &&
							!entry.offIn.includes(projectId) &&
							(item === undefined ||
								Object.values(entry.inputs).some((input) =>
									takes(input, item),
								)),
					);
					const items = runnable.map((entry) => ({
						id: `${entry.scope}:${entry.id}`,
						label: entry.name,
						detail: `${entry.scope === "app" ? "App" : "Project"}${entry.draft ? ", draft" : ""}`,
					}));
					pick({
						label: "Run workflow",
						placeholder: "Run a workflow",
						items: (query) => fuzzyMatch(query, items, ({ label }) => label),
						empty: () =>
							workflows.length === 0
								? "No workflows yet: add one with Add workflow from template"
								: item === undefined
									? "No workflow matches"
									: `No workflow takes ${item.kind === "issue" ? "an issue" : `a ${item.kind}`}`,
						accept({ id }) {
							const entry = runnable.find(
								(one) => `${one.scope}:${one.id}` === id,
							);
							if (entry !== undefined) run(found, entry, item);
						},
					});
				},
				(reason: unknown) => report(`Workflows: ${errorMessage(reason)}`),
			);
		},
	};
};

export type WorkflowStart = ReturnType<typeof createWorkflowStart>;
