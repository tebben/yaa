// The worktree and project overview switchers' rows: the active row pinned
// first, then what waits on you, what runs, and what you visited last; plus
// numbering, focus, dismissal and filtering.
export {
	canDismissRow,
	filterRows,
	initialSelection,
	NUMBERED,
	projectRows,
	rowKey,
	type SwitchRow,
	type SwitchSource,
	worktreeRows,
} from "./lib/switcher/switch-rows.ts";
