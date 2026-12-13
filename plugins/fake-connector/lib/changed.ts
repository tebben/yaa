// The issues changed at or after `since` (all when null), the least
// recently changed first, at most `limit`: what `issues.changed` returns.
export const changedSince = <T extends { updatedAt: number }>(
	issues: Iterable<T>,
	since: number | null,
	limit: number,
): T[] =>
	[...issues]
		.filter(({ updatedAt }) => since === null || updatedAt >= since)
		.sort((a, b) => a.updatedAt - b.updatedAt)
		.slice(0, limit);
