// The constant of reciprocal rank fusion: how much the top ranks outweigh
// the rest. 60 is what Cormack, Clarke and Büttcher found to work.
export const RRF_K = 60;

// Fuses ranked lists of ids by reciprocal rank: each list adds
// 1 / (k + rank) for every id in it, so an id high in both lists wins over
// one at the top of only one. Ties keep the first list's order.
export const fuseRanks = (
	lists: readonly (readonly number[])[],
	k = RRF_K,
): { id: number; score: number }[] => {
	const scores = new Map<number, number>();
	for (const list of lists) {
		list.forEach((id, index) => {
			scores.set(id, (scores.get(id) ?? 0) + 1 / (k + index + 1));
		});
	}
	return [...scores]
		.map(([id, score]) => ({ id, score }))
		.sort((a, b) => b.score - a.score);
};
