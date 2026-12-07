export type NavRect = {
	left: number;
	top: number;
	right: number;
	bottom: number;
};

export type NavNode = {
	index: number;
	rect: NavRect;
	scrollGroup?: number | undefined;
	zoneTop?: number | undefined;
	localTop?: number | undefined;
	localBottom?: number | undefined;
	rowGroup?: number | undefined;
	columnGroup?: number | undefined;
	primary?: boolean | undefined;
};

export type NavRow = {
	top: number;
	bottom: number;
	left: number;
	zoneTop: number;
	localTop: number;
	scrollGroup: number | undefined;
	columnGroup: number | undefined;
	rowGroup: number | undefined;
	items: NavNode[];
	primaryIndex: number;
};

// Minimum vertical overlap in pixels for two items to share a visual row.
const OVERLAP_TOLERANCE = 2;

const localTopOf = (node: NavNode) => node.localTop ?? node.rect.top;
const localBottomOf = (node: NavNode) => node.localBottom ?? node.rect.bottom;

const overlapsRange = (
	aTop: number,
	aBottom: number,
	bTop: number,
	bBottom: number,
) => Math.min(aBottom, bBottom) - Math.max(aTop, bTop) > OVERLAP_TOLERANCE;

const byLeft = (a: NavNode, b: NavNode) =>
	a.rect.left - b.rect.left ||
	localTopOf(a) - localTopOf(b) ||
	a.index - b.index;

const byLocalTop = (a: NavNode, b: NavNode) =>
	localTopOf(a) - localTopOf(b) ||
	a.rect.left - b.rect.left ||
	a.index - b.index;

type Bucket = {
	localTop: number;
	localBottom: number;
	items: NavNode[];
};

const bucketByVisualRow = (nodes: readonly NavNode[]): Bucket[] => {
	const sorted = [...nodes].sort(byLocalTop);
	const buckets: Bucket[] = [];
	for (const node of sorted) {
		const top = localTopOf(node);
		const bottom = localBottomOf(node);
		const match = buckets.find((bucket) =>
			overlapsRange(bucket.localTop, bucket.localBottom, top, bottom),
		);
		if (match !== undefined) {
			match.items.push(node);
			match.localTop = Math.min(match.localTop, top);
			match.localBottom = Math.max(match.localBottom, bottom);
		} else {
			buckets.push({
				localTop: top,
				localBottom: bottom,
				items: [node],
			});
		}
	}
	for (const bucket of buckets) bucket.items.sort(byLeft);
	return buckets;
};

const makeRow = (
	items: NavNode[],
	columnGroup: number | undefined,
	scrollGroup: number | undefined,
	rowGroup: number | undefined,
): NavRow => {
	const primaryFound = items.findIndex((item) => item.primary === true);
	let top = Number.POSITIVE_INFINITY;
	let bottom = Number.NEGATIVE_INFINITY;
	let left = Number.POSITIVE_INFINITY;
	let localTop = Number.POSITIVE_INFINITY;
	for (const item of items) {
		top = Math.min(top, item.rect.top);
		bottom = Math.max(bottom, item.rect.bottom);
		left = Math.min(left, item.rect.left);
		localTop = Math.min(localTop, localTopOf(item));
	}
	const zoneTop = scrollGroup === undefined ? top : (items[0]?.zoneTop ?? top);
	return {
		top,
		bottom,
		left,
		zoneTop,
		localTop,
		scrollGroup,
		columnGroup,
		rowGroup,
		items,
		primaryIndex: Math.max(primaryFound, 0),
	};
};

