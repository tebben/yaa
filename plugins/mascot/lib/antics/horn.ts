// An air horn: Yap creeps up with one behind its back and waits for you to
// settle down and read, then turns on the pointer and blasts it, long and
// loud, the whole window shaking; sometimes once more, short. Then it laughs.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, ease, lerp, oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import { box } from "../shapes.ts";
import { type Antic, type AnticHost, passed, type Step } from "./antic.ts";
import { type Cue, hiss, later, tone } from "./cue.ts";
import { fixed, hold } from "./items.ts";

const SAID = {
	sneak: [
		"Shh. Don't mind me.",
		"Just reading? Cool. Cool cool cool.",
		"Nothing to see here.",
		"Keep scrolling. Keep scrolling...",
		"Focus. Deep focus. Good.",
		"Totally normal thing in my hand.",
		"Thinking hard? Don't let me stop you.",
		"Don't look at the horn.",
	],
	laugh: [
		"HAHAHA! Your face!",
		"Did you spill your coffee?",
		"Wake-up call!",
		"That's for the merge conflicts.",
		"Was that loud? I can't hear anything.",
		"Concentration: deleted.",
		"Code review, but louder.",
		"Sorry, sorry. No I'm not.",
		"Your neighbours say hi.",
	],
};

// It waits for the pointer to have been still this long, as when you read,
// but no less than WAIT and no more than WAIT_MAX; then it raises the horn.
const STILL = 1.5;
const WAIT = 1;
const WAIT_MAX = 5;
const RAISE = 0.35;
// The blast, the gap before a second short one, and the laugh after.
const BLAST = 1.2;
const GAP = 0.35;
const TOOT = 0.4;
const LAUGH = 1.6;
// It creeps up to this far from the pointer, slowly.
const NEAR = 40;
const CREEP = 0.35;
const SHOUTS = ["HONK!", "BWAAAMP!", "HOOONK!", "BWAAAAA!"];

// A red can with a trumpet on top, its bell forward.
const HORN = fixed([
	{ material: "red", points: box(-1.4, -1, 1.4, 3.6) },
	{ material: "metal", points: box(-1.4, -2, 1.4, -1) },
	{
		material: "plastic",
		points: [
			[0.6, -2.2],
			[3, -2.2],
			[6, -3.8],
			[6, 0.4],
			[3, -1.2],
			[0.6, -1.2],
		],
	},
]);
// Where its bell is, from the horn's middle.
const BELL: Point = [6, -1.7];

// Three detuned pulse voices a little out of tune with each other and noise
// through them: the cheap horn's chord, sagging as the can empties.
const blast = (length: number): Cue => [
	tone("pulse", 311, 0, length, 0.07, 296),
	tone("pulse25", 370, 0, length, 0.065, 351),
	tone("pulse", 466, 0, length, 0.055, 447),
	hiss(0, length, 0.04, "bandpass", 1400, 1000),
];

const HA: Cue = [620, 560, 640, 540, 660, 520].map((note, k) =>
	tone("pulse25", note, k * 0.13, 0.08, 0.05),
);

export const horn = (host: AnticHost): Antic => {
	const m = host.mover;
	const twice = host.random() < 0.55;
	let t = 0;
	// When the horn went up, once it has.
	let raised: number | undefined;
	host.say(SAID.sneak);

	const angle = () => {
		const pointer = host.pointer;
		if (pointer === undefined) return -0.25;
		const [hx, hy] = host.place(host.shape.hand);
		return clamp(
			Math.atan2(pointer[1] - hy, (pointer[0] - hx) * m.facing),
			-1.2,
			0.4,
		);
	};
	const lift = () =>
		raised === undefined ? 0 : ease(clamp((t - raised) / RAISE, 0, 1));
	const at = (): Point => {
		const [x, y] = host.shape.hand;
		const k = lift();
		return [lerp(x - 1, x + 1, k), lerp(y + 1, y - 4, k)];
	};
	// The horn's bell, in the world.
	const bell = (): Point => {
		const a = lift() * angle();
		const [x, y] = at();
		return host.place([
			x + BELL[0] * Math.cos(a) - BELL[1] * Math.sin(a),
			y + BELL[0] * Math.sin(a) + BELL[1] * Math.cos(a),
		]);
	};

	const honk = (length: number, hard: boolean) => {
		host.cue(blast(length));
		const [x, y] = bell();
		const [, top] = host.place([0, -16]);
		host.mess.shout(hard ? oneOf(host.random, SHOUTS) : "HONK!", x, top - 30);
		host.shake = Math.max(host.shake, hard ? 7 : 4);
		host.flash = Math.max(host.flash, hard ? 0.3 : 0.15);
		host.stretch(hard ? 0.32 : 0.18);
		host.feel("angry", length + 0.4);
		// The blast clears what lies in front of it.
		host.mess.blow(x, y, m.facing, 90, 320);
		host.particles.push(...dust(host.random, x, y, 6));
	};

	// Waits, creeping up on the pointer, until you look settled.
	const sneak = (before: number): Step => {
		const settled = host.pointerStill > STILL && t > WAIT;
		if (settled || t > WAIT_MAX) {
			raised = t;
			const pointer = host.pointer;
			if (pointer !== undefined) m.facing = pointer[0] < m.x ? -1 : 1;
			return { input: NO_INPUT };
		}
		// On tiptoe: a little up every so often.
		if (Math.floor(t / 0.4) !== Math.floor(before / 0.4)) host.stretch(-0.05);
		const pointer = host.pointer;
		if (pointer === undefined || Math.abs(pointer[0] - m.x) < NEAR)
			return { input: NO_INPUT };
		return {
			input: { ...NO_INPUT, x: pointer[0] < m.x ? -1 : 1 },
			pace: CREEP,
		};
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			if (raised === undefined) return sneak(before);
			const since = t - raised;
			const was = before - raised;
			const crossed = (s: number) => passed(was, since, s);
			const toot = RAISE + BLAST + GAP;
			const done = twice ? toot + TOOT : RAISE + BLAST;
			if (crossed(RAISE)) honk(BLAST, true);
			if (twice && crossed(toot)) honk(TOOT, false);
			const blowing =
				(since > RAISE && since < RAISE + BLAST) ||
				(twice && since > toot && since < toot + TOOT);
			// The recoil pushes Yap back, and it shudders while it blows.
			host.lean = blowing
				? -m.facing * between(host.random, 0.1, 0.2)
				: -m.facing * 0.1 * lift();
			if (blowing) host.shake = Math.max(host.shake, 3);
			if (crossed(done + 0.1)) {
				host.cue(HA);
				host.cue(later(0.8, HA));
				host.say(SAID.laugh);
				host.feel("happy", LAUGH);
			}
			if (since > done + 0.1) host.lean = 0;
			return since < done + LAUGH ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			hold(draw, HORN, at(), lift() * angle());
		},
		stop() {
			host.mess.toss(HORN, host.place(at()), 0, -40, 6);
		},
	};
};
