// The worktree and project switchers' rows: what waits on you first, then
// what runs, then what you visited last; and the filter over them.
export {
	filterRows,
	isWaiting,
	projectRows,
	type SwitchRow,
	type SwitchSource,
	waiting,
	waitingStates,
	worktreeRows,
} from "./lib/switcher/switch-rows.ts";
