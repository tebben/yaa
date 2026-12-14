import type { FactHit, Passage, SearchResult } from "@yaa/contracts/kb";

// A row of search results: a fact, or a passage of a document, which the
// list groups by document.
export type Hit =
	| { kind: "fact"; fact: FactHit }
	| { kind: "passage"; passage: Passage };

export const hitsOf = (result: SearchResult | undefined): Hit[] =>
	result === undefined
		? []
		: [
				...result.facts.map((fact) => ({ kind: "fact" as const, fact })),
				...result.passages.map((passage) => ({
					kind: "passage" as const,
					passage,
				})),
			];

// A document's passages among the results, each with its place in the list
// the keys move through.
export type PassageGroup = {
	document: Passage["document"];
	passages: { passage: Passage; index: number }[];
};

// The passages grouped by document, in the order each document first came.
export const passageGroups = (hits: readonly Hit[]): PassageGroup[] => {
	const groups = new Map<number, PassageGroup>();
	hits.forEach((hit, index) => {
		if (hit.kind !== "passage") return;
		const { document } = hit.passage;
		const group = groups.get(document.id) ?? { document, passages: [] };
		group.passages.push({ passage: hit.passage, index });
		groups.set(document.id, group);
	});
	return [...groups.values()];
};
