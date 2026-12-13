import type { WorkflowStep } from "@yaa/contracts/workflow";
import type { RunAction } from "@yaa/contracts/workflow-run";
import type { RunUsage } from "../runs.ts";

// What a run page asks of the view that shows it.
export type RunHandlers = {
	onopen: () => void;
	// Opens another run: the one that started this, or the one it waits for.
	onrun?: ((run: string) => void) | undefined;
	onact: (action: RunAction, from?: string) => void;
	onanswer: (
		values: Record<string, string>,
		reply?: { approved: boolean; note?: string },
	) => Promise<unknown>;
	// Edit and continue; rejects with why not.
	onedit: (definition: WorkflowStep) => Promise<unknown>;
	readUsage: () => Promise<RunUsage>;
};
