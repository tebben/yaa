// Ranks file paths: what the file's name says counts before what its folders
// say.
import {
	type FuzzyMatch,
	foldCase,
	normalizeQuery,
	score,
	wordStartBonus,
} from "./fuzzy-score.ts";

// How the query was found, best first: the whole name, with or without its
// extension; the start of the name; a piece of the name; a piece of the path;
// scattered over the name; scattered over the path.
const TIER = {
	name: 0,
	nameStart: 1,
	inName: 2,
	inPath: 3,
	acrossName: 4,
	acrossPath: 5,
} as const;

type Found = FuzzyMatch & { tier: (typeof TIER)[keyof typeof TIER] };

const range = (from: number, length: number) =>
	Array.from({ length }, (_, index) => from + index);

// The unbroken occurrence of the query from `from` on that starts a word, or
// else the last one, which is the nearest to the name.
const unbroken = (
	query: string,
	path: string,
	folded: string,
	from: number,
): FuzzyMatch | undefined => {
	let best: { at: number; bonus: number } | undefined;
	for (
		let at = folded.indexOf(query, from);
		at >= 0;
		at = folded.indexOf(query, at + 1)
	) {
		const bonus = wordStartBonus(path, at);
		if (best === undefined || bonus >= best.bonus) best = { at, bonus };
	}
	return best && { score: best.bonus, positions: range(best.at, query.length) };
};

const find = (query: string, path: string): Found | undefined => {
	const folded = foldCase(path);
	const start = path.lastIndexOf("/") + 1;
	const name = folded.slice(start);
	if (name.startsWith(query)) {
		const rest = name.slice(query.length);
		const whole = rest === "" || rest.lastIndexOf(".") === 0;
		return {
			tier: whole ? TIER.name : TIER.nameStart,
			score: 0,
			positions: range(start, query.length),
		};
	}
	const inName = unbroken(query, path, folded, start);
	if (inName) return { tier: TIER.inName, ...inName };
	const inPath = unbroken(query, path, folded, 0);
	if (inPath) return { tier: TIER.inPath, ...inPath };
	const acrossName = score(query, path.slice(start), name);
	if (acrossName) {
		return {
			tier: TIER.acrossName,
			score: acrossName.score,
			positions: acrossName.positions.map((at) => at + start),
		};
	}
	const acrossPath = score(query, path, folded);
	return acrossPath && { tier: TIER.acrossPath, ...acrossPath };
};

// An item whose path matched, and the indices in the path that did.
export type PathMatch<T> = { item: T; positions: number[] };

// The items whose path matches `query`, best first. Among equals the shorter
// path comes first, then the order they came in. An empty query keeps all, in
// order.
export const matchPaths = <T>(
	query: string,
	items: readonly T[],
	path: (item: T) => string,
): PathMatch<T>[] => {
	const wanted = normalizeQuery(query);
	if (wanted === "") return items.map((item) => ({ item, positions: [] }));
	return items
		.flatMap((item) => {
			const text = path(item);
			const found = find(wanted, text);
			return found ? [{ item, found, length: text.length }] : [];
		})
		.sort(
			(a, b) =>
				a.found.tier - b.found.tier ||
				b.found.score - a.found.score ||
				a.length - b.length,
		)
		.map(({ item, found }) => ({ item, positions: found.positions }));
};
