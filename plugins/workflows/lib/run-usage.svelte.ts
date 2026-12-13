import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { type RunUsage, usageLine } from "../runs.ts";

// What the run's agents used, in short, read again as the run moves on
// (docs/spec/10-workflows.md, The Workflows section). Call it while a
// component starts.
export const createRunUsage = (
	run: () => WorkflowRun,
	read: () => Promise<RunUsage>,
) => {
	let line = $state("");
	$effect(() => {
		const current = run();
		void current.steps.length;
		void current.state;
		read().then(
			(usage) => {
				line = usageLine(usage);
			},
			() => {
				line = "";
			},
		);
	});
	return {
		get line() {
			return line;
		},
	};
};
