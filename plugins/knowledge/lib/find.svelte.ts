import type { Finder } from "./finder.svelte.ts";

const FIND_DELAY_MS = 150;

// The viewer's find bar: what it looks for, how many matches the view has
// and which one is shown. Enter and Shift Enter step through them.
export const createFind = (finder: () => Finder) => {
	let query = $state("");
	let total = $state(0);
	let index = $state(0);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asked = 0;

	return {
		get query() {
			return query;
		},
		set query(next: string) {
			query = next;
			clearTimeout(timer);
			timer = setTimeout(async () => {
				const mine = ++asked;
				const found = await finder().search(next);
				if (mine !== asked) return;
				total = found;
				index = 0;
				if (found > 0) await finder().show(0);
			}, FIND_DELAY_MS);
		},
		get total() {
			return total;
		},
		get index() {
			return index;
		},
		step(by: number) {
			if (total === 0) return;
			index = (index + by + total) % total;
			void finder().show(index);
		},
		close() {
			clearTimeout(timer);
			asked += 1;
			query = "";
			total = 0;
			index = 0;
			finder().clear();
		},
	};
};

export type Find = ReturnType<typeof createFind>;
