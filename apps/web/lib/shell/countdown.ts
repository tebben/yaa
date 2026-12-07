// Time left for something the footer shows for a while, such as a view's
// Undo or a failure, which stops while the pointer or focus is on it.
export type Countdown = {
	// What was left when it last started or stopped.
	left: number;
	// When it last started; undefined while it is stopped.
	since: number | undefined;
};

export const started = (ms: number, now: number, held: boolean): Countdown => ({
	left: ms,
	since: held ? undefined : now,
});

export const remaining = ({ left, since }: Countdown, now: number): number =>
	since === undefined ? left : Math.max(0, left - (now - since));

export const paused = (countdown: Countdown, now: number): Countdown =>
	countdown.since === undefined
		? countdown
		: { left: remaining(countdown, now), since: undefined };

export const resumed = (countdown: Countdown, now: number): Countdown =>
	countdown.since === undefined ? { ...countdown, since: now } : countdown;
