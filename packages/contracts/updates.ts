// The app updating itself (docs/spec/12-stack-packaging.md). Electron main
// does the checking and installing, since only it can replace the app; core
// decides when to check and tells the renderer.
import * as z from "zod";

export const updateState = z.discriminatedUnion("kind", [
	// This build cannot update itself: it runs from source or in dev mode.
	z.object({ kind: z.literal("unavailable") }),
	// Nothing checked yet.
	z.object({ kind: z.literal("idle") }),
	z.object({ kind: z.literal("checking") }),
	// The newest release is the one running.
	z.object({ kind: z.literal("current") }),
	z.object({
		kind: z.literal("downloading"),
		version: z.string(),
		percent: z.number().int(),
	}),
	// Downloaded; installing it restarts the app.
	z.object({ kind: z.literal("ready"), version: z.string() }),
	// Newer than the one running, in a build that cannot replace itself, as
	// an unsigned macOS app cannot: the user downloads it from its release.
	z.object({ kind: z.literal("available"), version: z.string() }),
	// A check, download or install that failed.
	z.object({ kind: z.literal("failed"), reason: z.string() }),
]);

export const updateRequests = {
	"updates.get": {
		params: z.object({}),
		result: z.object({ state: updateState }),
	},
	// Starts a check; `updates.changed` says how it goes.
	"updates.check": { params: z.object({}), result: z.object({}) },
	// Restarts the app into the downloaded release, or opens the page of one
	// the user downloads.
	"updates.install": { params: z.object({}), result: z.object({}) },
};

export const updateEvents = {
	"updates.changed": z.object({ state: updateState }),
};

export type UpdateState = z.infer<typeof updateState>;
