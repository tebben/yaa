import type { PanelContext } from "@yaa/plugin-api/ui";
import { createClock } from "@yaa/ui";
import { isActive, withoutBranches } from "../runs.ts";
import { createRunFeed } from "./runs.svelte.ts";

// The Run panel of a worktree (docs/spec/10-workflows.md, In the project):
// the run going on in it, else its latest, and its earlier runs.
export const createRunPanel = (panel: PanelContext) => {
	const feed = createRunFeed(panel.workflows, panel.project.id);
	const clock = createClock();
	let picked = $state<string>();
	const own = $derived(
		withoutBranches(feed.runs).filter(
			({ worktree }) => worktree === panel.worktree.id,
		),
	);
	const run = $derived(
		own.find(({ id }) => id === picked) ?? own.find(isActive) ?? own[0],
	);
	// Showing the panel is all the command does; the app reveals it.
	panel.commands.register("workflows.run.show", () => undefined);

	return {
		feed,
		get now() {
			return clock.now;
		},
		get run() {
			return run;
		},
		get earlier() {
			return own.filter(({ id }) => id !== run?.id);
		},
		pick(id: string) {
			picked = id;
		},
		start: () =>
			panel.workflows.start(panel.project.id, {
				kind: "worktree",
				id: panel.worktree.id,
			}),
		dispose: feed.dispose,
	};
};

export type RunPanel = ReturnType<typeof createRunPanel>;
