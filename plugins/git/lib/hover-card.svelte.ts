// How long the pointer rests on a row before its card opens, and how long
// the card stays after the pointer left, to be moved onto.
const OPEN_MS = 500;
const CLOSE_MS = 200;

export type CardAt = {
	hash: string;
	// The row the card is beside, in the window.
	row: DOMRect;
};

// The one card the graph shows about a commit, by pointer or key.
export const createHoverCard = (load: (hash: string) => void) => {
	let shown = $state.raw<CardAt>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const open = (hash: string, row: Element) => {
		clearTimeout(timer);
		load(hash);
		shown = { hash, row: row.getBoundingClientRect() };
	};
	const close = () => {
		clearTimeout(timer);
		shown = undefined;
	};
	return {
		get shown() {
			return shown;
		},
		open,
		close,
		enter(hash: string, row: Element) {
			clearTimeout(timer);
			if (shown?.hash === hash) return;
			timer = setTimeout(() => open(hash, row), OPEN_MS);
		},
		// The pointer is on the card.
		hold: () => clearTimeout(timer),
		leave() {
			clearTimeout(timer);
			timer = setTimeout(close, CLOSE_MS);
		},
	};
};

export type HoverCard = ReturnType<typeof createHoverCard>;
