// Yap's engine without the page: how it moves and decides, its goo and its
// face, its antics, and the games' layouts and boards.
export type { Grip } from "./lib/antics/antic.ts";
export { ANTICS, type AnticKind, pickAntic } from "./lib/antics/antics.ts";
export { pickGrip } from "./lib/antics/grab.ts";
export { CRUSHED_CAN } from "./lib/antics/items.ts";
export { LITTER_TIME, Mess } from "./lib/antics/mess.ts";
export { ACTIVITIES, type Plan, resting, think } from "./lib/brain.ts";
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
export { decorate, growth, hop } from "./lib/decor.ts";
export { eyePlaces } from "./lib/eyes.ts";
export { FORMS } from "./lib/forms.ts";
export {
	bottomOf,
	dig,
	digger,
	type Rock,
	START_Y,
	type Thing,
} from "./lib/games/drip-map.ts";
export {
	type ArenaKeyEvent,
	type MenuAction,
	type MenuScreen,
	menuAction,
	menuRepeats,
} from "./lib/games/menu-keys.ts";
export {
	addRun,
	ago,
	BOARD_SIZE,
	board,
	type Entry,
	readBoards,
} from "./lib/games/scores.ts";
export {
	type Builder,
	build,
	builder,
	GROUND,
	type Ledge,
	level,
	type Piece,
	topOf,
} from "./lib/games/tower-map.ts";
export { keyDown, keyUp, pad, take } from "./lib/keys.ts";
export { pop, settle, skin } from "./lib/skin.ts";
export type { World } from "./lib/world.ts";
export { Yap } from "./lib/yap.ts";
