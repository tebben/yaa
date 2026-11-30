// Scores a text against a query whose characters must all appear in it, in
// order. Of all the ways to place them, the best one counts, so what gets
// highlighted is what made the text rank where it does.

// How the query was found in a text: higher scores are better, and
// `positions` are the indices of the matched characters.
export type FuzzyMatch = { score: number; positions: number[] };

const MATCHED = 16;
// For a character that starts a word, and for the query's first one, twice.
const WORD_START = 8;
// The least a character that continues a run earns on top.
const RUN = 4;
// For skipping characters between two matched ones: to start, and per more.
const GAP_START = 3;
const GAP_NEXT = 1;
const NONE = Number.NEGATIVE_INFINITY;

const SEPARATOR = /[\s:./\\_-]/;
const LOWER = /\p{Ll}/u;
const UPPER = /\p{Lu}/u;

const startsWord = (text: string, at: number) => {
	if (at === 0) return true;
	const before = text.charAt(at - 1);
	return (
		SEPARATOR.test(before) ||
		(LOWER.test(before) && UPPER.test(text.charAt(at)))
	);
};

// Lower case with every index kept: the few characters whose lower case is
// longer stay as they are.
export const foldCase = (text: string): string => {
	const lower = text.toLowerCase();
	if (lower.length === text.length) return lower;
	return Array.from(text, (char) => {
		const folded = char.toLowerCase();
		return folded.length === char.length ? folded : char;
	}).join("");
};

export const normalizeQuery = (query: string): string =>
	foldCase(query.replaceAll(/\s+/g, ""));

const appearsInOrder = (query: string, text: string) => {
	let from = 0;
	for (const char of query) {
		const at = text.indexOf(char, from);
		if (at < 0) return false;
		from = at + char.length;
	}
	return true;
};

// The bonus a character earns by where it stands.
export const wordStartBonus = (text: string, at: number): number =>
	startsWord(text, at) ? WORD_START : 0;

// The best match of a normalized query in `text`, whose folded form is
// `folded`; undefined when its characters do not all appear in order.
export const score = (
	query: string,
	text: string,
	folded: string,
): FuzzyMatch | undefined => {
	if (query === "") return { score: 0, positions: [] };
	if (!appearsInOrder(query, folded)) return undefined;
	const width = folded.length;
	const bonuses = Array.from({ length: width }, (_, at) =>
		wordStartBonus(text, at),
	);
	// For each query character and place in the text: the best score with the
	// character there, the bonus of the run it belongs to, and where the
	// character before it is.
	const scores = new Float64Array(query.length * width).fill(NONE);
	const runs = new Float64Array(query.length * width);
	const previous = new Int32Array(query.length * width);

	for (let row = 0; row < query.length; row += 1) {
		const above = (row - 1) * width;
		// The best score of the row above that ends before a gap, as it stands
		// at the current place, and where it ends.
		let gapped = NONE;
		let gappedAt = -1;
		for (let at = 0; at < width; at += 1) {
			if (row > 0 && at >= 2) {
				const opened = (scores[above + at - 2] ?? NONE) - GAP_START;
				gapped -= GAP_NEXT;
				if (opened > gapped) {
					gapped = opened;
					gappedAt = at - 2;
				}
			}
			if (folded[at] !== query[row]) continue;
			const bonus = bonuses[at] ?? 0;
			const cell = row * width + at;
			if (row === 0) {
				scores[cell] = MATCHED + bonus * 2;
				runs[cell] = bonus;
				continue;
			}
			let best = gapped + MATCHED + bonus;
			let from = gappedAt;
			let run = bonus;
			if (at > 0) {
				const carried = Math.max(runs[above + at - 1] ?? 0, bonus);
				const continued =
					(scores[above + at - 1] ?? NONE) + MATCHED + Math.max(carried, RUN);
				if (continued >= best) {
					best = continued;
					from = at - 1;
					run = carried;
				}
			}
			scores[cell] = best;
			runs[cell] = run;
			previous[cell] = from;
		}
	}

	const last = (query.length - 1) * width;
	let end = -1;
	let total = NONE;
	for (let at = 0; at < width; at += 1) {
		const found = scores[last + at] ?? NONE;
		if (found > total) {
			total = found;
			end = at;
		}
	}
	if (end < 0) return undefined;
	const positions = new Array<number>(query.length);
	for (let row = query.length - 1, at = end; row >= 0; row -= 1) {
		positions[row] = at;
		at = previous[row * width + at] ?? 0;
	}
	return { score: total, positions };
};
