import type { DockController, DockDirection } from "@yaa/ui/dock";
import { arrive, createFocusMemory, focusableItems } from "@yaa/ui/focus";
import type { Attachment } from "svelte/attachments";

// The parts of the window focus moves between: the shell's fixed regions
// and the dock grid (docs/spec/01-ui-layout-theming.md).
export type RegionName = "rail" | "menu" | "header" | "dock" | "footer";
export type Orientation = "vertical" | "horizontal";

type Region = { element: HTMLElement; orientation: Orientation };

// Which region lies in each direction, after the grid in App.svelte: the
// left rail runs beside the optional menu drawer; the header and footer sit
// over and under the content column and window.
const neighbours: Record<
	RegionName,
	Partial<Record<DockDirection, RegionName>>
> = {
	rail: { right: "menu", down: "footer" },
	menu: { left: "rail", right: "dock", down: "footer" },
	header: { left: "menu", down: "dock" },
	dock: { left: "menu", up: "header", down: "footer" },
	footer: { up: "dock" },
};

type RegionsOptions = {
	dock(): DockController | undefined;
	// The left menu drawer can be hidden; focus skips it then and moves to or
	// from the persistent rail instead.
	menuOpen(): boolean;
};

export const createRegions = ({ dock, menuOpen }: RegionsOptions) => {
	// Read on key presses only, never by markup, so it need not be reactive.
	const regions = new Map<RegionName, Region>();
	let mainElement: HTMLElement | undefined;
	// Coming back to a region lands on the item that had focus there last.
	const memory = createFocusMemory();
	// Whether the focus edge shows: from a keyboard move until a click or
	// Escape (docs/spec/01-ui-layout-theming.md).
	let highlighted = $state(false);

	// The region focus is in; the dock when focus is nowhere, as at start.
	const current = (): RegionName => {
		const active = document.activeElement;
		for (const [name, region] of regions) {
			if (region.element.contains(active)) return name;
		}
		return "dock";
	};

	const enter = (name: RegionName) => {
		const region = regions.get(name);
		if (region === undefined) {
			const activeDock = dock();
			if (activeDock !== undefined) activeDock.focusActive();
			else if (mainElement !== undefined) {
				memory.enter(mainElement, { focusVisible: true });
			}
			return;
		}
		memory.enter(region.element, { focusVisible: true });
	};

	return {
		// Registers a shell region. The element itself takes focus when it has
		// no items, so an empty region can still be visited.
		region:
			(
				name: Exclude<RegionName, "dock">,
				orientation: Orientation,
			): Attachment<HTMLElement> =>
			(element) => {
				element.tabIndex = -1;
				const untrack = memory.track(element);
				regions.set(name, { element, orientation });
				return () => {
					untrack();
					regions.delete(name);
				};
			},
		// Registers the main content container so keyboard focus reaches Settings
		// or a plugin section when no dock grid is mounted.
		main: ((element) => {
			element.tabIndex = -1;
			mainElement = element;
			const untrack = memory.track(element);
			return () => {
				untrack();
				if (mainElement === element) mainElement = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		current,
		// The orientation of the list focus is in, for `focus.list`.
		list(): Orientation | undefined {
			return regions.get(current())?.orientation;
		},
		enter,
		get highlighted() {
			return highlighted;
		},
		// Shows the focus edge, for keys that move focus within a panel.
		highlight() {
			highlighted = true;
		},
		hideHighlight() {
			highlighted = false;
		},
		// Whether the focused panel or region has a text field to edit.
		hasField() {
			const region = regions.get(current());
			if (region !== undefined) return memory.hasField(region.element);
			const activeDock = dock();
			if (activeDock !== undefined) return activeDock.hasField();
			return mainElement !== undefined && memory.hasField(mainElement);
		},
		// Focuses the text field of the focused panel or region, to edit it.
		editField() {
			const region = regions.get(current());
			if (region !== undefined) memory.edit(region.element);
			else {
				const activeDock = dock();
				if (activeDock !== undefined) activeDock.editField();
				else if (mainElement !== undefined) memory.edit(mainElement);
			}
		},
		// Moves to the panel or region in that direction, if there is one.
		move(direction: DockDirection) {
			highlighted = true;
			const from = current();
			if (from === "dock" && dock()?.focus(direction)) return;
			const candidate = neighbours[from][direction];
			const to =
				candidate === "menu" && !menuOpen()
					? from === "rail"
						? "dock"
						: "rail"
					: candidate;
			if (to !== undefined) enter(to);
		},
		// The next or previous item of the focused region, wrapping around.
		step(step: 1 | -1) {
			highlighted = true;
			const region = regions.get(current());
			if (region === undefined) return;
			const list = focusableItems(region.element);
			const active = document.activeElement;
			const index = list.findIndex((item) => item === active);
			// From the region itself, down goes to the first item, up to the last.
			const next =
				index < 0 ? (step > 0 ? 0 : -1) : (index + step) % list.length;
			const item = list.at(next);
			if (item !== undefined) arrive(item, { focusVisible: true });
		},
	};
};

export type RegionsController = ReturnType<typeof createRegions>;
