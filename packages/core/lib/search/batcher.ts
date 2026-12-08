// Gathers items and hands them on in batches: at once when `size` are there,
// otherwise `delayMs` after the first one came. Core sends a search's matches
// this way, so the first show soon and a flood does not become a message each.
export const createBatcher = <T>({
	size,
	delayMs,
	send,
}: {
	size: number;
	delayMs: number;
	send(batch: T[]): void;
}) => {
	let pending: T[] = [];
	let timer: ReturnType<typeof setTimeout> | undefined;
	const flush = () => {
		clearTimeout(timer);
		timer = undefined;
		if (pending.length === 0) return;
		const batch = pending;
		pending = [];
		send(batch);
	};
	return {
		add(items: readonly T[]) {
			if (items.length === 0) return;
			pending.push(...items);
			if (pending.length >= size) flush();
			else timer ??= setTimeout(flush, delayMs);
		},
		// Drops what waits, as the search it belongs to is over.
		cancel() {
			clearTimeout(timer);
			timer = undefined;
			pending = [];
		},
	};
};
