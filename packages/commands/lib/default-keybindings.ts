import type { Keybinding } from "@yaa/contracts/keybindings";

// A letter, with or without Shift, types in an input.
const IN_DOCK = "focus.region == dock && !inputFocus";
const VERTICAL_LIST = "focus.list != horizontal && !inputFocus";
// Where a letter would type, and in an overlay's list of matches.
const TYPING_OR_OVERLAY = "inputFocus || overlay.id";
const HORIZONTAL_LIST = "focus.list == horizontal && !inputFocus";

// The app's default keys; keybindings.json overrides them
// (docs/spec/11-platform-services.md).
export const defaultKeybindings: readonly Keybinding[] = [
	{ key: "ctrl+shift+p", command: "palette.open" },
	// The views, by their place in the header, and the one shown before.
	...Array.from({ length: 9 }, (_, index) => ({
		key: `alt+${index + 1}`,
		command: `view.show.${index + 1}`,
	})),
	{ key: "alt+0", command: "view.back" },
	...(["left", "down", "up", "right"] as const).map((side, index) => ({
		key: `alt+shift+${"hjkl"[index]}`,
		command: `panel.split.${side}`,
	})),
	...(["left", "down", "up", "right"] as const).map((side) => ({
		key: `alt+arrow${side}`,
		command: `palette.turn.${side}`,
	})),
	// A checkbox or radio button keeps the leader, which may be Space.
	{
		key: "leader",
		command: "leader.open",
		when: "!inputFocus && !focus.checkable",
	},
	{ key: "alt+space", command: "leader.open" },
	{ key: "escape", command: "leader.close" },
	{ key: "backspace", command: "leader.back" },
	{ key: "ctrl+d", command: "leader.scrollDown" },
	{ key: "ctrl+u", command: "leader.scrollUp" },
	{ key: "escape", command: "palette.close" },
	{ key: "escape", command: "overlay.close" },
	{
		key: "escape",
		command: "menu.leaveSearch",
		when: "focus.region == menu && inputFocus",
	},
	// Escape parks a text field: focus stays, keys such as J and K act
	// again. Enter on a parked field, or I, edits it.
	{
		key: "escape",
		command: "input.leave",
		when: "textField",
	},
	{ key: "i", command: "input.edit", when: "!inputFocus" },
	{
		key: "enter",
		command: "input.edit",
		when: "focus.parked",
	},
	{
		key: "escape",
		command: "focus.hideHighlight",
		when: "focus.highlight",
	},
	{ key: "enter", command: "palette.run" },
	{ key: "ctrl+g", command: "palette.rewrite" },
	{ key: "ctrl+b", command: "menu.toggle" },
	{ key: "ctrl+,", command: "settings.open" },
	{ key: "ctrl+,", command: "settings.close" },
	// A panel keeps / for itself, such as to search in it.
	{
		key: "/",
		command: "menu.search",
		when: "(focus.region != dock || !panel.kind) && !inputFocus",
	},
	{ key: "ctrl+shift+n", command: "worktree.new" },
	{ key: "alt+j", command: "worktree.next" },
	{ key: "alt+k", command: "worktree.previous" },
	{ key: "alt+a", command: "worktree.nextAttention" },
	{ key: "ctrl+h", command: "focus.left" },
	{ key: "ctrl+j", command: "focus.down" },
	{ key: "ctrl+k", command: "focus.up" },
	{ key: "ctrl+l", command: "focus.right" },
	// The list in front: the palette's, an overlay's, a panel's or a region's.
	{ key: "j", command: "list.next", when: VERTICAL_LIST },
	{ key: "k", command: "list.previous", when: VERTICAL_LIST },
	{ key: "l", command: "list.next", when: HORIZONTAL_LIST },
	{ key: "h", command: "list.previous", when: HORIZONTAL_LIST },
	{ key: "arrowdown", command: "list.next" },
	{ key: "arrowup", command: "list.previous" },
	{ key: "ctrl+n", command: "list.next", when: TYPING_OR_OVERLAY },
	{ key: "ctrl+p", command: "list.previous", when: TYPING_OR_OVERLAY },
	// After the focus keys, so these reach a list only under a layer.
	{ key: "ctrl+j", command: "list.next" },
	{ key: "ctrl+k", command: "list.previous" },
	{ key: "shift+h", command: "tab.previous", when: IN_DOCK },
	{ key: "shift+k", command: "tab.previous", when: IN_DOCK },
	{ key: "shift+l", command: "tab.next", when: IN_DOCK },
	{ key: "shift+j", command: "tab.next", when: IN_DOCK },
	{ key: "ctrl+shift+h", command: "panel.narrower" },
	{ key: "ctrl+shift+j", command: "panel.taller" },
	{ key: "ctrl+shift+k", command: "panel.shorter" },
	{ key: "ctrl+shift+l", command: "panel.wider" },
	{ key: "ctrl+w", command: "panel.close", when: IN_DOCK },
	{
		key: "ctrl+shift+f",
		command: "panel.fullScreen",
		when: "focus.region == dock",
	},
	// The app's sequences in the leader menu; plugins add theirs
	// (docs/spec/01-ui-layout-theming.md).
	...(
		[
			["leader ;", "palette.open"],
			["leader e", "panel.show.files"],
			["leader p a", "project.add"],
			["leader p d", "project.remove"],
			["leader p s", "menu.search"],
			["leader s p", "menu.search"],
			["leader s c", "palette.open"],
			["leader u s", "settings.open"],
			["leader u s", "settings.close"],
			["leader u t", "theme.select"],
			["leader u m", "menu.toggle"],
			["leader u u", "updates.check"],
			["leader u r", "updates.install"],
			["leader v 1", "view.show.1"],
			["leader v 2", "view.show.2"],
			["leader v 3", "view.show.3"],
			["leader v 4", "view.show.4"],
			["leader v 5", "view.show.5"],
			["leader v 6", "view.show.6"],
			["leader v 7", "view.show.7"],
			["leader v 8", "view.show.8"],
			["leader v 9", "view.show.9"],
			["leader v n", "view.new"],
			["leader v r", "view.rename"],
			["leader v c", "view.duplicate"],
			["leader v d", "view.delete"],
			["leader v u", "view.restore"],
			["leader v [", "view.moveLeft"],
			["leader v ]", "view.moveRight"],
			["leader v 0", "layout.reset"],
			["leader l a", "panel.add"],
			["leader l g", "panel.goTo"],
			["leader l s h", "panel.split.left"],
			["leader l s j", "panel.split.down"],
			["leader l s k", "panel.split.up"],
			["leader l s l", "panel.split.right"],
			["leader l h", "focus.left"],
			["leader l j", "focus.down"],
			["leader l k", "focus.up"],
			["leader l l", "focus.right"],
			["leader l shift+h", "panel.narrower"],
			["leader l shift+j", "panel.taller"],
			["leader l shift+k", "panel.shorter"],
			["leader l shift+l", "panel.wider"],
			["leader l n", "tab.next"],
			["leader l p", "tab.previous"],
			["leader l z", "panel.fullScreen"],
			["leader l x", "panel.close"],
			["leader w n", "worktree.new"],
			["leader w b", "worktree.newFrom"],
			["leader w f", "worktree.finish"],
			["leader w o", "worktree.reopen"],
			["leader w d", "worktree.markDone"],
			["leader w d", "worktree.unmarkDone"],
			["leader w m", "worktree.permissionMode"],
			["leader w a", "worktree.nextAttention"],
			["leader w j", "worktree.next"],
			["leader w k", "worktree.previous"],
			["leader x p", "panel.show.plugins"],
		] as const
	).map(([key, command]) => ({ key, command })),
];
