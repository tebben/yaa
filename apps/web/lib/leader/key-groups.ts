import {
	Bell,
	Bot,
	Bug,
	Code,
	Columns2,
	Compass,
	File,
	Files,
	Folder,
	GitBranch,
	GitFork,
	LayoutDashboard,
	ListChecks,
	Move,
	PanelsTopLeft,
	PanelTop,
	Plug,
	Puzzle,
	Search,
	Settings,
	SquareTerminal,
} from "@lucide/svelte";
import { appKeyGroups } from "@yaa/commands/app-key-groups";
import type { IconSource } from "@yaa/ui";
import type { KeyGroup } from "../commands/index.ts";

const icons = {
	"leader a": Bot,
	"leader b": Files,
	"leader c": Code,
	"leader d": Bug,
	"leader f": File,
	"leader g": GitBranch,
	"leader l": LayoutDashboard,
	"leader l m": Move,
	"leader l s": Columns2,
	"leader l t": PanelTop,
	"leader m": Plug,
	"leader n": Bell,
	"leader p": Folder,
	"leader r": ListChecks,
	"leader s": Search,
	"leader t": SquareTerminal,
	"leader tab": Compass,
	"leader u": Settings,
	"leader v": PanelsTopLeft,
	"leader w": GitFork,
	"leader x": Puzzle,
} satisfies Record<keyof typeof appKeyGroups, IconSource>;

const byKey = new Map<string, IconSource>(Object.entries(icons));

// The app's groups of the leader menu with their icons.
export const keyGroups: readonly KeyGroup[] = Object.entries(appKeyGroups).map(
	([key, group]) => ({ key, ...group, icon: byKey.get(key) ?? Puzzle }),
);
