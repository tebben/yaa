import { errorMessage } from "@yaa/contracts/errors";
import type { DeleteCheck } from "@yaa/contracts/projects";
import type { CoreClient } from "../core-connection.ts";
import { createTimeout } from "../shell/timeout.svelte.ts";
import {
	type EndChoices,
	type Ending,
	endChoices,
} from "./archive-or-delete.ts";
import type { ProjectsController } from "./projects.svelte.ts";

type WorktreeEndOptions = {
	client: CoreClient;
	projects: ProjectsController;
	// Puts an archived worktree back in use and opens it.
	restore(project: string, id: string): void;
	// A failure, keyed by what failed when a later success clears it.
	report(message: string, key?: string): void;
	clear(key: string): void;
};

// How long archiving can be undone from the footer.
const UNDO_MS = 10_000;

// Archiving and deleting worktrees (docs/spec/02-worktrees.md, Archive and
// delete): the dialog that asks which, archiving at once from the left menu,
// and undoing that from the footer. The open worktree gives way to its
// project's overview at once, while core does the rest in the background.
export const createWorktreeEnd = ({
	client,
	projects,
	restore,
	report,
	clear,
}: WorktreeEndOptions) => {
	// The worktree the dialog is open on, and what deleting it would lose
	// once core says.
	let asking = $state.raw<{
		project: string;
		id: string;
		check: DeleteCheck | { problem: string } | undefined;
	}>();
	let busy = $state.raw<ReadonlySet<string>>(new Set());
	// The worktree archived last, while that can be undone.
	let archived = $state.raw<{ project: string; id: string; branch: string }>();
	const forget = createTimeout(() => {
		archived = undefined;
	});

	const locate = (project: string, id: string) => {
		const found = projects.locate(id);
		return found?.project.id === project ? found : undefined;
	};

	// Shows the worktree as under way until core answers.
	const run = (
		project: string,
		id: string,
		key: string,
		request: Promise<{ problem?: string | undefined }>,
	) => {
		busy = new Set([...busy, id]);
		if (projects.place?.worktree === id) projects.go({ project });
		return request
			.then(
				({ problem }) => {
					if (problem === undefined) clear(key);
					else report(problem, key);
					return problem === undefined;
				},
				(reason: unknown) => {
					report(`Worktrees: ${errorMessage(reason)}`, key);
					return false;
				},
			)
			.finally(() => {
				const next = new Set(busy);
				next.delete(id);
				busy = next;
			});
	};

	const archiveNow = (project: string, id: string) => {
		const branch = locate(project, id)?.worktree.branch;
		if (branch === undefined) return;
		void run(
			project,
			id,
			`worktree.archive:${id}`,
			client.request("worktrees.archive", { id }),
		).then((done) => {
			if (!done) return;
			archived = { project, id, branch };
			forget.start(UNDO_MS);
		});
	};

	const close = () => {
		asking = undefined;
	};

	// Says what deleting would lose, and asks whether to archive or delete.
	const ask = (project: string, id: string) => {
		if (locate(project, id) === undefined) return;
		asking = { project, id, check: undefined };
		client.request("worktrees.deleteCheck", { id }).then(
			(check) => {
				if (asking?.id === id) asking = { ...asking, check };
			},
			(reason: unknown) => {
				if (asking?.id === id) {
					asking = { ...asking, check: { problem: errorMessage(reason) } };
				}
			},
		);
	};

	const choices = $derived.by((): EndChoices | undefined => {
		if (asking === undefined) return undefined;
		const found = locate(asking.project, asking.id);
		if (found === undefined) return undefined;
		const { project, worktree } = found;
		return endChoices({
			branch: worktree.branch,
			defaultBranch: project.defaultBranch,
			archived: worktree.archived,
			running: projects.stateOf(worktree.id) === "running",
			request: worktree.request,
			host: project.ssh?.host,
			check: asking.check,
		});
	});

	return {
		// What the dialog offers, while it is open.
		get choices() {
			return choices;
		},
		ask,
		close,
		// Archives or deletes the worktree the dialog is open on. A delete that
		// loses work is the user's override.
		choose(ending: Ending) {
			const shown = choices;
			const at = asking;
			if (shown === undefined || at === undefined) return;
			const { project, id } = at;
			if (ending === "archive") {
				close();
				archiveNow(project, id);
				return;
			}
			if (shown.delete.kind !== "ready") return;
			close();
			void run(
				project,
				id,
				`worktree.delete:${id}`,
				client.request("worktrees.delete", { id, force: shown.delete.lossy }),
			);
		},
		// Archives at once, with Undo in the footer; while something runs in
		// the worktree, asks first.
		archive(project: string, id: string) {
			if (projects.stateOf(id) === "running") ask(project, id);
			else archiveNow(project, id);
		},
		isBusy(id: string) {
			return busy.has(id);
		},
		// The branch of the worktree that archiving can be undone for.
		get archived(): string | undefined {
			return archived?.branch;
		},
		// The footer's Undo waits while the pointer or focus is on it.
		holdUndo: forget.hold,
		undo() {
			if (archived === undefined) return;
			const { project, id } = archived;
			archived = undefined;
			forget.cancel();
			restore(project, id);
		},
	};
};

export type WorktreeEndController = ReturnType<typeof createWorktreeEnd>;