// Groups focusable items into visual rows, respecting explicit column,
// scroll-zone, and row groups (such as Kanban cards, scrollable lists under
// fixed toolbars, and side-by-side columns).
export const groupRows = (nodes: readonly NavNode[]): NavRow[] => {
	const byPartition = new Map<
		string,
		{
			columnGroup: number | undefined;
			scrollGroup: number | undefined;
			nodes: NavNode[];
		}
	>();
	for (const node of nodes) {
		const key = `${node.columnGroup ?? ""}:${node.scrollGroup ?? ""}`;
		const partition = byPartition.get(key) ?? {
			columnGroup: node.columnGroup,
			scrollGroup: node.scrollGroup,
			nodes: [],
		};
		partition.nodes.push(node);
		byPartition.set(key, partition);
	}
	const rows: NavRow[] = [];
	for (const {
		columnGroup,
		scrollGroup,
		nodes: partNodes,
	} of byPartition.values()) {
		const ungrouped: NavNode[] = [];
		const grouped = new Map<number, NavNode[]>();
		for (const node of partNodes) {
			if (node.rowGroup === undefined) ungrouped.push(node);
			else {
				const list = grouped.get(node.rowGroup) ?? [];
				list.push(node);
				grouped.set(node.rowGroup, list);
			}
		}
		for (const bucket of bucketByVisualRow(ungrouped)) {
			rows.push(makeRow(bucket.items, columnGroup, scrollGroup, undefined));
		}
		for (const [rowGroup, groupNodes] of grouped) {
			const items = bucketByVisualRow(groupNodes).flatMap(
				(bucket) => bucket.items,
			);
			if (items.length > 0) {
				rows.push(makeRow(items, columnGroup, scrollGroup, rowGroup));
			}
		}
	}
	return rows.sort((a, b) => {
		if (a.scrollGroup !== undefined && a.scrollGroup === b.scrollGroup) {
			return (
				a.localTop - b.localTop ||
				a.left - b.left ||
				(a.items[0]?.index ?? 0) - (b.items[0]?.index ?? 0)
			);
		}
		return (
			a.zoneTop - b.zoneTop ||
			a.localTop - b.localTop ||
			a.left - b.left ||
			(a.items[0]?.index ?? 0) - (b.items[0]?.index ?? 0)
		);
	});
};

const findActive = (
	rows: readonly NavRow[],
	activeIndex: number,
): { rowPos: number; itemPos: number } | undefined => {
	if (activeIndex < 0) return undefined;
	for (const [rowPos, row] of rows.entries()) {
		const itemPos = row.items.findIndex((item) => item.index === activeIndex);
		if (itemPos >= 0) return { rowPos, itemPos };
	}
	return undefined;
};

const primaryOf = (row: NavRow | undefined): number | undefined =>
	row?.items[row.primaryIndex]?.index;

const leftmostColumn = (rows: readonly NavRow[]): number | undefined => {
	let best: { group: number; left: number } | undefined;
	for (const row of rows) {
		if (row.columnGroup === undefined) continue;
		if (best === undefined || row.left < best.left) {
			best = { group: row.columnGroup, left: row.left };
		}
	}
	return best?.group;
};

const verticalCandidates = (
	rows: readonly NavRow[],
	activeColumnGroup: number | undefined,
): readonly NavRow[] => {
	const target = activeColumnGroup ?? leftmostColumn(rows);
	if (target === undefined) return rows;
	return rows.filter(
		(row) => row.columnGroup === undefined || row.columnGroup === target,
	);
};

// Moves between visual rows vertically, landing on each row's primary item.
export const stepVertical = (
	rows: readonly NavRow[],
	activeIndex: number,
	direction: 1 | -1,
	wrap: boolean,
): number | undefined => {
	if (rows.length === 0) return undefined;
	const found = findActive(rows, activeIndex);
	const candidates = verticalCandidates(
		rows,
		found === undefined ? undefined : rows[found.rowPos]?.columnGroup,
	);
	if (candidates.length === 0) return undefined;
	if (found === undefined) {
		return primaryOf(
			direction > 0 ? candidates[0] : candidates[candidates.length - 1],
		);
	}
	const activeRow = rows[found.rowPos];
	if (activeRow === undefined) return undefined;
	const pos = candidates.indexOf(activeRow);
	if (pos < 0) return undefined;
	const next = pos + direction;
	if (wrap) {
		return primaryOf(
			candidates[(next + candidates.length) % candidates.length],
		);
	}
	return primaryOf(candidates[next]);
};

