// A roast: Yap turns to the pointer, stands still and makes fun of you long
// enough to read, then snickers.
import { NO_INPUT } from "../controller.ts";
import { ROASTS } from "../lines.ts";
import { clamp } from "../math.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { SNICKER } from "./noises.ts";

// How long a roast stays up, longer than other lines so it can be read
// whole: typed out, then time to read it.
export const roastTime = (text: string) =>
	clamp(1.4 + text.length * 0.09, 2.6, 9);

export const roast = (host: AnticHost): Antic => {
	const m = host.mover;
	if (host.pointer !== undefined) m.facing = host.pointer[0] < m.x ? -1 : 1;
	const line = ROASTS[Math.floor(host.random() * ROASTS.length)] ?? "";
	const lasting = roastTime(line);
	host.say([line], lasting);
	host.feel("angry", lasting);
	let t = 0;
	return {
		update(dt) {
			const before = t;
			t += dt;
			if (passed(before, t, lasting - 0.6)) {
				host.cue(SNICKER);
				host.feel("happy", 1);
			}
			return t < lasting ? { input: NO_INPUT } : undefined;
		},
		draw() {},
		stop() {},
	};
};
