import type { DockDirection } from "./dock.svelte.ts";
import { type Box, neighbour } from "./neighbour.ts";

// What the grid shows of a group: its box and the kinds of its panels.
export type GroupBox = { box: Box; kinds: readonly string[] };

// Where dockview puts a panel relative to a group.
export type Position = "left" | "right" | "top" | "bottom";

const positions: Record<DockDirection, Position> = {
	left: "left",
	right: "right",
	up: "top",
	down: "bottom",
};

// How to move the focused panel: beside the group (index into `others`) on
// the side, as a tab of that group, in a group of its own beside the group it
// shares, or at the edge of the grid.
export type Move =
	| { how: "beside"; target: number; side: Position }
	| { how: "tab"; target: number }
	| { how: "split"; side: Position }
	| { how: "edge"; side: Position };

// Sashes and rounding leave a group's edge a fraction of a pixel off the
// grid's.
const TOLERANCE = 2;

// Whether the box already stretches along the whole edge of the grid in the
// direction, so moving it there changes nothing.
const spansEdge = (box: Box, grid: Box, direction: DockDirection) => {
	const across =
		direction === "left" || direction === "right"
			? box.top - grid.top <= TOLERANCE && grid.bottom - box.bottom <= TOLERANCE
			: box.left - grid.left <= TOLERANCE &&
				grid.right - box.right <= TOLERANCE;
	const gap = {
		left: box.left - grid.left,
		right: grid.right - box.right,
		up: box.top - grid.top,
		down: grid.bottom - box.bottom,
	}[direction];
	return across && gap <= TOLERANCE;
};

// What moving the panel `kind`, which stands in `group`, in the direction
// does: out of a group of tabs into a group of its own on that side; else
// past the group beside it, to its far side; else to the edge of the grid
// when it is not there already. With `asTab` it joins the group beside it
// instead. Undefined when there is nothing to do.
export const planMove = (
	group: GroupBox,
	others: readonly GroupBox[],
	grid: Box,
	direction: DockDirection,
	asTab: boolean,
): Move | undefined => {
	const target = neighbour(
		group.box,
		others.map((other) => other.box),
		direction,
	);
	if (asTab) {
		return target === undefined ? undefined : { how: "tab", target };
	}
	const side = positions[direction];
	if (group.kinds.length > 1) return { how: "split", side };
	if (target !== undefined) return { how: "beside", target, side };
	return spansEdge(group.box, grid, direction)
		? undefined
		: { how: "edge", side };
};
