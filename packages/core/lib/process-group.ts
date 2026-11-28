// How long a stopped process gets to end before it is killed.
export const KILL_AFTER_MS = 5000;

// Signals a process that leads a group, as a child started with `detached`
// does, and everything it started that stayed in the group.
export const signalGroup = (
	pid: number | undefined,
	signal: NodeJS.Signals,
) => {
	if (pid === undefined) return;
	try {
		process.kill(-pid, signal);
	} catch (error) {
		// The group has ended already.
		if (!(error instanceof Error && "code" in error)) throw error;
		if (error.code !== "ESRCH") throw error;
	}
};
