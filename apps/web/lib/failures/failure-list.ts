// The failures of this session, newest first, as the footer shows them and
// the list of recent failures keeps them (docs/spec/01-ui-layout-theming.md,
// Footer).

// How many the list keeps; the log keeps them all.
export const RECENT_FAILURES = 50;

export type FailureState = "showing" | "expired" | "dismissed" | "cleared";

export type Failure = {
	// What failed, such as `worktree.finish:<id>`: a later failure of it
	// counts up, and a success clears it.
	key: string;
	message: string;
	// How many times in a row it failed while showing.
	count: number;
	// When it last failed.
	at: number;
	// A condition, such as an unreachable core, lasts until it ends, so it
	// does not expire.
	lasting: boolean;
	state: FailureState;
};

const showingIndex = (list: readonly Failure[], key: string) =>
	list.findIndex(
		(failure) => failure.key === key && failure.state === "showing",
	);

// A failure, merged into the one with its key that still shows, which
// moves to the front with the latest message.
export const failed = (
	list: readonly Failure[],
	report: { key: string; message: string; lasting: boolean },
	at: number,
): readonly Failure[] => {
	const index = showingIndex(list, report.key);
	const count = (list[index]?.count ?? 0) + 1;
	const rest = index === -1 ? list : list.toSpliced(index, 1);
	return [{ ...report, count, at, state: "showing" as const }, ...rest].slice(
		0,
		RECENT_FAILURES,
	);
};

// Puts away the showing failure with the key: it expired, was dismissed, or
// what failed has since worked.
export const ended = (
	list: readonly Failure[],
	key: string,
	state: Exclude<FailureState, "showing">,
): readonly Failure[] => {
	const index = showingIndex(list, key);
	const failure = list[index];
	return failure === undefined ? list : list.with(index, { ...failure, state });
};

// The failure the footer shows, the newest still showing, and how many
// more show behind it.
export const shown = (
	list: readonly Failure[],
): { failure: Failure; others: number } | undefined => {
	const showing = list.filter(({ state }) => state === "showing");
	const [failure] = showing;
	return failure && { failure, others: showing.length - 1 };
};
