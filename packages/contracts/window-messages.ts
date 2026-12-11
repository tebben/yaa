// What the preload passes between the page and main. It uses zod/mini, since
// the preload is parsed on every page load and needs none of Zod's builder.
import * as z from "zod/mini";

// Between the page and its preload, over window.postMessage. The page asks
// once per load; the preload answers with a port, and again with a new port
// whenever the core restarts.
export const connectCoreMessage = z.object({
	kind: z.literal("yaa:connect-core"),
});
export const corePortMessage = z.object({ kind: z.literal("yaa:core-port") });

// A frame, such as an artifact's page, gets the keys typed in it, and its
// parent page never sees them. Main takes these keys from a focused frame
// and hands them to the page (docs/spec/01-ui-layout-theming.md,
// Pages in frames): the keys in keybindings.json form, or every key while
// `all` holds.
export const frameKeysMessage = z.object({
	kind: z.literal("yaa:frame-keys"),
	keys: z.array(z.string()),
	all: z.boolean(),
});
// A key main took from a focused frame, as the page's KeyboardEvent has it.
export const frameKeyMessage = z.object({
	kind: z.literal("yaa:frame-key"),
	key: z.string(),
	code: z.string(),
	ctrlKey: z.boolean(),
	shiftKey: z.boolean(),
	altKey: z.boolean(),
	metaKey: z.boolean(),
	repeat: z.boolean(),
});
// How the page asks main to scroll the focused frame, which it cannot reach.
export const frameScrollAction = z.enum([
	"next",
	"previous",
	"first",
	"last",
	"halfPageDown",
	"halfPageUp",
]);
export const scrollFrameMessage = z.object({
	kind: z.literal("yaa:scroll-frame"),
	action: frameScrollAction,
});

// The theme's scrollbar colour, which main gives artifact pages in frames
// (docs/spec/01-ui-layout-theming.md, Pages in frames). The page sends it at
// start and whenever the theme changes.
export const frameStyleMessage = z.object({
	kind: z.literal("yaa:frame-style"),
	scrollbar: z.string(),
});

// IPC channels between the preload and main.
export const ipcChannels = {
	connectCore: "core:connect",
	corePort: "core:port",
	frameKeys: "frame:keys",
	frameKey: "frame:key",
	scrollFrame: "frame:scroll",
	frameStyle: "frame:style",
} as const;

export type ConnectCoreMessage = z.infer<typeof connectCoreMessage>;
export type CorePortMessage = z.infer<typeof corePortMessage>;
export type FrameKeysMessage = z.infer<typeof frameKeysMessage>;
export type FrameKeyMessage = z.infer<typeof frameKeyMessage>;
export type FrameScrollAction = z.infer<typeof frameScrollAction>;
export type ScrollFrameMessage = z.infer<typeof scrollFrameMessage>;
export type FrameStyleMessage = z.infer<typeof frameStyleMessage>;
