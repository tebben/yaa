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
		"Down in the air slams. E is my special.",
		"1, 2, 3 change me.",
		"Let's go.",
	],
	release: ["Freedom.", "My turn again.", "Thanks for the ride."],
	roar: ["RAWRR!", "ROAR.", "rawr? RAWR!"],
	sleep: ["Zz…", "Five more minutes."],
	woke: ["Huh? I'm up.", "Wasn't sleeping."],
	fainted: ["x_x", "Too much goo.", "I need a minute."],
	reformed: ["I'm back.", "Reformed.", "Good as goo."],
	caught: ["Got it.", "Easy.", "Still got it."],
	missed: ["Ow.", "Missed.", "Helmet saved me."],
	headCatch: ["Ow.", "Caught it. With my head."],
	chased: ["Got it!", "…whose tail is that?", "Almost."],
	splash: ["Splash time.", "Incoming!"],
} as const;

export const TRANSFORMED: Readonly<Record<FormId, string>> = {
	drop: "Back to goo.",
	dino: "RAWR.",
	viking: "To Valhalla!",
};
