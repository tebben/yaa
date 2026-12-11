// What Yap says.
import type { FormId } from "./forms.ts";

export const LINES = {
	hello: ["Hi.", "Yap reporting.", "Did someone say yap?", "I'm back."],
	picked: ["Hey.", "Careful.", "Not the curl."],
	landedHard: ["Ow.", "Rude.", "…again?"],
	splat: ["Splat.", "Who put a wall there?", "I'm fine."],
	bonk: ["Bonk."],
	control: [
		"You drive.",
		"Arrows or WASD. Space jumps, Shift dashes.",
		"Let's go.",
	],
	release: ["Freedom.", "My turn again.", "Thanks for the ride."],
} as const;

export const TRANSFORMED: Readonly<Record<FormId, string>> = {
	drop: "Back to goo.",
	dino: "RAWR.",
	viking: "To Valhalla!",
};
