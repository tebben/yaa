import { Orientation } from "dockview-core";

export type FoldGridNode<T extends { id: string } = { id: string }> = {
	type: "leaf" | "branch";
	data: T | FoldGridNode<T>[];
	size?: number;
	visible?: boolean;
};

export type FoldGrid<T extends { id: string } = { id: string }> = {
	root: FoldGridNode<T>;
	orientation: Orientation;
};

export type VerticalSibling = {
	groupId: string;
	size: number;
};

export type VerticalFoldSlot = {
	groupId: string;
	size: number;
	total: number;
	visibleCount: number;
	flexibleSiblings: readonly VerticalSibling[];
};

const isVisible = <T extends { id: string }>(node: FoldGridNode<T>) =>
	node.visible !== false;

const firstLeafId = <T extends { id: string }>(
	node: FoldGridNode<T>,
): string | undefined => {
	if (!Array.isArray(node.data)) return node.data.id;
	for (const child of node.data) {
		if (!isVisible(child)) continue;
		const id = firstLeafId(child);
		if (id !== undefined) return id;
	}
	return undefined;
};

// Splits `total` into integer shares proportional to `weights`, using largest
// remainders so the pieces sum to `Math.round(total)` exactly.
export const distributeSizes = (
	weights: readonly number[],
	total: number,
): number[] => {
	const count = weights.length;
	if (count === 0) return [];
	const target = Math.max(0, Math.round(total));
	const sum = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
	const exact = weights.map((w) =>
		sum > 0 ? (Math.max(0, w) / sum) * target : target / count,
	);
	const floors = exact.map((value) => Math.floor(value));
	const remainder = target - floors.reduce((acc, value) => acc + value, 0);
	const order = exact
		.map((value, index) => ({ index, frac: value - (floors[index] ?? 0) }))
		.sort((a, b) => b.frac - a.frac || a.index - b.index);
	for (let i = 0; i < remainder; i++) {
		const pick = order[i % order.length];
		if (pick !== undefined) {
			floors[pick.index] = (floors[pick.index] ?? 0) + 1;
		}
	}
	return floors;
};

// Finds which groups in `wanted` sit in a vertical branch alongside at least
// one flexible sibling that can absorb their freed height. Where all of a
// branch's groups are wanted, the last one not in `insisting`, such as a
// panel the user folded rather than one with nothing to show, is the
// flexible one.
export const verticalFoldSlots = <T extends { id: string }>(
	grid: FoldGrid<T>,
	wanted: ReadonlySet<string>,
	insisting: ReadonlySet<string> = new Set(),
): Map<string, VerticalFoldSlot> => {
	const slots = new Map<string, VerticalFoldSlot>();
	if (wanted.size === 0) return slots;

	const walk = (node: FoldGridNode<T>, horizontal: boolean) => {
		if (!Array.isArray(node.data)) return;
		if (!horizontal) {
			const visible = node.data.filter(isVisible);
			const total = visible.reduce((sum, child) => sum + (child.size ?? 0), 0);
			const candidates: { groupId: string; size: number }[] = [];
			const flexible: VerticalSibling[] = [];
			for (const child of visible) {
				if (!Array.isArray(child.data) && wanted.has(child.data.id)) {
					candidates.push({ groupId: child.data.id, size: child.size ?? 0 });
				} else {
					const groupId = firstLeafId(child);
					if (groupId !== undefined) {
						flexible.push({ groupId, size: child.size ?? 0 });
					}
				}
			}
			// When every one wants to fold, the last that does not insist stays
			// open for the rest, else the last.
			if (flexible.length === 0 && candidates.length > 0) {
				const at = candidates.findLastIndex(
					({ groupId }) => !insisting.has(groupId),
				);
				const [open] = candidates.splice(
					at < 0 ? candidates.length - 1 : at,
					1,
				);
				if (open !== undefined) flexible.push(open);
			}
			if (candidates.length > 0 && flexible.length > 0) {
				for (const { groupId, size } of candidates) {
					slots.set(groupId, {
						groupId,
						size,
						total,
						visibleCount: visible.length,
						flexibleSiblings: flexible,
					});
				}
			}
		}
		for (const child of node.data) walk(child, !horizontal);
	};

	walk(grid.root, grid.orientation === Orientation.HORIZONTAL);
	return slots;
};

