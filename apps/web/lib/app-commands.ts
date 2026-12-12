import { List } from "@lucide/svelte";
import type { ListNavigation } from "@yaa/plugin-api/ui";
import type { DockController, DockDirection } from "@yaa/ui/dock";
import {
	isParked,
	isTextEntry,
	type NavAction,
	navigateContainer,
	park,
	unpark,
} from "@yaa/ui/focus";
import {
	type Command,
	frameHasFocus,
	type Layer,
	overlayLayer,
	scrollFrame,
} from "./commands/index.ts";
import type { RegionsController } from "./focus/index.ts";
import type { OverlaysController } from "./overlays/index.ts";
import type { PaletteController } from "./palette/index.ts";
import type { SwitcherController } from "./switcher/index.ts";

type AppCommandsOptions = {
	// Undefined until core has returned the project's views.
	dock(): DockController | undefined;
	palette: PaletteController;
	overlays: OverlaysController;
	switcher: SwitcherController;
	regions: RegionsController;
	toggleMenu(): void;
	inPopupMenu(): boolean;
	// The list of the view in front, if it has one: the focused panel's.
	panelList(): ListNavigation | undefined;
	// The open overlay's list, if it has one.
	overlayList(): ListNavigation | undefined;
};

// The palette's own keys.
const inPalette = () => "palette" as const;

const directions: readonly DockDirection[] = ["left", "right", "up", "down"];

const modalDialog = () =>
	document.querySelector<HTMLDialogElement>("dialog:modal");

const modalOrWindowLayer = (): Layer | undefined =>
	modalDialog() !== null ? "modal" : undefined;

type ListCommandsOptions = Pick<
	AppCommandsOptions,
	| "palette"
	| "overlays"
	| "switcher"
	| "regions"
	| "inPopupMenu"
	| "panelList"
	| "overlayList"
>;

const NAV_ACTIONS: readonly NavAction[] = [
	"next",
	"previous",
	"left",
	"right",
	"first",
	"last",
	"halfPageDown",
	"halfPageUp",
];

const hasCustomAction = (list: ListNavigation, action: NavAction) => {
	switch (action) {
		case "next":
		case "previous":
			return true;
		case "first":
			return list.first !== undefined;
		case "last":
			return list.last !== undefined;
		case "halfPageDown":
		case "halfPageUp":
			return list.halfPage !== undefined;
		case "left":
			return list.left !== undefined;
		case "right":
			return list.right !== undefined;
	}
};

const runCustomAction = (list: ListNavigation, action: NavAction): boolean => {
	switch (action) {
		case "next":
			return list.next() !== false;
		case "previous":
			return list.previous() !== false;
		case "first":
			return list.first !== undefined && list.first() !== false;
		case "last":
			return list.last !== undefined && list.last() !== false;
		case "halfPageDown":
			return list.halfPage !== undefined && list.halfPage(1) !== false;
		case "halfPageUp":
			return list.halfPage !== undefined && list.halfPage(-1) !== false;
		case "left":
			return list.left !== undefined && list.left() !== false;
		case "right":
			return list.right !== undefined && list.right() !== false;
	}
};

// One set of commands moves through whichever list or container is in front:
// an open modal, an open overlay, the switcher, the palette, a panel's custom
// list, or the generic 2D/scroll container navigator.
const listCommands = ({
	palette,
	overlays,
	switcher,
	regions,
	inPopupMenu,
	panelList,
	overlayList,
}: ListCommandsOptions): Command[] => {
	const layer = (): Layer | undefined => {
		if (modalDialog() !== null) return "modal";
		if (overlays.open !== undefined) return overlayLayer(overlays.open.id);
		if (switcher.open) return "switcher";
		return palette.open ? "palette" : undefined;
	};
	const layeredList = (): ListNavigation | undefined => {
		if (overlays.open !== undefined) return overlayList();
		if (switcher.open) return switcher;
		return palette.open ? palette : undefined;
	};
	return NAV_ACTIONS.map(
		(action): Command => ({
			id: `list.${action}`,
			layer,
			enabled: () => {
				const activeLayer = layer();
				if (activeLayer === "modal") {
					return !inPopupMenu() && !isTextEntry(document.activeElement);
				}
				if (activeLayer !== undefined) {
					const list = layeredList();
					return (
						list !== undefined &&
						(list.enabled?.() ?? true) &&
						hasCustomAction(list, action)
					);
				}
				if (inPopupMenu()) return false;
				if (isTextEntry(document.activeElement)) {
					if (regions.current() === "menu") return true;
					const list = panelList();
					return (
						list !== undefined &&
						(list.enabled?.() ?? true) &&
						hasCustomAction(list, action)
					);
				}
				return true;
			},
			run: () => {
				const activeLayer = layer();
				if (activeLayer === "modal") {
					const modal = modalDialog();
					if (modal !== null) navigateContainer(modal, action);
					return;
				}
				if (activeLayer !== undefined) {
					const list = layeredList();
					if (list !== undefined) runCustomAction(list, action);
					return;
				}
				regions.highlight();
				// A page in a frame scrolls; main reaches it, not this page.
				if (frameHasFocus()) {
					if (action !== "left" && action !== "right") scrollFrame(action);
					return;
				}
				const list = panelList();
				const hasCustom =
					list !== undefined &&
					(list.enabled?.() ?? true) &&
					hasCustomAction(list, action);
				if (hasCustom && runCustomAction(list, action)) return;
				if (
					isTextEntry(document.activeElement) &&
					regions.current() !== "menu"
				) {
					return;
				}
				regions.navigate(action);
			},
		}),
	);
};

