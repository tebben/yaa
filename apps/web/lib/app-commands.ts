import { List } from "@lucide/svelte";
import type { ListNavigation } from "@yaa/plugin-api/ui";
import type { DockController, DockDirection, PanelKind } from "@yaa/ui/dock";
import { isParked, park, unpark } from "@yaa/ui/focus";
import { type Command, overlayLayer } from "./commands/index.ts";
import type { RegionsController } from "./focus/index.ts";
import type { OverlaysController } from "./overlays/index.ts";
import type { PaletteController } from "./palette/index.ts";

type AppCommandsOptions = {
	// Undefined until core has returned the saved layout.
	dock(): DockController | undefined;
	palette: PaletteController;
	overlays: OverlaysController;
	regions: RegionsController;
	toggleMenu(): void;
	// The list of the view in front, if it has one: the focused panel's.
	panelList(): ListNavigation | undefined;
	// The open overlay's list, if it has one.
	overlayList(): ListNavigation | undefined;
};

// The palette's own keys.
const inPalette = () => "palette" as const;

const directions: readonly DockDirection[] = ["left", "right", "up", "down"];

type ListCommandsOptions = Pick<
	AppCommandsOptions,
	"palette" | "overlays" | "regions" | "panelList" | "overlayList"
>;

// One pair of commands moves through whichever list is in front: the
// palette's, the open overlay's, the focused panel's, or else the items of
// the focused shell region.
const listCommands = ({
	palette,
	overlays,
	regions,
	panelList,
	overlayList,
}: ListCommandsOptions): Command[] => {
	const layer = () => {
		if (overlays.open !== undefined) return overlayLayer(overlays.open.id);
		return palette.open ? "palette" : undefined;
	};
	const front = (): ListNavigation | undefined => {
		if (overlays.open !== undefined) return overlayList();
		return palette.open ? palette : panelList();
	};
	const command = (id: "next" | "previous", step: 1 | -1): Command => ({
		id: `list.${id}`,
		layer,
		enabled: () => {
			const list = front();
			if (list !== undefined) return list.enabled?.() ?? true;
			return layer() === undefined && regions.list() !== undefined;
		},
		run: () => {
			const list = front();
			if (list === undefined) regions.step(step);
			else list[id]();
		},
	});
	return [command("next", 1), command("previous", -1)];
};

// The shell's own commands. Plugins add theirs (plugins/index.ts).
export const appCommands = ({
	dock,
	palette,
	overlays,
	regions,
	toggleMenu,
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
	// edits it again, or the panel's or region's field when focus is not on
	// one (docs/spec/01-ui-layout-theming.md).
	{
		id: "input.leave",
		when: "textField",
		run: () => park(document.activeElement),
	},
	{
		id: "input.edit",
		title: "Edit the text field",
		category: "View",
		when: "!inputFocus",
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
		run: regions.hideHighlight,
	},
	...listCommands({ palette, overlays, regions, panelList, overlayList }),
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
		run: () => dock()?.toggleActiveFullScreen(),
	},
	{
		id: "layout.reset",
		title: "Reset layout",
		category: "Layout",
		run: () => dock()?.reset(),
	},
];

// One toggle per panel kind, once the kinds plugins contribute are known.
export const panelCommands = (
	kinds: ReadonlyMap<string, PanelKind>,
	dock: () => DockController | undefined,
): Command[] =>
	[...kinds].map(([kind, { title, icon }]) => ({
		id: `panel.toggle.${kind}`,
		title: `Toggle ${title} panel`,
		category: "Panel",
		icon,
		run: () => dock()?.toggle(kind),
	}));
