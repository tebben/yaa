import { createTimeout } from "../shell/timeout.svelte.ts";
import { ended, type Failure, failed, shown } from "./failure-list.ts";

// How long a failure shows in the footer, as long as a view's Undo.
const SHOW_MS = 10_000;

type FailuresOptions = {
	// Every failure goes to the log file too.
	log(message: string): void;
};

// What failed in this session (docs/spec/01-ui-layout-theming.md, Footer).
// A failed action shows for a while; a condition, such as an unreachable
// core, shows until it ends.
export const createFailures = ({ log }: FailuresOptions) => {
	let list = $state.raw<readonly Failure[]>([]);
	const timeouts = new Map<string, ReturnType<typeof createTimeout>>();
	let held = false;

	const end = (key: string, state: "expired" | "dismissed" | "cleared") => {
		list = ended(list, key, state);
		timeouts.get(key)?.cancel();
		timeouts.delete(key);
	};
	const add = (key: string, message: string, lasting: boolean) => {
		list = failed(list, { key, message, lasting }, Date.now());
		log(message);
		if (lasting) return;
		let timeout = timeouts.get(key);
		if (timeout === undefined) {
			timeout = createTimeout(() => end(key, "expired"));
			timeout.hold(held);
			timeouts.set(key, timeout);
		}
		timeout.start(SHOW_MS);
	};

	return {
		// An action failed. Without a key, the same message counts up.
		report(message: string, key = message) {
			add(key, message, false);
		},
		// A condition started, which shows until `clear`.
		hold(key: string, message: string) {
			add(key, message, true);
		},
		// What failed worked, or the condition ended.
		clear(key: string) {
			end(key, "cleared");
		},
		dismiss(key: string) {
			end(key, "dismissed");
		},
		// The pointer or focus is on the failure in the footer, which keeps
		// every failure from expiring until it leaves.
		holdShown(next: boolean) {
			held = next;
			for (const timeout of timeouts.values()) timeout.hold(next);
		},
		get shown() {
			return shown(list);
		},
		// Newest first.
		get recent(): readonly Failure[] {
			return list;
		},
	};
};

export type Failures = ReturnType<typeof createFailures>;
