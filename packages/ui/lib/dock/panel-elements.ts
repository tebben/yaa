import type { GroupPanelPartInitParameters } from "dockview-core";
import type { Attachment } from "svelte/attachments";

type PanelElementsOptions = {
	// A panel's element was made, to render the panel into.
	added(kind: string, title: string, element: HTMLElement): void;
	removed(element: HTMLElement): void;
};

// Each panel's own element, by kind, which outlives the places dockview makes
// for it: a view that comes back finds its panels as they were
// (docs/decisions/0070). An element waits in the parking place while no view
// on screen shows it.
export const createPanelElements = ({
	added,
	removed,
}: PanelElementsOptions) => {
	const elements = new Map<string, HTMLElement>();
	// By kind: the place dockview made for the panel.
	const places = new Map<string, HTMLElement>();
	let parkingPlace: HTMLElement | undefined;

	// moveBefore keeps the panel's scroll positions and focus, which taking an
	// element out and putting it back does not; it needs both ends in the page.
	const move = (element: HTMLElement, to: HTMLElement) => {
		if (element.parentElement === to) return;
		if (element.isConnected && to.isConnected) to.moveBefore(element, null);
		else to.appendChild(element);
	};

	// A parked panel keeps the size it had, so nothing in it lays out again,
	// such as a terminal, whose program would see it change.
	const park = (kind: string) => {
		const element = elements.get(kind);
		if (element === undefined || parkingPlace === undefined) return;
		const { offsetWidth, offsetHeight, parentElement } = element;
		if (parentElement !== parkingPlace && offsetWidth > 0) {
			element.style.width = `${offsetWidth}px`;
			element.style.height = `${offsetHeight}px`;
		}
		move(element, parkingPlace);
	};

	// Puts each panel's element in its place once dockview has the place in the
	// page; a hidden tab's panel stays parked until it shows.
	const fill = () => {
		for (const [kind, place] of places) {
			const element = elements.get(kind);
			if (element === undefined || !place.isConnected) continue;
			element.style.width = "";
			element.style.height = "";
			move(element, place);
		}
	};

	return {
		parking: ((element: HTMLElement) => {
			parkingPlace = element;
			return () => {
				parkingPlace = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		// dockview's content renderer: a place for the panel's element.
		renderer() {
			const place = document.createElement("div");
			place.className = "size-full";
			let kind: string | undefined;
			return {
				element: place,
				// A panel's id is its kind.
				init({ api, title }: GroupPanelPartInitParameters) {
					kind = api.id;
					places.set(kind, place);
					if (!elements.has(kind)) {
						const element = document.createElement("div");
						element.className = "size-full";
						elements.set(kind, element);
						park(kind);
						added(kind, title, element);
					}
					// dockview puts the place in the page after this.
					queueMicrotask(fill);
				},
				dispose() {
					if (kind === undefined || places.get(kind) !== place) return;
					if (elements.get(kind)?.parentElement === place) park(kind);
					places.delete(kind);
				},
			};
		},
		element: (kind: string) => elements.get(kind),
		fill,
		park,
		parkAll() {
			for (const kind of elements.keys()) park(kind);
		},
		remove(kind: string) {
			const element = elements.get(kind);
			if (element === undefined) return;
			elements.delete(kind);
			removed(element);
			element.remove();
		},
	};
};
