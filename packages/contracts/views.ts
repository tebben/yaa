import * as z from "zod";

// One of a project's views: a named grid of panels
// (docs/spec/01-ui-layout-theming.md). `layout` is the renderer's serialized
// dock, stored as opaque text and checked before it is restored; null means
// the view shows its preset's panels, or none without a preset.
export const view = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
	preset: z.string().nullable(),
	layout: z.string().nullable(),
});

// A project's views in order, and by worktree id the view each last showed.
// Both are empty before the renderer first saves them.
export const projectViews = z.object({
	views: z.array(view),
	active: z.record(z.string(), z.string()),
});

export type View = z.infer<typeof view>;
export type ProjectViews = z.infer<typeof projectViews>;
