import { errorMessage } from "@yaa/contracts/errors";
import type { GitRun, GitTask, RepoState } from "@yaa/contracts/git";
import type { CheckoutContext } from "@yaa/plugin-api/ui";
import { onDestroy } from "svelte";
import type { Attachment } from "svelte/attachments";
import * as z from "zod";
import { fetchDue } from "./autofetch.ts";
import type { UpdateSetting } from "./sync.ts";

const settings = z.object({
	"git.autofetch": z.boolean(),
	"git.updateMethod": z.enum(["auto", "merge", "rebase"]),
});

// How often a view looks whether a fetch is due.
const CHECK_MS = 30_000;

// The checkout's repository as a panel shows it, and the git it runs on it:
// one run at a time, apart from the staging that goes on beside it. `done`
// reads the panel's data again after a run. Call while the component sets up.
export const createRepo = (
	panel: CheckoutContext,
	done: () => Promise<void>,
) => {
	// Undefined until core has answered once.
	let state = $state.raw<RepoState>();
	let task = $state.raw<GitTask | null>(null);
	let running = $state(false);
	let problem = $state<string>();
	let setting = $state<UpdateSetting>("auto");
	let autofetch = false;
	let view: HTMLElement | undefined;
	let tried = 0;

	panel.settings.watch((values) => {
		const read = settings.parse(values);
		setting = read["git.updateMethod"];
		autofetch = read["git.autofetch"];
	});
	panel.git.watchTask((next) => {
		task = next;
	});

	// Runs them in order, stopping at the first that fails or conflicts.
	const run = async (...runs: GitRun[]) => {
		if (running) return false;
		running = true;
		problem = undefined;
		try {
			for (const next of runs) {
				if ((await panel.git.run(next)).conflicts) return false;
			}
			return true;
		} catch (error) {
			problem = errorMessage(error);
			return false;
		} finally {
			running = false;
			await done();
		}
	};

	const timer = setInterval(() => {
		const now = Date.now();
		// Only while the panel is on screen.
		// Another panel's fetch or push may be under way.
		if (!autofetch || running || task !== null) return;
		if (view?.checkVisibility() !== true || !fetchDue(state, tried, now)) {
			return;
		}
		tried = now;
		void run({ kind: "fetch" });
	}, CHECK_MS);
	onDestroy(() => clearInterval(timer));

	return {
		get state() {
			return state;
		},
		read(next: RepoState) {
			state = next;
			task = next.task;
		},
		get task() {
			return task;
		},
		// A run of this panel or another is under way.
		get busy() {
			return running || task !== null;
		},
		get problem() {
			return problem;
		},
		get updateSetting() {
			return setting;
		},
		run,
		cancel() {
			panel.git.cancel().catch((error: unknown) => {
				problem = errorMessage(error);
			});
		},
		attachView: ((element: HTMLElement) => {
			view = element;
			return () => {
				view = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
	};
};

export type Repo = ReturnType<typeof createRepo>;
