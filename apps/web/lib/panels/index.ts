import {
	Diff,
	DollarSign,
	ListChecks,
	ListTree,
	MessageCircle,
	Terminal,
	Zap,
} from "@lucide/svelte";
import type { PanelKind } from "@yaa/ui/dock";
import Placeholder from "./Placeholder.svelte";

// The app's panel kinds: placeholders until the plugins that own them
// arrive. A plugin's panel with the same id takes its place.
export const panelKinds: ReadonlyMap<string, PanelKind> = new Map([
	["files", { title: "Files", icon: ListTree, component: Placeholder }],
	["git", { title: "Git", icon: Diff, component: Placeholder }],
	["chat", { title: "Chat", icon: MessageCircle, component: Placeholder }],
	["terminal", { title: "Terminal", icon: Terminal, component: Placeholder }],
	["review", { title: "Review", icon: ListChecks, component: Placeholder }],
	["usage", { title: "Usage", icon: DollarSign, component: Placeholder }],
	["workflows", { title: "Workflows", icon: Zap, component: Placeholder }],
]);