// Moves horizontally within a row, crossing between columns at edges when
// column groups exist, or wrapping across items when requested.
export const stepHorizontal = (
	rows: readonly NavRow[],
	activeIndex: number,
	direction: 1 | -1,
	wrap: boolean,
): number | undefined => {
	if (rows.length === 0) return undefined;
	const found = findActive(rows, activeIndex);
	if (found === undefined) {
		if (wrap) {
			const row = direction > 0 ? rows[0] : rows[rows.length - 1];
			return (direction > 0 ? row?.items[0] : row?.items[row.items.length - 1])
				?.index;
		}
		return primaryOf(direction > 0 ? rows[0] : rows[rows.length - 1]);
	}
	const row = rows[found.rowPos];
	if (row === undefined) return undefined;
	const nextItem = row.items[found.itemPos + direction];
	if (nextItem !== undefined) return nextItem.index;
	if (row.columnGroup !== undefined) {
		const columnLeft = new Map<number, number>();
		for (const candidate of rows) {
			if (candidate.columnGroup === undefined) continue;
			const prev = columnLeft.get(candidate.columnGroup);
			if (prev === undefined || candidate.left < prev) {
				columnLeft.set(candidate.columnGroup, candidate.left);
			}
		}
		const ordered = [...columnLeft.entries()]
			.sort((a, b) => a[1] - b[1] || a[0] - b[0])
			.map(([group]) => group);
		const colIndex = ordered.indexOf(row.columnGroup);
		const nextGroup = ordered[colIndex + direction];
		if (nextGroup !== undefined) {
			const center = (row.top + row.bottom) / 2;
			let best: { candidate: NavRow; distance: number } | undefined;
			for (const candidate of rows) {
				if (candidate.columnGroup !== nextGroup) continue;
				const distance = Math.abs(
					(candidate.top + candidate.bottom) / 2 - center,
				);
				if (best === undefined || distance < best.distance) {
					best = { candidate, distance };
				}
			}
			return primaryOf(best?.candidate);
		}
	}
	if (wrap) {
		const flat = rows.flatMap((candidate) => candidate.items);
		const flatIndex = flat.findIndex((item) => item.index === activeIndex);
		if (flatIndex < 0 || flat.length === 0) return undefined;
		return flat[(flatIndex + direction + flat.length) % flat.length]?.index;
	}
	return undefined;
};

// Jumps roughly half a viewport down or up in the active vertical sequence.
export const stepHalfPage = (
	rows: readonly NavRow[],
	activeIndex: number,
	direction: 1 | -1,
	halfViewportPx: number,
): number | undefined => {
	if (rows.length === 0) return undefined;
	const found = findActive(rows, activeIndex);
	const candidates = verticalCandidates(
		rows,
		found === undefined ? undefined : rows[found.rowPos]?.columnGroup,
	);
	if (candidates.length === 0) return undefined;
	if (found === undefined) {
		return primaryOf(
			direction > 0 ? candidates[0] : candidates[candidates.length - 1],
		);
	}
	const activeRow = rows[found.rowPos];
	if (activeRow === undefined) return undefined;
	const pos = candidates.indexOf(activeRow);
	if (pos < 0) return undefined;
	const distanceFromActive = (candidate: NavRow) =>
		candidate.scrollGroup === activeRow.scrollGroup
			? candidate.localTop - activeRow.localTop
			: candidate.zoneTop -
				activeRow.zoneTop +
				(candidate.scrollGroup === undefined ? 0 : candidate.localTop) -
				(activeRow.scrollGroup === undefined ? 0 : activeRow.localTop);
	if (direction > 0) {
		if (pos >= candidates.length - 1) return undefined;
		for (let i = pos + 1; i < candidates.length; i += 1) {
			const candidate = candidates[i];
			if (
				candidate !== undefined &&
				distanceFromActive(candidate) >= halfViewportPx
			) {
				return primaryOf(candidate);
			}
		}
		return primaryOf(candidates[candidates.length - 1]);
	}
	if (pos <= 0) return undefined;
	for (let i = pos - 1; i >= 0; i -= 1) {
		const candidate = candidates[i];
		if (
			candidate !== undefined &&
			distanceFromActive(candidate) <= -halfViewportPx
		) {
			return primaryOf(candidate);
		}
	}
	return primaryOf(candidates[0]);
};

// Jumps to the first or last row's primary item in the active sequence.
export const jumpEdge = (
	rows: readonly NavRow[],
	activeIndex: number,
	edge: "first" | "last",
): number | undefined => {
	if (rows.length === 0) return undefined;
	const found = findActive(rows, activeIndex);
	const candidates = verticalCandidates(
		rows,
		found === undefined ? undefined : rows[found.rowPos]?.columnGroup,
	);
	if (candidates.length === 0) return undefined;
	return primaryOf(
		edge === "first" ? candidates[0] : candidates[candidates.length - 1],
	);
};
