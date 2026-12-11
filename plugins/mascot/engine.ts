// Yap's engine without the page: how it moves, its goo and its face.
export {
	HALF_WIDTH,
	type Input,
	type MoveEvent,
	type Mover,
	mover,
	NO_INPUT,
	step,
	TUNE,
} from "./lib/controller.ts";
export { eyePlaces } from "./lib/eyes.ts";
export { FORMS } from "./lib/forms.ts";
export { keyDown, keyUp, pad, take } from "./lib/keys.ts";
export { pop, settle, skin } from "./lib/skin.ts";
export type { World } from "./lib/world.ts";
