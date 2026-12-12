// A motorbike: Yap walks clear of the window's side, turns into one, pulls a
// wheelie and blasts back and forth over the window, hopping now and then,
// its engine roaring, smoking and backfiring with big shouts, then turns
// back.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, oneOf } from "../math.ts";
import { dust } from "../particles.ts";
import { type Antic, type AnticHost, makeRoom, passed } from "./antic.ts";
import { MOTORBIKE } from "./guises.ts";
import { BACKFIRE, VROOM } from "./noises.ts";

const SAID = [
	"Born to ride.",
	"Out of my way, panels!",
	"Need for speed.",
	"Zero to sixty in goo seconds.",
	"Highway to the danger zone!",
	"Helmets are for cowards.",
	"Speed limits are suggestions.",
];

const START = 0.5;
const WHEELIE = [0.5, 1.4] as const;
const STOP = 6.5;
const BACK = 7;
const END = 7.6;
// How fast it goes, as a pace of Yap's run, and how far from the window's
// sides it turns.
const PACE = 3;
const TURN = 30;
const WHEEL = 3.6;
// What it shouts as it pulls away, and at a backfire.
const REVS = ["BRAM BRAM!", "VROOOM!", "BRRRRRR!!!"] as const;
const BANGS = ["BANG!", "BRRRRRR!!!", "BRAAAP!", "POW!"] as const;
// Half the bike's length, to keep it inside the window.
const HALF = 13;

export const moto = (host: AnticHost): Antic => {
	const m = host.mover;
	let walked = 0;
	let t = 0;
	let direction: 1 | -1 = 1;

	const exhaust = () => host.place([-12.5, -7.4]);

	// A shout high over the bike, clear of what Yap says, one at a time.
	const shout = (texts: readonly string[]) => {
		if (host.mess.shouts.length > 0) return;
		const [x, y] = host.place([0, -16]);
		host.mess.shout(oneOf(host.random, texts), x, y - 40);
	};

	// Smoke from the exhaust, drifting back and up and spreading.
	const smoke = (amount: number) => {
		const [x, y] = exhaust();
		host.mess.puff({
			x,
			y,
			vx: -m.facing * between(host.random, 8, 20) * amount,
			vy: -between(host.random, 4, 10),
			radius: 1.5 * amount,
			grow: between(host.random, 4, 7) * amount,
			thick: Math.min(0.8, 0.3 * amount),
			life: between(host.random, 1.6, 2.6) * amount,
		});
	};

	return {
		update(dt) {
			if (t === 0) {
				walked += dt;
				const walk = makeRoom(host, HALF, walked);
				if (walk !== undefined) return walk;
				direction = m.x < host.world.width / 2 ? 1 : -1;
				host.disguise(MOTORBIKE);
				host.say(SAID);
				host.feel("angry", END);
				host.engine = 0.15;
				host.cue(VROOM);
			}
			const before = t;
			t += dt;
			host.roll += (m.vx * dt) / WHEEL;
			if (passed(before, t, START)) shout(REVS);
			if (t < START) return { input: NO_INPUT };
			if (t >= END) return undefined;
			if (t >= STOP) {
				host.lean = 0;
				host.engine = t < BACK ? 0.1 : undefined;
				if (passed(before, t, BACK)) host.disguise(undefined);
				return { input: NO_INPUT };
			}
			host.engine = clamp(0.25 + Math.abs(m.vx) / 400, 0, 1);
			host.lean =
				t < WHEELIE[1]
					? -0.4 *
						m.facing *
						Math.sin(
							Math.PI *
								clamp((t - WHEELIE[0]) / (WHEELIE[1] - WHEELIE[0]), 0, 1),
						)
					: 0;
			if (m.x < TURN && direction < 0) direction = 1;
			if (m.x > host.world.width - TURN && direction > 0) direction = -1;
			const [ex, ey] = exhaust();
			if (m.grounded && host.random() < dt * 20)
				host.particles.push(...dust(host.random, ex, ey + 3, 1));
			if (host.random() < dt * 14) smoke(1);
			if (host.random() < dt * 0.6) {
				host.cue(BACKFIRE);
				host.shake = Math.max(host.shake, 2);
				host.particles.push(...dust(host.random, ex, ey + 2, 5));
				smoke(2.2);
				shout(BANGS);
			}
			const hop = m.grounded && t > WHEELIE[1] && host.random() < dt * 0.6;
			return {
				input: {
					...NO_INPUT,
					x: direction,
					jumpPressed: hop,
					jumpHeld: hop,
				},
				pace: PACE,
			};
		},
		draw() {},
		stop() {},
	};
};
