// The scenes open over the window (docs/decisions/0123-yap-and-scenes.md).
export { default as SceneHost } from "./SceneHost.svelte";
export {
	createScenes,
	type MountedScene,
	type ScenesController,
} from "./scenes.svelte.ts";
export { watchSurfaces } from "./surfaces.svelte.ts";
