// The overlay open over the window (docs/spec/03-plugins.md).
export { default as OverlayHost } from "./OverlayHost.svelte";
export {
	createOverlays,
	type MountedOverlay,
	type OverlaysController,
} from "./overlays.svelte.ts";
