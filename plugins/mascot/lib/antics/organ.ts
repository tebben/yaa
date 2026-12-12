// A Dutch street organ: Yap walks clear of the window's side and turns into
// one, bigger than itself, cranks it and plays a fast waltz for a few
// seconds, bobbing on the beat with notes rising from its pipes and big
// shouts over it, then turns back.
import { NO_INPUT } from "../controller.ts";
import { LINES } from "../lines.ts";
import { between, oneOf } from "../math.ts";
import { type Antic, type AnticHost, makeRoom, passed } from "./antic.ts";
import { STREET_ORGAN } from "./guises.ts";

// Half the organ's width with its crank, to keep it inside the window.
const HALF = 16;
const PLAY = 0.5;
// The waltz's length and its beat, as the sound plays it.
export const WALTZ_BEATS = 24;
export const WALTZ_BEAT = 60 / 216;
const STOP = PLAY + WALTZ_BEATS * WALTZ_BEAT;
const END = STOP + 0.9;
// The beats it shouts on, which the sound toots a whistle on, how far over
// the organ, and what.
export const WALTZ_TOOTS: readonly number[] = [3, 11, 19];
const SHOUT_RISE = 40;
const SHOUTS = [
	"OOM-PA-PA!",
	"TOOT TOOT!",
	"LA LA LAAA!",
	"ONE MORE TIME!",
	"DANCE!",
] as const;

export const organ = (host: AnticHost): Antic => {
	let walked = 0;
	let t = 0;

	return {
		update(dt) {
			if (t === 0) {
				walked += dt;
				const walk = makeRoom(host, HALF, walked);
				if (walk !== undefined) return walk;
				host.disguise(STREET_ORGAN);
				host.feel("happy", END);
			}
			const before = t;
			t += dt;
			if (passed(before, t, PLAY)) {
				host.say(LINES.organ);
				host.cue("organ");
			}
			if (t > PLAY && t < STOP) {
				host.roll += dt * 7;
				const beat = Math.floor((t - PLAY) / WALTZ_BEAT);
				if (beat !== Math.floor((before - PLAY) / WALTZ_BEAT)) {
					// Oom on the bar, pa-pa after.
					host.stretch(beat % 3 === 0 ? 0.07 : 0.03);
					const [x, y] = host.place([between(host.random, -9, 9), -20]);
					if (beat % 2 === 0) host.mess.note(x, y, host.random);
					if (WALTZ_TOOTS.includes(beat)) {
						// High over the organ, clear of what Yap says.
						const [sx, sy] = host.place([0, -34]);
						host.mess.shout(oneOf(host.random, SHOUTS), sx, sy - SHOUT_RISE);
					}
				}
			}
			if (passed(before, t, STOP)) host.disguise(undefined);
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw() {},
		stop() {},
	};
};
