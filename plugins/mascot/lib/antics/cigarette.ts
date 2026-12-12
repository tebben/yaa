// A cigarette: Yap lights one with a lighter, takes a few drags, blows smoke
// that drifts out over the window, and flicks the butt away. Its glow turns
// the ember's orange meanwhile.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, type Point } from "../math.ts";
import { box, ellipse } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { BUTT, CIGARETTE, emberAt, hold, LIGHTER, UNLIT } from "./items.ts";
import { FLICK as FLICK_SOUND, PUFF, STRIKE } from "./noises.ts";

const SAID = {
	smoke: [
		"Smoke break.",
		"Don't tell my mom.",
		"Build's running anyway.",
		"One quick one.",
		"Waiting on CI. Again.",
		"Stress relief.",
		"This codebase drove me to it.",
		"Five minutes. Tops.",
	],
	exhale: [
		"Ahh.",
		"That's the stuff.",
		"Much better.",
		"Now I can face your code.",
		"Zen.",
		"Fog of war.",
	],
};

const LIGHTING = [0.3, 1.3] as const;
const LIT = 1;
const DRAGS = [1.8, 3.8, 5.8] as const;
const DRAG = 0.6;
const FLICK = 7.4;
const END = 8;

export const cigarette = (host: AnticHost): Antic => {
	let t = 0;
	let smoking = true;
	host.say(SAID.smoke);
	host.feel("working", END);

	// The cigarette sticks out of the mouth, its middle a little ahead.
	const middle = (): Point => {
		const [x, y] = host.shape.mouth;
		return [x + 2, y];
	};
	const left = () => 1 - clamp((t - LIT) / (FLICK - LIT), 0, 1);
	const ember = (): Point => {
		const [x, y] = middle();
		return host.place([x + emberAt(left()) + 0.45, y]);
	};

	// Smoke from the mouth: a few small puffs, and a cloud that drifts out
	// and spreads thin over the window.
	const exhale = () => {
		const m = host.mover;
		const [x, y] = host.place(host.shape.mouth);
		for (let k = 0; k < 6; k++) {
			host.mess.puff({
				x,
				y,
				vx: m.facing * between(host.random, 14, 34),
				vy: -between(host.random, 4, 14),
				radius: 2,
				grow: between(host.random, 4, 8),
				thick: 0.65,
				life: between(host.random, 1.4, 2.4),
			});
		}
		for (let k = 0; k < 2; k++) {
			host.mess.puff({
				x,
				y: y - 4 - k * 6,
				vx: m.facing * between(host.random, 16, 36),
				vy: -between(host.random, 3, 9),
				radius: 7,
				grow: between(host.random, 9, 14),
				thick: 0.24,
				life: between(host.random, 7, 10),
			});
		}
		host.cue(PUFF);
		host.stretch(-0.06);
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			if (crossed(LIGHTING[0] + 0.2) || crossed(LIGHTING[0] + 0.6))
				host.cue(STRIKE);
			for (const drag of DRAGS) {
				if (crossed(drag)) host.stretch(0.05);
				if (crossed(drag + DRAG + 0.2)) exhale();
			}
			if (crossed(DRAGS[1] + DRAG + 0.6)) host.say(SAID.exhale);
			// A wisp off the ember now and then.
			if (smoking && t > LIT && host.random() < dt * 3) {
				const [x, y] = ember();
				host.mess.puff({
					x,
					y: y - 1,
					vx: between(host.random, -3, 3),
					vy: -between(host.random, 8, 14),
					radius: 0.8,
					grow: 2.4,
					thick: 0.35,
					life: 1.4,
				});
			}
			if (crossed(FLICK)) {
				smoking = false;
				const m = host.mover;
				host.mess.toss(BUTT, ember(), m.facing * 90, -150, m.facing * 14);
				host.cue(FLICK_SOUND);
			}
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (!smoking) return;
			const [x, y] = middle();
			if (t < LIT) hold(draw, UNLIT, middle(), 0);
			else hold(draw, CIGARETTE, middle(), 0, left());
			// A drag makes the ember flare.
			if (t > LIT && DRAGS.some((drag) => t > drag && t < drag + DRAG)) {
				const end = x + emberAt(left()) + 0.45;
				draw.poly("tip", ellipse([end, y], 1.1, 1.1), [x, y]);
			}
			if (t > LIGHTING[0] && t < LIGHTING[1]) {
				// Held under the end, its flame flickering once it catches.
				const end = x + emberAt(1);
				const lighter: Point = [end, y + 3];
				hold(draw, LIGHTER, lighter, 0);
				if (t > LIGHTING[0] + 0.5) {
					const flicker = Math.floor(t * 14) % 2 === 0 ? 0.6 : 0;
					draw.poly(
						"tip",
						box(end - 0.6, y + 0.6 - flicker, end + 0.6, y + 1.6),
						lighter,
					);
				}
			}
		},
		stop() {
			if (!smoking) return;
			smoking = false;
			host.mess.toss(BUTT, ember(), 0, -40, 6);
		},
	};
};
