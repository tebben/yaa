import type { LoggedEvent } from "@yaa/contracts/app-events";
import type { SensorEntry, TriggerEntry } from "@yaa/contracts/workflow-run";
import type { ViewWorkflows } from "@yaa/plugin-api/ui";
import { coalesce } from "@yaa/ui";

// The triggers of every project, the sensors polling and the latest app
// events, kept up to date by `workflows.triggersChanged`; and arming
// (docs/spec/10-workflows.md, Triggers).
export const createTriggerFeed = (
	workflows: ViewWorkflows,
	fail: (reason: unknown) => void,
) => {
	let triggers = $state.raw<TriggerEntry[]>([]);
	let sensors = $state.raw<SensorEntry[]>([]);
	let events = $state.raw<LoggedEvent[]>([]);

	const read = coalesce(async () => {
		const state = await workflows.request("workflows.triggers", {});
		triggers = state.triggers;
		sensors = state.sensors;
		events = state.events;
	}, fail);
	const subscriptions = [
		workflows.subscribe("workflows.triggersChanged", () => void read()),
		workflows.subscribe("workflows.changed", () => void read()),
	];
	void read();

	return {
		get triggers() {
			return triggers;
		},
		get sensors() {
			return sensors;
		},
		get events() {
			return events;
		},
		get armed() {
			return triggers.filter(({ armed }) => armed).length;
		},
		// The workflow's entries, one per project it is offered in.
		of(workflow: { id: string; scope: string; project: string | null }) {
			return triggers.filter(
				(entry) =>
					entry.workflow === workflow.id &&
					entry.scope === workflow.scope &&
					(workflow.project === null || entry.project === workflow.project),
			);
		},
		arm(entry: TriggerEntry, armed: boolean, pushWithoutAsking: boolean) {
			void workflows
				.request("workflows.arm", {
					project: entry.project,
					scope: entry.scope,
					workflow: entry.workflow,
					armed,
					pushWithoutAsking,
				})
				.then(read, fail);
		},
		dispose() {
			for (const subscription of subscriptions) subscription.dispose();
		},
	};
};

export type TriggerFeed = ReturnType<typeof createTriggerFeed>;
