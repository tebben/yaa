// A label swap: Yap leaps up to a label, rips it off, carries it over to
// another, hangs there to put it in that one's box and take that one, and
// leaps back to put it in the first one's box. Then it stands back, leaning
// back smug and snickering, until both glide home.
import { NO_INPUT } from "../controller.ts";
import { oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import {
	type AnticHost,
	type AnticStart,
	type Grip,
	passed,
	type Step,
} from "./antic.ts";
import { type Cue, tone } from "./cue.ts";
import { BOING, RIP, SNICKER, TOSS } from "./noises.ts";
import {
	byDistance,
	hangable,
	hangFrom,
	leapAt,
	leapTime,
	letGo,
	middleOf,
	onScreen,
	showAt,
} from "./toys.ts";

const SAID = {
	start: [
		"Let's refactor your UI.",
		"Hold still, I'm fixing your design.",
		"This one goes... there.",
		"Ctrl+X. Ctrl+V. Done.",
		"Your UX needed some chaos.",
		"Rename refactor. My way.",
	],
	smug: [
		"Better, right?",
		"You're welcome.",
		"Good luck finding anything now.",
		"Muscle memory? Never heard of it.",
		"That's how it was all along.",
		"Designers hate this one trick.",
		"I've improved your UX by 400 percent.",
		"Look how confused you are. Adorable.",
		"Shipped to production.",
	],
};

const SHOUTS = ["CTRL+X CTRL+V!", "SWAPPED!", "GOT YOU!"] as const;

const CROUCH = 0.3;
const TUG = 0.45;
const SMUG = 3.6;
const SNICKERS = [0.6, 1.8, 3] as const;
const BACK = 0.7;
// How far apart the two must be to make a swap worth it.
const APART = 12;

const POP: Cue = [
	tone("sine", 700, 0, 0.09, 0.12, 300),
	tone("triangle", 1400, 0.02, 0.05, 0.04),
];

// Two of a kind Yap can hang from, labels if it can: one near Yap, and
// another near that one, but clear of it.
const pickPair = (host: AnticHost, grips: readonly Grip[]) => {
	const m = host.mover;
	const all = hangable(onScreen(grips, host.world, 60), host.world);
	const labels = all.filter((grip) => grip.x2 - grip.x1 > 16);
	const pool = labels.length >= 2 ? labels : all;
	const first = byDistance(pool, [m.x, m.y]).slice(0, 4);
	if (first.length === 0) return undefined;
	const a = oneOf(host.random, first);
	const [ax, ay] = middleOf(a);
	const others = byDistance(
		pool.filter((grip) => {
			const [x, y] = middleOf(grip);
			return grip !== a && Math.hypot(x - ax, y - ay) > APART;
		}),
		[ax, ay],
	).slice(0, 3);
	if (others.length === 0) return undefined;
	return [a, oneOf(host.random, others)] as const;
};

type Phase =
	| { kind: "crouch"; t: number }
	| { kind: "leap"; t: number; from: Point; to: Grip; time: number }
	| { kind: "tug"; t: number }
	| { kind: "fall"; t: number }
	| { kind: "smug"; t: number }
	| { kind: "back"; t: number };

export const swap: AnticStart = (host, grips) => {
	const pair = pickPair(host, grips);
	if (pair === undefined) return undefined;
	const [a, b] = pair;
	const m = host.mover;
	// What Yap holds, and how many of the two are in the other's box.
	let held: Grip | undefined;
	let placed = 0;
	let putBack = false;
	let phase: Phase = { kind: "crouch", t: 0 };
	m.facing = middleOf(a)[0] < m.x ? -1 : 1;
	host.stretch(0.3);
	host.say(SAID.start);
	host.feel("happy", 4);

	const leapTo = (to: Grip) => {
		const from: Point = [m.x, m.y];
		const goal = hangFrom(to);
		m.facing = goal[0] < m.x ? -1 : m.x < goal[0] ? 1 : m.facing;
		phase = { kind: "leap", t: 0, from, to, time: leapTime(from, goal) };
		host.cue(BOING);
		host.stretch(-0.3);
	};

	// What Yap holds, over its hand, tilted as if just grabbed.
	const carry = () => {
		if (held === undefined) return;
		const [hx, hy] = host.place(host.shape.hand);
		showAt(held, [hx, hy - (held.y2 - held.y1) / 2], 0.35 * m.facing);
	};

	// Where Yap hangs now: under the first, the second with the first in
	// hand, or the first's box again.
	const hangingFrom = () => (placed === 0 && held !== undefined ? b : a);

	const giveBack = () => {
		if (putBack) return;
		putBack = true;
		a.putBack();
		b.putBack();
	};

	// Done tugging at `on`: the first comes off into Yap's hand; at the
	// second, the first goes into its box and the second comes off; back at
	// the first's box, the second goes in and Yap drops.
	const letGoOf = (on: Grip): Step => {
		if (held === undefined) {
			held = a;
			host.cue(RIP);
			host.shake = Math.max(host.shake, 2);
			host.particles.push(...dust(host.random, middleOf(a)[0], a.y2, 6));
			leapTo(b);
			return "carried";
		}
		showAt(held, middleOf(on), 0);
		placed++;
		host.cue(POP);
		host.particles.push(...dust(host.random, middleOf(on)[0], on.y2, 4));
		if (placed === 1) {
			held = b;
			host.cue(TOSS);
			leapTo(a);
			return "carried";
		}
		held = undefined;
		letGo(host);
		phase = { kind: "fall", t: 0 };
		return { input: NO_INPUT };
	};

	const steps: Record<Phase["kind"], (dt: number) => Step | undefined> = {
		crouch: () => {
			if (phase.t < CROUCH) return { input: NO_INPUT };
			host.particles.push(...dust(host.random, m.x, m.y, 5));
			leapTo(a);
			return "carried";
		},
		leap: () => {
			if (phase.kind !== "leap") return "carried";
			[m.x, m.y] = leapAt(phase.from, hangFrom(phase.to), phase.t / phase.time);
			m.grounded = false;
			carry();
			if (phase.t < phase.time) return "carried";
			phase = { kind: "tug", t: 0 };
			host.stretch(0.2);
			return "carried";
		},
		tug: () => {
			const on = hangingFrom();
			const shake = Math.abs(Math.sin(phase.t * 22)) * 1.5;
			const [x, y] = hangFrom(on);
			m.x = x;
			m.y = y + shake;
			// Back at the first's box there is nothing left to tug at.
			if (placed === 0) on.move(0, shake, Math.sin(phase.t * 30) * 0.12);
			carry();
			if (phase.t < TUG) return "carried";
			return letGoOf(on);
		},
		fall: () => {
			if (!m.grounded) return { input: NO_INPUT };
			const [ax] = middleOf(a);
			const [bx] = middleOf(b);
			m.facing = (ax + bx) / 2 < m.x ? -1 : 1;
			host.lean = -0.12 * m.facing;
			host.say(SAID.smug);
			host.feel("happy", SMUG);
			host.mess.shout(oneOf(host.random, SHOUTS), m.x, Math.max(4, m.y - 50));
			phase = { kind: "smug", t: 0 };
			return { input: NO_INPUT };
		},
		smug: (dt) => {
			for (const at of SNICKERS)
				if (passed(phase.t - dt, phase.t, at)) {
					host.cue(SNICKER);
					host.stretch(0.08);
				}
			if (phase.t < SMUG) return { input: NO_INPUT };
			host.lean = 0;
			giveBack();
			phase = { kind: "back", t: 0 };
			return { input: NO_INPUT };
		},
		back: () => (phase.t < BACK ? { input: NO_INPUT } : undefined),
	};

	return {
		update(dt) {
			phase.t += dt;
			return steps[phase.kind](dt);
		},
		draw() {},
		stop() {
			if (phase.kind === "leap" || phase.kind === "tug") letGo(host);
			host.lean = 0;
			giveBack();
		},
	};
};
