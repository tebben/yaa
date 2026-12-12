// The dock grid: dockview-core behind a Svelte adapter
// (docs/decisions/0016-dock-grid-dockview.md). An entry of its own, so the
// ui entry that plugins share stays free of dockview: plugins contribute
// panel kinds, never the grid.
export { default as Dock } from "./lib/dock/Dock.svelte";
export {
	createDock,
	type DockController,
	type DockDirection,
	type DockGroup,
	type DockOptions,
	type DockView,
	type PanelFrame,
	type PanelKind,
	type PanelProps,
} from "./lib/dock/dock.svelte.ts";
export {
	columnsLayout,
	type DockColumn,
	layoutKinds,
	parseDockLayout,
} from "./lib/dock/dock-layout.ts";
export {
	distributeSizes,
	type FoldGrid,
	type FoldGridNode,
	groupSizeIn,
	restoreFoldedGrid,
	type VerticalFoldSlot,
	type VerticalSibling,
	verticalFoldSlots,
	verticalSiblingsOf,
} from "./lib/dock/folded-layout.ts";
export {
	type GroupBox,
	type Move,
	type Position,
	planMove,
} from "./lib/dock/move-plan.ts";
export { type Box, neighbour } from "./lib/dock/neighbour.ts";
export {
	capturePlacement,
	type Reopening,
	reopening,
} from "./lib/dock/placement.ts";
