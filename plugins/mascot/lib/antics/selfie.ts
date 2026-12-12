// A selfie: Yap turns its back on your code, holds a phone up at arm's
// length and strikes a pose a shot, the whole window flashing white with
// each, then looks at the phone and posts it.
import { NO_INPUT } from "../controller.ts";
import { clamp, ease, lerp, oneOf, type Point } from "../math.ts";
import { box, capsule, ellipse } from "../shapes.ts";
import { type Antic, type AnticHost, makeRoom, passed } from "./antic.ts";
import { type Cue, hiss, later, tone } from "./cue.ts";
import { fixed, hold } from "./items.ts";

const SAID = {
	start: [
		"Hold on. Content time.",
		"One sec, the light is perfect.",
		"Don't mind me, building my brand.",
		"Your code makes a great ugly backdrop.",
		"My followers need me.",
		"Influencer mode: on.",
		"Say 'merge conflict'!",
		"Get my good side. All my sides.",
	],
	post: [
		"Posting this.",
		"#blessed #coding",
		"Filter: 'Production is down'.",
		"Caption: 'me carrying this repo'.",
		"#NoBugs (lie) #10x",
		"Tagging your boss.",
		"Cropped you out. And your code.",
		"#DevLife #DontHireThisGuy",
		"Geotag: your technical debt.",
	],
	likes: [
		"400 likes already. You have zero commits.",
		"Ding! Someone loved it. Not your code though.",
		"Viral. Unlike your side project.",
		"Your boss liked it. Get back to work.",
		"Top comment: 'who wrote that code behind you lol'.",
		"More engagement than your README.",
	],
};

// When the phone comes up, the shots, how long before one Yap poses, and
// what then: it looks at the phone, posts, a ding, done.
const RAISE = [0.4, 0.9] as const;
const FIRST = 1.3;
const APART = 0.9;
const POSE = 0.35;
const FLASH = 0.8;
const LOOK = 0.5;
const DING_AFTER = 1.4;
const END_AFTER = 2.9;
// How far Yap walks from the window's side first, so the phone held out
// towards it stays in the window.
const ROOM = 22;

// How Yap stands for a shot: a lean back or forward, squashed or stretched
// tall, with a peace sign, a duck face, or both.
type Pose = {
	readonly lean: number;
	readonly stretch: number;
	readonly peace: boolean;
	readonly pout: boolean;
};

const POSES: readonly Pose[] = [
	{ lean: 0.14, stretch: -0.12, peace: false, pout: true },
	{ lean: -0.12, stretch: 0, peace: true, pout: false },
	{ lean: 0, stretch: 0.2, peace: true, pout: true },
	{ lean: 0.28, stretch: -0.18, peace: false, pout: false },
	{ lean: -0.22, stretch: -0.1, peace: true, pout: false },
];

// A phone seen at a slant, its screen lit.
const PHONE = fixed([
	{ material: "plastic", points: box(-1.8, -3, 1.8, 3) },
	{ material: "blue", points: box(-1.3, -2.4, 1.3, 2.2) },
]);

const SHUTTER: Cue = [
	hiss(0, 0.04, 0.1, "highpass", 5000),
	tone("pulse12", 1600, 0, 0.03, 0.04),
	hiss(0.07, 0.06, 0.08, "bandpass", 2600),
];

const DING: Cue = [
	tone("triangle", 1568, 0, 0.25, 0.08),
	tone("triangle", 2093, 0.12, 0.4, 0.08),
];

export const selfie = (host: AnticHost): Antic => {
	const m = host.mover;
	const shots = host.random() < 0.5 ? 3 : 4;
	const last = FIRST + (shots - 1) * APART;
	const look = last + LOOK;
	let walked = 0;
	let t = 0;
	let pose: Pose | undefined;
	let held = true;

	// Up at arm's length for the shots, then down near the face to look.
	const at = (): Point => {
		const { hand, mouth } = host.shape;
		const up: Point = [hand[0] + 3, mouth[1] - 9];
		const reading: Point = [mouth[0] + 4, mouth[1] - 3];
		const k = ease(clamp((t - RAISE[0]) / (RAISE[1] - RAISE[0]), 0, 1));
		const down = ease(clamp((t - last - 0.2) / (LOOK - 0.2), 0, 1));
		const [x, y] = [lerp(hand[0], up[0], k), lerp(hand[1], up[1], k)];
		return [lerp(x, reading[0], down), lerp(y, reading[1], down)];
	};

	const strike = (next: Pose) => {
		pose = next;
		host.lean = next.lean * m.facing;
		host.stretch(next.stretch);
	};

	const shoot = () => {
		host.cue(SHUTTER);
		host.flash = Math.max(host.flash, FLASH);
	};

	return {
		update(dt) {
			if (t === 0) {
				walked += dt;
				const walk = makeRoom(host, ROOM, walked);
				if (walk !== undefined) return walk;
				// Its back to the window's middle, where your code is.
				m.facing = m.x < host.world.width / 2 ? -1 : 1;
				host.say(SAID.start);
				host.feel("happy", look + END_AFTER);
			}
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			for (let k = 0; k < shots; k++) {
				const shot = FIRST + k * APART;
				if (crossed(shot - POSE))
					strike(
						oneOf(
							host.random,
							POSES.filter((p) => p !== pose),
						),
					);
				if (crossed(shot)) shoot();
			}
			if (crossed(look)) {
				pose = undefined;
				host.lean = 0;
				host.say(SAID.post);
			}
			if (crossed(look + DING_AFTER)) {
				host.cue(DING);
				host.cue(later(0.5, DING));
				host.say(SAID.likes);
				host.stretch(-0.15);
			}
			if (crossed(look + END_AFTER)) held = false;
			return held ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (!held) return;
			const phone = at();
			// Tilted back towards Yap, as held for a selfie.
			hold(draw, PHONE, phone, -0.3);
			const { mouth } = host.shape;
			if (pose?.pout)
				draw.poly("pink", ellipse([mouth[0] + 1, mouth[1]], 1.3, 0.9), mouth);
			if (pose?.peace) {
				// Two fingers up from a fist beside the face.
				const fist: Point = [mouth[0] - 1, mouth[1] - 5];
				draw.poly("limb", ellipse(fist, 1.1, 1.1), fist);
				draw.poly(
					"limb",
					capsule(fist, [fist[0] - 1.4, fist[1] - 3.4], 0.5),
					fist,
				);
				draw.poly(
					"limb",
					capsule(fist, [fist[0] + 1.2, fist[1] - 3.4], 0.5),
					fist,
				);
			}
			// The phone's own flash, for a moment a shot.
			if (host.flash > FLASH * 0.6)
				draw.poly(
					"tip",
					box(phone[0] - 0.6, phone[1] - 4, phone[0] + 0.6, phone[1] - 3),
					phone,
				);
		},
		stop() {
			if (!held) return;
			held = false;
			host.mess.toss(PHONE, host.place(at()), 0, -40, 6);
		},
	};
};
