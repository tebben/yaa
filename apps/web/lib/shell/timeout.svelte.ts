import {
	type Countdown,
	paused,
	remaining,
	resumed,
	started,
} from "./countdown.ts";

// Calls `end` once a countdown runs out. Holding it, while the pointer or
// focus is on what it times, stops it, and letting go goes on with what was
// left; one started while held waits for the release.
export const createTimeout = (end: () => void) => {
	let countdown: Countdown | undefined;
	let held = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const schedule = () => {
		clearTimeout(timer);
		timer = undefined;
		if (countdown?.since === undefined) return;
		timer = setTimeout(
			() => {
				countdown = undefined;
				timer = undefined;
				end();
			},
			remaining(countdown, Date.now()),
		);
	};

	return {
		start(ms: number) {
			countdown = started(ms, Date.now(), held);
			schedule();
		},
		hold(next: boolean) {
			held = next;
			if (countdown === undefined) return;
			countdown = held
				? paused(countdown, Date.now())
				: resumed(countdown, Date.now());
			schedule();
		},
		cancel() {
			countdown = undefined;
			schedule();
		},
	};
};