// Finds a visible leaf's vertical branch and its other visible flexible
// siblings (excluding any group ids in `excluded`).
export const verticalSiblingsOf = <T extends { id: string }>(
	grid: FoldGrid<T>,
	groupId: string,
	excluded: ReadonlySet<string>,
):
	| { total: number; size: number; siblings: readonly VerticalSibling[] }
	| undefined => {
	const walk = (
		node: FoldGridNode<T>,
		horizontal: boolean,
	):
		| { total: number; size: number; siblings: readonly VerticalSibling[] }
		| undefined => {
		if (!Array.isArray(node.data)) return undefined;
		if (!horizontal) {
			const visible = node.data.filter(isVisible);
			const self = visible.find(
				(child) => !Array.isArray(child.data) && child.data.id === groupId,
			);
			if (self !== undefined) {
				const total = visible.reduce(
					(sum, child) => sum + (child.size ?? 0),
					0,
				);
				const siblings: VerticalSibling[] = [];
				for (const child of visible) {
					if (child === self) continue;
					if (!Array.isArray(child.data) && excluded.has(child.data.id)) {
						continue;
					}
					const id = firstLeafId(child);
					if (id !== undefined) {
						siblings.push({ groupId: id, size: child.size ?? 0 });
					}
				}
				return { total, size: self.size ?? 0, siblings };
			}
		}
		for (const child of node.data) {
			const found = walk(child, !horizontal);
			if (found !== undefined) return found;
		}
		return undefined;
	};

	return walk(grid.root, grid.orientation === Orientation.HORIZONTAL);
};

// Restores remembered height shares for folded leaf groups in vertical
// branches, scaling their flexible vertical siblings proportionally so the
// shared view's stored heights are never overwritten by folded sizes.
export const restoreFoldedGrid = <T extends { id: string }>(
	grid: FoldGrid<T>,
	shares: ReadonlyMap<string, number>,
): FoldGridNode<T> => {
	if (shares.size === 0) return grid.root;

	const walk = (
		node: FoldGridNode<T>,
		horizontal: boolean,
	): FoldGridNode<T> => {
		if (!Array.isArray(node.data)) return node;
		const children = node.data.map((child) => walk(child, !horizontal));
		if (horizontal) return { ...node, data: children };

		const visible = children
			.map((child, index) => ({ child, index }))
			.filter(({ child }) => isVisible(child));
		const folded: { index: number; share: number }[] = [];
		const flexible: { index: number; size: number }[] = [];
		for (const { child, index } of visible) {
			const share = !Array.isArray(child.data)
				? shares.get(child.data.id)
				: undefined;
			if (share !== undefined && share > 0 && share < 1) {
				folded.push({ index, share });
			} else {
				flexible.push({ index, size: child.size ?? 0 });
			}
		}
		if (folded.length === 0 || flexible.length === 0) {
			return { ...node, data: children };
		}

		const total = visible.reduce(
			(sum, { child }) => sum + (child.size ?? 0),
			0,
		);
		if (total <= 0) return { ...node, data: children };

		const rawShareSum = folded.reduce((sum, item) => sum + item.share, 0);
		// Leave room for flexible siblings if multiple folded groups' stored
		// shares exceed the branch.
		const maxFoldedShare = Math.max(0.1, 1 - 0.1 * flexible.length);
		const scale =
			rawShareSum > maxFoldedShare ? maxFoldedShare / rawShareSum : 1;

		const next = [...children];
		let foldedSum = 0;
		for (const { index, share } of folded) {
			const restored = Math.max(1, Math.round(share * scale * total));
			foldedSum += restored;
			const target = next[index];
			if (target !== undefined) next[index] = { ...target, size: restored };
		}

		const remaining = Math.max(flexible.length, Math.round(total) - foldedSum);
		const distributed = distributeSizes(
			flexible.map((item) => item.size),
			remaining,
		);
		for (const [i, { index }] of flexible.entries()) {
			const target = next[index];
			const size = distributed[i];
			if (target !== undefined && size !== undefined) {
				next[index] = { ...target, size };
			}
		}
		return { ...node, data: next };
	};

	return walk(grid.root, grid.orientation === Orientation.HORIZONTAL);
};

// The serialized size of a leaf group in a grid tree, if present.
export const groupSizeIn = <T extends { id: string }>(
	grid: FoldGrid<T>,
	groupId: string,
): number | undefined => {
	const walk = (node: FoldGridNode<T>): number | undefined => {
		if (!Array.isArray(node.data)) {
			return node.data.id === groupId ? node.size : undefined;
		}
		for (const child of node.data) {
			const found = walk(child);
			if (found !== undefined) return found;
		}
		return undefined;
	};
	return walk(grid.root);
};
