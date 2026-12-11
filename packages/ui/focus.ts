// Keyboard focus helpers shared by the shell's regions and the dock grid.
export {
	type NavAction,
	navColumn,
	navigateContainer,
	navPrimary,
	navRow,
	navScroll,
} from "./lib/focus/container-nav.ts";
export {
	closestFocusable,
	createFocusMemory,
	type FocusMemory,
	focusableItems,
	focusTargetOf,
} from "./lib/focus/focus-memory.ts";
export { focusStayed } from "./lib/focus/focus-stayed.ts";
export {
	groupRows,
	jumpEdge,
	type NavNode,
	type NavRect,
	type NavRow,
	stepHalfPage,
	stepHorizontal,
	stepVertical,
} from "./lib/focus/spatial-nav.ts";
export {
	arrive,
	editField,
	focusFrame,
	isCheckable,
	isParked,
	isSlider,
	isTextEntry,
	isTextField,
	PARKABLE_CONTENT,
	park,
	unpark,
	watchParked,
} from "./lib/focus/text-field.ts";
