import { errorMessage } from "@yaa/contracts/errors";
import type { WorkflowCatalog, WorkflowStep } from "@yaa/contracts/workflow";
import type {
	RunAction,
	WorkflowEntry,
	WorkflowRun,
} from "@yaa/contracts/workflow-run";
import type { ViewWorkflows } from "@yaa/plugin-api/ui";

// The runs and workflows a view shows, of one project or of all, kept up to
// date by `workflows.runChanged` and `workflows.changed`, and what the user
// does to a run (docs/spec/10-workflows.md, Runs).
export const createRunFeed = (workflows: ViewWorkflows, project?: string) => {
	let runs = $state.raw<WorkflowRun[]>([]);
	let entries = $state.raw<WorkflowEntry[]>([]);
	// What the loaded plugins add: step types, events and views.
	let catalog = $state.raw<WorkflowCatalog>({
		steps: [],
		events: [],
		views: [],
	});
	let problem = $state<string>();
	let loaded = $state(false);

	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};
	const readRuns = () =>
		workflows.request("workflows.runs", { project }).then((result) => {
			runs = result.runs;
			loaded = true;
		}, fail);
	const readWorkflows = () =>
		Promise.all([
			workflows.request("workflows.list", { project }),
			workflows.request("workflows.catalog", {}),
		]).then(([listed, added]) => {
			entries = listed.workflows;
			catalog = added;
		}, fail);

	const subscriptions = [
		workflows.subscribe("workflows.runChanged", ({ run }) => {
			if (project !== undefined && run.project !== project) return;
			const at = runs.findIndex(({ id }) => id === run.id);
			runs = at === -1 ? [run, ...runs] : runs.with(at, run);
		}),
		workflows.subscribe("workflows.changed", () => void readWorkflows()),
	];
	void readRuns();
	void readWorkflows();

	// Runs a request about a run, showing why it failed.
	const send = (work: Promise<unknown>) =>
		work.then(() => {
			problem = undefined;
		}, fail);

	return {
		get runs() {
			return runs;
		},
		get workflows() {
			return entries;
		},
		get catalog() {
			return catalog;
		},
		get loaded() {
			return loaded;
		},
		get problem() {
			return problem;
		},
		// Shows why something the view asked for failed.
		fail,
		run(id: string | undefined) {
			return runs.find((run) => run.id === id);
		},
		act(run: string, action: RunAction, from?: string) {
			return send(workflows.request("workflows.act", { run, action, from }));
		},
		// Edit and continue: the step changed for this run only runs again.
		// It rejects with why not, for the form to show.
		editStep(run: WorkflowRun, definition: WorkflowStep) {
			if (run.current === null) return Promise.resolve({});
			return workflows.request("workflows.editStep", {
				run: run.id,
				step: run.current,
				definition,
			});
		},
		// What the run's agents used.
		usage(run: string) {
			return workflows.request("workflows.usage", { run });
		},
		answer(
			run: WorkflowRun,
			values: Record<string, string>,
			reply?: { approved: boolean; note?: string },
		) {
			const step = run.waiting?.step;
			if (step === undefined) return Promise.resolve();
			return send(
				workflows.request("workflows.answer", {
					run: run.id,
					step,
					values,
					...reply,
				}),
			);
		},
		keepDraft(entry: WorkflowEntry) {
			if (entry.project === null) return Promise.resolve();
			return send(
				workflows.request("workflows.keepDraft", {
					project: entry.project,
					workflow: entry.id,
				}),
			);
		},
		dispose() {
			for (const subscription of subscriptions) subscription.dispose();
		},
	};
};

export type RunFeed = ReturnType<typeof createRunFeed>;
