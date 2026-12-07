import type { DockController, DockDirection } from "@yaa/ui/dock";
import {
	createFocusMemory,
	type NavAction,
	navigateContainer,
} from "@yaa/ui/focus";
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
	// Whether directional focus moves enter the header and footer.
	focusChrome(): boolean;
};

export const createRegions = ({
	dock,
	menuOpen,
	focusChrome,
}: RegionsOptions) => {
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

	const activeModal = () =>
		document.querySelector<HTMLDialogElement>("dialog:modal");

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
		// Whether the focused panel, modal or region has a text field to edit.
		hasField() {
			const modal = activeModal();
			if (modal !== null) return memory.hasField(modal);
			const region = regions.get(current());
			if (region !== undefined) return memory.hasField(region.element);
			const activeDock = dock();
			if (activeDock !== undefined) return activeDock.hasField();
			return mainElement !== undefined && memory.hasField(mainElement);
		},
		// Focuses the text field of the focused panel, modal or region, to edit
		// it.
		editField() {
			const modal = activeModal();
			if (modal !== null) {
				memory.edit(modal);
				return;
			}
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
			let to =
				candidate === "menu" && !menuOpen()
					? from === "rail"
						? "dock"
						: "rail"
					: candidate;
			if ((to === "header" || to === "footer") && !focusChrome()) {
				to = undefined;
			}
			if (to !== undefined) enter(to);
		},
		// Navigates or scrolls inside the focused shell region, active panel, or
		// main content container.
		navigate(action: NavAction): boolean {
			const region = regions.get(current());
			if (region !== undefined) {
				const moved = navigateContainer(region.element, action, {
					wrap: true,
					orientation: region.orientation,
				});
				if (moved) highlighted = true;
				return moved;
			}
			const container = dock()?.activeContainer() ?? mainElement;
			if (container === undefined) return false;
			const moved = navigateContainer(container, action, { wrap: false });
			if (moved) highlighted = true;
			return moved;
		},
	};
};

export type RegionsController = ReturnType<typeof createRegions>;
