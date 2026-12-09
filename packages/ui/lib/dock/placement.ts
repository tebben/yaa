import type { Placement } from "@yaa/contracts/views";
import { Orientation } from "dockview-core";
import type { DockLayout } from "./dock-layout.ts";

type Side = NonNullable<Placement["edge"]>;

type Node = DockLayout["grid"]["root"];

// The path from the root to the leaf of the group: each branch on it with the
// index taken, root first.
const pathTo = (
	node: Node,
	group: string,
): { branch: Node[]; index: number }[] | undefined => {
	if (!Array.isArray(node.data)) return undefined;
	for (const [index, child] of node.data.entries()) {
		if (!Array.isArray(child.data)) {
			if (child.data.id === group) return [{ branch: node.data, index }];
			continue;
		}
		const below = pathTo(child, group);
		if (below !== undefined) return [{ branch: node.data, index }, ...below];
	}
	return undefined;
};

// The kinds of the panels under the node.
const kindsUnder = (node: Node): string[] =>
	Array.isArray(node.data) ? node.data.flatMap(kindsUnder) : node.data.views;

// Where the panel `kind` stood, in the group `group` of the `layout`, as
// big as the group was: as a tab of its group; else beside the panel that
// shares its row or column with it, on the side it was on; else, when it was
// a column or row of the whole grid, at the grid's edge.
export const capturePlacement = (
	kind: string,
	group: string,
	size: { width: number; height: number },
	layout: DockLayout,
): Placement => {
	const path = pathTo(layout.grid.root, group);
	const here = path?.at(-1);
	const leaf = here?.branch[here.index]?.data;
	if (leaf !== undefined && !Array.isArray(leaf)) {
		const siblings = leaf.views.filter((other) => other !== kind);
		if (siblings.length > 0) {
			return {
				tabbed: { with: siblings, index: leaf.views.indexOf(kind) },
				...size,
			};
		}
	}
	if (path === undefined || here === undefined) return size;
	// The grid's own branch lays out along the grid's orientation, and each
	// branch below it across the one above.
	const across = (path.length - 1) % 2 === 1;
	const horizontal =
		(layout.grid.orientation === Orientation.HORIZONTAL) !== across;
	const last = here.branch.length - 1;
	if (path.length === 1) {
		const edge: Side = horizontal
			? here.index === 0 && last > 0
				? "left"
				: "right"
			: here.index === 0 && last > 0
				? "above"
				: "below";
		return { edge, ...size };
	}
	const next = here.branch[here.index + 1];
	const previous = here.branch[here.index - 1];
	const anchor = next ?? previous;
	if (anchor === undefined) return size;
	const side: Side = horizontal
		? next === undefined
			? "right"
			: "left"
		: next === undefined
			? "below"
			: "above";
	return { beside: { kinds: kindsUnder(anchor), side }, ...size };
};

// How to open a panel again: as a tab next to `with`, beside `reference` on
// `side`, or at an edge of the grid. `size` is its width for left and right,
// else its height.
export type Reopening =
	| { how: "tab"; with: string; index: number }
	| { how: "beside"; reference: string; side: Side; size: number }
	| { how: "edge"; side: Side; size: number };

const sizeOn = (side: Side, { width, height }: Placement) =>
	side === "left" || side === "right" ? width : height;

// The best place left for the remembered panel, given the kinds that are
// open: its tab group if a sibling is, else a panel it sat beside, else the
// grid's edge it touched. Undefined when none is left to go by.
export const reopening = (
	placement: Placement,
	open: ReadonlySet<string>,
): Reopening | undefined => {
	const sibling = placement.tabbed?.with.find((kind) => open.has(kind));
	if (placement.tabbed !== undefined && sibling !== undefined) {
		return { how: "tab", with: sibling, index: placement.tabbed.index };
	}
	const anchor = placement.beside?.kinds.find((kind) => open.has(kind));
	if (placement.beside !== undefined && anchor !== undefined) {
		const { side } = placement.beside;
		return {
			how: "beside",
			reference: anchor,
			side,
			size: sizeOn(side, placement),
		};
	}
	return placement.edge === undefined
		? undefined
		: {
				how: "edge",
				side: placement.edge,
				size: sizeOn(placement.edge, placement),
			};
};
