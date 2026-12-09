// Finding what flash jump's pattern matches and labelling the matches
// (docs/spec/01-ui-layout-theming.md, Flash jump).

// The home row first, then the rows above and below it, then the same with
// Shift. Keys are physical, as the leader menu's are.
const ROWS = "asdfghjklqwertyuiopzxcvbnm";
export const LABEL_KEYS: readonly string[] = [
	...ROWS,
	...[...ROWS].map((letter) => `shift+${letter}`),
];

// A run of text flash searches, with its lower-case form, read once.
export type Searchable = { readonly text: string; readonly lower: string };

export type TextMatch = {
	// The index of the text the match is in.
	text: number;
	start: number;
	end: number;
	// The character after the match, empty at the end of its text.
	next: string;
};

// Smart case: a pattern with a capital matches case, one without ignores it.
const matchesCase = (pattern: string) => pattern !== pattern.toLowerCase();

// Every place the pattern is in the texts, none overlapping another.
export const findMatches = (
	texts: readonly Searchable[],
	pattern: string,
): TextMatch[] => {
	if (pattern === "") return [];
	const exact = matchesCase(pattern);
	const needle = exact ? pattern : pattern.toLowerCase();
	const found: TextMatch[] = [];
	texts.forEach((searchable, index) => {
		const hay = exact ? searchable.text : searchable.lower;
		for (
			let start = hay.indexOf(needle);
			start !== -1;
			start = hay.indexOf(needle, start + needle.length)
		) {
			const end = start + needle.length;
			found.push({
				text: index,
				start,
				end,
				next: searchable.text.charAt(end),
			});
		}
	});
	return found;
};

// A match on screen that may get a label.
export type LabelCandidate = {
	// The same for the same place in the text from one key to the next.
	id: string;
	next: string;
	// How far it is from where focus is.
	distance: number;
};

const letterOf = (key: string) => key.charAt(key.length - 1);

// Labels the candidates, nearest first, with keys that cannot continue the
// pattern: no label is a letter, in either case, that follows a match. A
// candidate keeps a lower-case label it had for the pattern before, while
// that label is still free; a capital goes back to the nearer matches.
// Those past the last free key get none and need more of the pattern.
// Returns each labelled candidate's key, nearest first.
export const assignLabels = (
	candidates: readonly LabelCandidate[],
	previous: ReadonlyMap<string, string>,
): Map<string, string> => {
	const blocked = new Set(
		candidates.map((candidate) => candidate.next.toLowerCase()),
	);
	const free = LABEL_KEYS.filter((key) => !blocked.has(letterOf(key)));
	const nearest = [...candidates].sort((a, b) => a.distance - b.distance);
	const kept = new Map<string, string>();
	const taken = new Set<string>();
	for (const { id } of nearest) {
		const key = previous.get(id);
		const keeps =
			key !== undefined &&
			key.length === 1 &&
			free.includes(key) &&
			!taken.has(key);
		if (keeps) {
			kept.set(id, key);
			taken.add(key);
		}
	}
	const unused = free.filter((key) => !taken.has(key));
	const labels = new Map<string, string>();
	for (const { id } of nearest) {
		const key = kept.get(id) ?? unused.shift();
		if (key === undefined) continue;
		labels.set(id, key);
	}
	return labels;
};
