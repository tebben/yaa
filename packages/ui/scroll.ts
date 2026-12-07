// Virtual lists and their scrolling helpers, such as for a transcript, a log
// or a file tree.
export {
	type FocusShownOptions,
	focusShown,
} from "./lib/scroll/focus-shown.ts";
export { followEnd, type ScrollList } from "./lib/scroll/follow-end.svelte.ts";
export { default as VirtualRows } from "./lib/scroll/VirtualRows.svelte";
export type {
	VirtualRowsAlign,
	VirtualRowsHandle,
} from "./lib/scroll/virtual-rows.ts";