// The shell's own commands. Plugins add theirs (plugins/index.ts).
export const appCommands = ({
	dock,
	palette,
	overlays,
	switcher,
	regions,
	toggleMenu,
	inPopupMenu,
	panelList,
	overlayList,
}: AppCommandsOptions): Command[] => [
	{
		id: "palette.open",
		title: "Show all commands",
		category: "View",
		icon: List,
		run: palette.show,
	},
	{ id: "palette.close", layer: inPalette, run: palette.hide },
	{ id: "palette.run", layer: inPalette, run: palette.runSelected },
	{
		id: "palette.rewrite",
		layer: inPalette,
		enabled: () => palette.canRewrite,
		run: () => void palette.rewrite(),
	},
	...directions.map((direction) => ({
		id: `palette.turn.${direction}`,
		layer: inPalette,
		enabled: () => palette.canTurn,
		run: () => palette.turn(direction),
	})),
	// The app's own, so an overlay that failed to load or threw still closes.
	{
		id: "overlay.close",
		enabled: () => overlays.open !== undefined,
		layer: () =>
			overlays.open === undefined ? undefined : overlayLayer(overlays.open.id),
		run: overlays.close,
	},
	{
		id: "menu.toggle",
		title: "Toggle left menu",
		category: "View",
		run: toggleMenu,
	},
	...directions.map((direction) => ({
		id: `focus.${direction}`,
		title: `Focus ${direction}`,
		category: "View",
		run: () => regions.move(direction),
	})),
	// Escape stops editing a field and leaves focus on it, parked; Enter or I
	// edits it again, or the panel's, modal's or region's field when focus is
	// not on one (docs/spec/01-ui-layout-theming.md).
	{
		id: "input.leave",
		when: "textField",
		layer: modalOrWindowLayer,
		run: () => park(document.activeElement),
	},
	{
		id: "input.edit",
		title: "Edit the text field",
		category: "View",
		when: "!inputFocus",
		layer: modalOrWindowLayer,
		enabled: () => isParked(document.activeElement) || regions.hasField(),
		run: () => {
			const active = document.activeElement;
			if (isParked(active)) unpark(active);
			else regions.editField();
		},
	},
	{
		id: "focus.hideHighlight",
		when: "focus.highlight",
		enabled: () => !inPopupMenu(),
		run: regions.hideHighlight,
	},
	...listCommands({
		palette,
		overlays,
		switcher,
		regions,
		inPopupMenu,
		panelList,
		overlayList,
	}),
	{
		id: "tab.previous",
		title: "Previous tab",
		category: "Panel",
		run: () => {
			regions.highlight();
			dock()?.cycleTab(-1);
		},
	},
	{
		id: "tab.next",
		title: "Next tab",
		category: "Panel",
		run: () => {
			regions.highlight();
			dock()?.cycleTab(1);
		},
	},
	{
		id: "panel.narrower",
		title: "Make panel narrower",
		category: "Panel",
		run: () => dock()?.resize("width", -1),
	},
	{
		id: "panel.wider",
		title: "Make panel wider",
		category: "Panel",
		run: () => dock()?.resize("width", 1),
	},
	{
		id: "panel.shorter",
		title: "Make panel shorter",
		category: "Panel",
		run: () => dock()?.resize("height", -1),
	},
	{
		id: "panel.taller",
		title: "Make panel taller",
		category: "Panel",
		run: () => dock()?.resize("height", 1),
	},
	...(["left", "down", "up", "right"] as const).flatMap(
		(direction): Command[] => [
			{
				id: `panel.move.${direction}`,
				title: `Move panel ${direction}`,
				category: "Panel",
				run: () => dock()?.move(direction, false),
			},
			{
				id: `panel.tabInto.${direction}`,
				title: `Move panel into the tabs ${direction}`,
				category: "Panel",
				run: () => dock()?.move(direction, true),
			},
		],
	),
	{
		id: "panel.close",
		title: "Close panel",
		category: "Panel",
		run: () => dock()?.closeActive(),
	},
	{
		id: "panel.fullScreen",
		title: "Toggle full-screen panel",
		category: "Panel",
		enabled: () => dock()?.canToggleActiveFullScreen() ?? false,
		run: () => dock()?.toggleActiveFullScreen(),
	},
	{
		id: "panel.endPeek",
		title: "Put back the panel shown for a look",
		category: "Panel",
		enabled: () => dock()?.peeking ?? false,
		run: () => dock()?.exitFullScreen(),
	},
	{
		id: "panel.fold",
		title: "Fold or unfold panel",
		category: "Panel",
		enabled: () => dock()?.canToggleActiveFold() ?? false,
		run: () => dock()?.toggleActiveFold(),
	},
];
