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
		// Looks for the first of `candidates` the view has, and shows its
		// first match on or after `page`: a search's words in the document
		// opened from its results.
		async seek(candidates: readonly string[], page: number | null) {
			clearTimeout(timer);
			const mine = ++asked;
			for (const candidate of candidates) {
				const found = await finder().search(candidate);
				if (mine !== asked) return;
				if (found === 0) continue;
				query = candidate;
				total = found;
				index = page === null ? 0 : finder().first(page);
				await finder().show(index);
				return;
			}
			finder().clear();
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
