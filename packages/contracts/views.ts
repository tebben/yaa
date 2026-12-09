import * as z from "zod";

const side = z.enum(["left", "right", "above", "below"]);

// Where a panel was when its view closed it, to open it there again
// (docs/spec/01-ui-layout-theming.md): the tabs it shared, else the panels
// it sat beside, else the edge of the grid it touched, and how big it was.
export const placement = z.object({
	tabbed: z
		.object({ with: z.array(z.string()).min(1), index: z.number() })
		.exactOptional(),
	beside: z.object({ kinds: z.array(z.string()).min(1), side }).exactOptional(),
	edge: side.exactOptional(),
	width: z.number(),
	height: z.number(),
});

// One of a project's views: a named grid of panels
// (docs/spec/01-ui-layout-theming.md). `layout` is the renderer's serialized
// dock, stored as opaque text and checked before it is restored; null means
// the view shows its preset's panels, or none without a preset.
export const view = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
	preset: z.string().nullable(),
	layout: z.string().nullable(),
	// By panel kind, for the panels the view has closed.
	placements: z.record(z.string(), placement).exactOptional(),
});

// A project's views in order, and by worktree id the view each last showed.
// Both are empty before the renderer first saves them.
export const projectViews = z.object({
	views: z.array(view),
	active: z.record(z.string(), z.string()),
});

export type Placement = z.infer<typeof placement>;
export type View = z.infer<typeof view>;
export type ProjectViews = z.infer<typeof projectViews>;
