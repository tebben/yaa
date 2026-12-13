import type { UpdateState } from "@yaa/contracts/updates";

// Long enough after the start to stay out of its way.
const FIRST_CHECK_MS = 10_000;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

type UpdatesOptions = {
	// Whether settings.json lets yaa check by itself.
	automatic(): boolean;
	// Asks main to check and download, and to restart into what it has.
	check(): void;
	install(): void;
};

// When to look for a new release, and what is known about it.
export const createUpdates = ({
	automatic,
	check,
	install,
}: UpdatesOptions) => {
	let state: UpdateState = { kind: "unavailable" };
	const listeners = new Set<(state: UpdateState) => void>();
	let timer: NodeJS.Timeout | undefined;

	// A check under way, and a release already downloaded, make another one
	// pointless; one to download by hand may have been followed by another.
	const wanted = () =>
		state.kind === "idle" ||
		state.kind === "current" ||
		state.kind === "available" ||
		state.kind === "failed";

	const later = (ms: number) => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (automatic() && wanted()) check();
			later(CHECK_EVERY_MS);
		}, ms);
		// Waiting to check does not keep the process running.
		timer.unref();
	};
	later(FIRST_CHECK_MS);

	return {
		state: () => state,
		// What main reports.
		report(next: UpdateState) {
			state = next;
			for (const listener of listeners) listener(next);
		},
		check() {
			if (state.kind === "unavailable") {
				throw new Error("This build of yaa does not update itself");
			}
			if (wanted()) check();
		},
		install() {
			if (state.kind !== "ready" && state.kind !== "available") {
				throw new Error("No update is ready");
			}
			install();
		},
		onChange(listener: (state: UpdateState) => void) {
			listeners.add(listener);
		},
	};
};

export type Updates = ReturnType<typeof createUpdates>;
