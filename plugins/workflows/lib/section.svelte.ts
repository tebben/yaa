import type { Project } from "@yaa/contracts/projects";
import type {
	WorkflowEntry,
	WorkflowTemplate,
} from "@yaa/contracts/workflow-run";
import type { PickItem, SectionContext } from "@yaa/plugin-api/ui";
import { createClock, registerCommands } from "@yaa/ui";
import { BOT_TEMPLATE, blankBot } from "../bots.ts";
import { type Place, placePath, workflowsLink } from "../places.ts";
import {
	ANY_RUN,
	groupWorkflows,
	inbox,
	queryRuns,
	type RunQuery,
	withoutBranches,
} from "../runs.ts";
import { createBots } from "./bots.svelte.ts";
import { createEditor, type Editor } from "./editor.svelte.ts";
import { createRunFeed } from "./runs.svelte.ts";
import { createTriggerFeed } from "./triggers.svelte.ts";

const matches = (item: PickItem, query: string) =>
	`${item.label} ${item.detail ?? ""}`
		.toLowerCase()
		.includes(query.trim().toLowerCase());

// The Workflows section (docs/spec/10-workflows.md, The Workflows section):
// the Inbox, the runs of every project, and the workflows by app and project.
export const createWorkflowsSection = (section: SectionContext) => {
	const feed = createRunFeed(section.workflows);
	const triggers = createTriggerFeed(section.workflows, feed.fail);
	const bots = createBots(section, feed.fail);
	const clock = createClock();
	let place = $state<Place>({ kind: "inbox" });
	let query = $state<RunQuery>(ANY_RUN);
	let projects = $state.raw<readonly Project[]>([]);
	const watching = section.projects.watch((state) => {
		projects = state.projects;
	});

	const projectName = (id: string) =>
		projects.find((project) => project.id === id)?.name ?? id;
	const waiting = $derived(inbox(feed.runs));
	const listed = $derived(
		place.kind === "inbox"
			? waiting
			: queryRuns(withoutBranches(feed.runs), query, clock.now),
	);
	const opened = $derived(
		place.kind === "inbox" || place.kind === "runs"
			? feed.run(place.run)
			: undefined,
	);
	const workflow = $derived.by(() => {
		const at = place;
		return at.kind === "workflow"
			? feed.workflows.find(({ file }) => file === at.file)
			: undefined;
	});

	$effect(() => {
		section.setCrumbs([
			{
				label:
					place.kind === "inbox"
						? "Inbox"
						: place.kind === "runs"
							? "Runs"
							: place.kind === "triggers"
								? "Triggers"
								: place.kind === "bots"
									? "Bots"
									: place.kind === "bot"
										? (bots.bot(place.id)?.name ?? "New bot")
										: (workflow?.name ?? "Workflow"),
			},
		]);
	});

	const openWorktree = () => {
		const run = opened;
		if (run?.worktree) section.projects.openWorktree(run.project, run.worktree);
	};

	// Add from template: the template, then where it goes.
	const addTemplate = () => {
		void section.workflows
			.request("workflows.templates", {})
			.then(({ templates }) => pickTemplate(templates), feed.fail);
	};
	const pickTemplate = (templates: readonly WorkflowTemplate[]) => {
		section.pick({
			label: "Add a workflow from a template",
			placeholder: "Pick a template",
			items: (query) =>
				templates
					.map(({ id, name, plugin }) => ({
						id,
						label: name,
						// A palette row's detail is short: where it comes from.
						detail: plugin === null ? "Built in" : `${plugin} plugin`,
					}))
					.filter((item) => matches(item, query)),
			empty: () => "No template matches",
			accept: (item) => pickPlace(item.id),
		});
	};
	const pickPlace = (template: string) => {
		section.pick({
			label: "Where the workflow goes",
			placeholder: "Pick a project, or the app",
			items: (query) =>
				[
					...projects.map(({ id, name }) => ({
						id: `project:${id}`,
						label: name,
						detail: "In the project's .yaa/workflows, shared with git",
					})),
					{
						id: "app:",
						label: "App",
						detail: "In yaa's data folder, offered in every project",
					},
				].filter((item) => matches(item, query)),
			empty: () => "No project matches",
			accept: ({ id }) => {
				const [scope, project = ""] = id.split(/:(.*)/s);
				void section.workflows
					.request("workflows.addTemplate", {
						template,
						scope: scope === "app" ? "app" : "project",
						project,
					})
					.then(({ file }) => {
						place = { kind: "workflow", file };
					}, feed.fail);
			},
		});
	};

	const openRun = (run: string) => {
		place =
			place.kind === "inbox" || place.kind === "runs"
				? { ...place, run }
				: { kind: "runs", run };
	};

	// One editor per file, kept while the section is open so unsaved
	// changes survive looking elsewhere.
	const editors = new Map<string, Editor>();
	const editorFor = (entry: WorkflowEntry) => {
		const known = editors.get(entry.file);
		if (known !== undefined) return known;
		const editor = createEditor(
			{
				context: section,
				projects: () => projects,
				armed: (one) => triggers.of(one).some(({ armed }) => armed),
				catalog: () => feed.catalog,
				openRun,
			},
			entry,
		);
		editors.set(entry.file, editor);
		return editor;
	};

	registerCommands(section.commands, {
		"workflows.inbox": () => {
			place = { kind: "inbox" };
		},
		"workflows.runs": () => {
			place = { kind: "runs" };
		},
		"workflows.triggers": () => {
			place = { kind: "triggers" };
		},
		"workflows.bots": () => {
			place = { kind: "bots" };
		},
		"workflows.newBot": () => openBot(),
		"workflows.addTemplate": addTemplate,
		"workflows.openWorktree": openWorktree,
	});

	// A bot's page, or a new bot's in the first project. The page shows at
	// once, and its draft once the bots are read, as when Go back returns to
	// it before they are.
	const openBot = (id?: string) => {
		place = { kind: "bot", id };
		void bots.loaded.then(() => {
			if (place.kind !== "bot" || place.id !== id) return;
			const bot = bots.bot(id);
			bots.edit(bot, blankBot(projects[0]?.id ?? ""));
		});
	};

	// Paths sent to the section: yaa links, such as `run/<id>` that a
	// workflow's Notify step links to, and the places Go back and Go forward
	// return to.
	const linked = section.links.watch((path) => {
		const link = workflowsLink(path);
		if (link === undefined) return;
		if (link.kind === "run") openRun(link.run);
		else if (link.place.kind === "bot") openBot(link.place.id);
		else place = link.place;
	});
	// Each place the section shows is a step of navigation history.
	$effect(() => section.links.visit(placePath(place)));

	return {
		feed,
		triggers,
		bots,
		openBot,
		// After a save, the page is the saved bot's.
		async saveBot() {
			const id = await bots.save();
			if (id !== undefined) place = { kind: "bot", id };
		},
		revertBot() {
			bots.revert(blankBot(projects[0]?.id ?? ""));
		},
		async removeBot(id: string) {
			await bots.remove(id);
			place = { kind: "bots" };
		},
		// Adds Answer as a bot to the project and picks it for the bot.
		async addBotWorkflow(project: string) {
			try {
				await bots.addWorkflow(project);
				bots.change({ workflow: { scope: "project", id: BOT_TEMPLATE } });
			} catch (reason) {
				feed.fail(reason);
			}
		},
		get now() {
			return clock.now;
		},
		get place() {
			return place;
		},
		go(next: Place) {
			place = next;
		},
		isAt(kind: Place["kind"], file?: string) {
			return (
				place.kind === kind &&
				(file === undefined ||
					(place.kind === "workflow" && place.file === file))
			);
		},
		get query() {
			return query;
		},
		setQuery(next: Partial<RunQuery>) {
			query = { ...query, ...next };
		},
		get waiting() {
			return waiting;
		},
		get listed() {
			return listed;
		},
		get opened() {
			return opened;
		},
		get workflow() {
			return workflow;
		},
		get groups() {
			return groupWorkflows(feed.workflows, projectName);
		},
		projectName,
		get projects() {
			return projects;
		},
		openRun,
		editorFor,
		// The workflow's runs, newest first.
		runsOf(workflow: WorkflowEntry) {
			return feed.runs.filter(
				(run) =>
					run.workflow.id === workflow.id &&
					run.workflow.scope === workflow.scope &&
					(workflow.project === null || run.project === workflow.project),
			);
		},
		// The workflow of a trigger entry, by its file.
		openWorkflow(entry: { workflow: string; scope: string; project: string }) {
			const found = feed.workflows.find(
				(one) =>
					one.id === entry.workflow &&
					one.scope === entry.scope &&
					(one.project === null || one.project === entry.project),
			);
			if (found !== undefined) place = { kind: "workflow", file: found.file };
		},
		openWorktree,
		// Draws a plugin's view of a step's output.
		view: section.workflows.view,
		addTemplate,
		// Turns an app workflow off in a project, or on again.
		setOff(workflow: WorkflowEntry, project: string, off: boolean) {
			void section.workflows
				.request("workflows.setOff", { project, workflow: workflow.id, off })
				.catch(feed.fail);
		},
		start(project: string) {
			section.workflows.start(project);
		},
		dispose() {
			feed.dispose();
			triggers.dispose();
			bots.dispose();
			linked.dispose();
			for (const editor of editors.values()) editor.dispose();
			watching.dispose();
		},
	};
};

export type WorkflowsSection = ReturnType<typeof createWorkflowsSection>;
