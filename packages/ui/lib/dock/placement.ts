import type { Placement } from "@yaa/contracts/views";
import type { DockDirection } from "./dock.svelte.ts";
import { type Box, neighbour } from "./neighbour.ts";

type Side = NonNullable<Placement["edge"]>;

// What the grid shows of a group: its box and the kinds of its panels.
export type GroupBox = { box: Box; kinds: readonly string[] };

// Sashes and rounding leave a group's edge a fraction of a pixel off the
// grid's.
const TOLERANCE = 2;

const touches = (grid: Box, box: Box): Side | undefined => {
	const spansHeight =
		box.top - grid.top <= TOLERANCE && grid.bottom - box.bottom <= TOLERANCE;
	const spansWidth =
		box.left - grid.left <= TOLERANCE && grid.right - box.right <= TOLERANCE;
	if (spansHeight && grid.right - box.right <= TOLERANCE) return "right";
	if (spansHeight && box.left - grid.left <= TOLERANCE) return "left";
	if (spansWidth && grid.bottom - box.bottom <= TOLERANCE) return "below";
	if (spansWidth && box.top - grid.top <= TOLERANCE) return "above";
	return undefined;
};

// The direction to look in for a group the panel was beside, and the side of
// that group the panel was on.
const sides = [
	["up", "below"],
	["left", "right"],
	["down", "above"],
	["right", "left"],
] as const;

const shared = (box: Box, other: Box, direction: DockDirection) =>
	direction === "left" || direction === "right"
		? Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top)
		: Math.min(box.right, other.right) - Math.max(box.left, other.left);

// Where the panel `kind` stood in its group, which `group` describes, among
// the `others`, in the `grid`: as a tab of its group, as a group spanning one
// edge of the grid, or beside the group that shares most of an edge with its
// own.
export const capturePlacement = (
	kind: string,
	group: GroupBox,
	others: readonly GroupBox[],
	grid: Box,
): Placement => {
	const { box } = group;
	const size = { width: box.right - box.left, height: box.bottom - box.top };
	const index = group.kinds.indexOf(kind);
	const siblings = group.kinds.filter((other) => other !== kind);
	if (siblings.length > 0) {
		return { tabbed: { with: siblings, index }, ...size };
	}
	const edge = touches(grid, box);
	if (edge !== undefined) return { edge, ...size };
	// The group it shared most of an edge with.
	let best: { group: GroupBox; side: Side; length: number } | undefined;
	for (const [direction, side] of sides) {
		const found =
			others[
				neighbour(
					box,
					others.map((other) => other.box),
					direction,
				) ?? -1
			];
		const length = found && shared(box, found.box, direction);
		if (found && length !== undefined && length > (best?.length ?? 0)) {
			best = { group: found, side, length };
		}
	}
	if (best !== undefined) {
		return {
			beside: { kinds: [...best.group.kinds], side: best.side },
			...size,
		};
	}
	return size;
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
