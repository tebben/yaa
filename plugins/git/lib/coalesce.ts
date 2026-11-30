// A task that reads something anew, run one at a time: asked again while it
// runs, it runs once more afterwards, however often it was asked.
export const coalesce = (
	task: () => Promise<void>,
	fail: (reason: unknown) => void,
) => {
	let running: Promise<void> | undefined;
	let again = false;
	return () => {
		if (running !== undefined) {
			again = true;
			return running;
		}
		running = (async () => {
			try {
				do {
					again = false;
					await task();
				} while (again);
			} catch (error) {
				fail(error);
			} finally {
				running = undefined;
			}
		})();
		return running;
	};
};
