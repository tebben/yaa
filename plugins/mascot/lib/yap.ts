// Yap: the controller moves it, and everything else here is how it looks
// doing so: squash and stretch, the goo, the face, a transformation's flow,
// being picked up and thrown, splatting, slams, its idle animations and
// special moves, its hearts, and in asshole mode its antics and the mess they
// leave. Units are art pixels.
import type { Antic, AnticHost, Mischief, Step } from "./antics/antic.ts";
import {
	type AnticKind,
	anticGap,
	FIRST_ANTIC,
	pickAntic,
	startAntic,
} from "./antics/antics.ts";
import type { Cue } from "./antics/cue.ts";
import { Mess } from "./antics/mess.ts";
import { CHARGE, CLINK, CLONK, CRACK, OUCH, SPLAT } from "./antics/noises.ts";
import {
	ACTIVITIES,
	type Activity,
	type Plan,
	resting,
	think,
} from "./brain.ts";
import {
	bounce,
	brake,
	HALF_WIDTH,
	type Input,
	keepInside,
	type MoveEvent,
	type Mover,
	mover,
	NO_INPUT,
	pressedSince,
	SQUEEZED,
	step,
} from "./controller.ts";
import { type EyeLook, eyePlaces, eyeRows, type Mood } from "./eyes.ts";
import {
	AXE,
	AXE_CENTRE,
	AXE_EDGE,
	type Draw,
	axe as drawAxe,
	FORMS,
	type Form,
	type FormId,
	HOME_FORM,
	type Material,
} from "./forms.ts";
import { LINES } from "./lines.ts";
import {
	approach,
	between,
	clamp,
	ease,
	item,
	lerp,
	oneOf,
	type Point,
	type Random,
	TAU,
} from "./math.ts";
import {
	ACT_LENGTH,
	type Act,
	type ActKind,
	CHARGE_TIME,
	CHARGE_WIND,
	COOLDOWN,
	CURL_LENGTH,
	CURL_ROOT,
	CURL_TIP,
	DASH_FREEZE,
	ECHO_GAP,
	ECHO_LIFE,
	FAINT_TIME,
	FIDGETS,
	GHOST_LIFE,
	type Ghost,
	GUARD,
	HITSTOP,
	KNOCK,
	LASH_CRACK,
	LASH_HITS,
	LASH_TIME,
	lashAngle,
	lashLean,
	MAX_HEARTS,
	RING_LIFE,
	type Ring,
	type Strike,
	SWAY_SNAP,
	swayAngle,
	type ThrownAxe,
	WIND_UP,
} from "./moves.ts";
import { advance, drops, dust, type Particle } from "./particles.ts";
import type { Polygon, Sprite } from "./raster.ts";
import { capsule, ellipse } from "./shapes.ts";
import {
	lag,
	offsetAt,
	pop,
	reweigh,
	type Skin,
	settle,
	skin,
} from "./skin.ts";
import { surfaceBelow, type World } from "./world.ts";

export type YapState = "normal" | "held" | "thrown" | "stuck";

const MORPH_TIME = 0.42;
const THROW_LIMIT = 600;
// Thrown faster than this, Yap shouts about it.
const THROWN = 250;
// How long Yap rests before an antic, once done with what it was doing, and
// after one, before it does the next thing.
const BEFORE_ANTIC = [0.5, 0.9] as const;
const AFTER_ANTIC = [0.8, 1.6] as const;
// How much faster than its run the dino charges.
const CHARGE_PACE = 2.5;
// How long the thrown axe sticks before it flies back, and how fast it comes.
const AXE_STUCK = 0.2;
const AXE_BACK = 440;
// Reading the chat: how long a page takes, and its lines.
const READ_PAGE = 5;
const READ_LINES = 9;
// The scarf's tail: how many links, and how far apart.
const ROPE_LINKS = 11;
const ROPE_GAP = 1.25;

type Link = { x: number; y: number; px: number; py: number };

type Morph = {
	from: readonly Point[];
	to: readonly Point[];
	t: number;
	was: Form;
};

type Held = {
	// Where the pointer is, and Yap's feet from it.
	x: number;
	y: number;
	dx: number;
	dy: number;
	history: { x: number; y: number; time: number }[];
};

export type Bubble = { text: string; from: number; until: number };

// The thrown axe in the world, spinning about its middle, its edge aglow.
const thrown = (a: ThrownAxe): Polygon[] => {
	const c = Math.cos(a.angle * a.dir);
	const s = Math.sin(a.angle * a.dir);
	const place = ([x, y]: Point): Point => {
		const dx = (x - AXE_CENTRE[0]) * a.dir;
		const dy = y - AXE_CENTRE[1];
		return [a.x + dx * c - dy * s, a.y + dx * s + dy * c];
	};
	return [
		...AXE.map(({ material, points }) => ({
			material,
			points: points.map(place),
		})),
		{ material: "band", points: capsule(...AXE_EDGE, 0.55).map(place) },
	];
};

export class Yap implements AnticHost {
	world: World;
	readonly random: Random;
	readonly mover: Mover;
	state: YapState = "normal";
	form: FormId = HOME_FORM;
	// What an antic turned Yap into for a while, over its form.
	guise: Form | undefined;
	mood: Mood = "idle";
	moodUntil = 0;
	// Seconds since Yap appeared.
	t = 0;
	controlled = false;
	activity: Activity = ACTIVITIES.chill;
	bubble: Bubble | undefined;
	particles: Particle[] = [];
	shake = 0;
	flash = 0;
	// The pointer, to look at, and how long since it moved.
	pointer: Point | undefined;
	pointerStill = 0;
	outline: readonly Point[] = FORMS[HOME_FORM].outline;
	readonly skin: Skin = skin(FORMS[HOME_FORM].outline);
	hearts = MAX_HEARTS;
	// Seconds left lying fainted.
	fainted = 0;
	rings: Ring[] = [];
	trail: Ghost[] = [];
	// Where a dash left afterimages of Yap, newest first.
	echoes: Ghost[] = [];
	// What antics left about the window.
	readonly mess = new Mess();
	lean = 0;
	engine: number | undefined;
	roll = 0;
	// Asshole mode, with the page's grips, while it is on.
	private mischief: Mischief | undefined;
	private mischiefIn = 0;
	private antic: Antic | undefined;
	private lastAntic: AnticKind | undefined;
	// Whether Yap naps once the antic under way is over.
	private napAfter = false;
	private cues: Cue[] = [];
	private act: Act | undefined;
	private thrownAxe: ThrownAxe | undefined;
	// Seconds before the special move can go again.
	private cooldown = 0;
	private lash = 0;
	// Where the whip's tip was the step before and is now, while it hits.
	private swept: [Point, Point] | undefined;
	private cracked = false;
	private windUp = 0;
	// The charge's seconds left, CHARGE_WIND of them planting its feet first.
	private charge = 0;
	// Seconds everything stops for a blow that landed, and the presses made
	// meanwhile, kept for after.
	private hitstop = 0;
	private waiting: Input | undefined;
	private stillFor = 0;
	private plan: Plan = resting(1);
	private morph: Morph | undefined;
	private held: Held | undefined;
	private stuck: { t: number; side: 1 | -1 } | undefined;
	private rope: Link[] = [];
	private phase = 0;
	private squash = 0;
	private squashSpeed = 0;
	// How flat the window's top presses Yap, 0 to 0.6.
	private squeezed = 0;
	// Seconds before a bug can bite Yap again; it blinks meanwhile.
	private guard = 0;
	private rot = 0;
	private spin = 0;
	private swing = 0;
	private blinkIn = 2;
	private blink = 0;
	private look: [number, number] = [0.5, 0];

	constructor(world: World, random: Random, x: number) {
		this.world = world;
		this.random = random;
		this.mover = mover(Math.round(x), world.floor);
		keepInside(this.mover, world);
	}

	// Long enough to read, however short; never so long it hangs about,
	// unless told how long. A line that only adds to the one up or cuts it
	// short, as typing dots do, goes on typing from it rather than again.
	say(lines: readonly string[], seconds?: number) {
		const text = oneOf(this.random, lines);
		const lasting = seconds ?? clamp(1.4 + text.length * 0.07, 2.6, 6);
		const up = this.bubble;
		const goesOn =
			up !== undefined &&
			(text.startsWith(up.text) || up.text.startsWith(text));
		const from = goesOn ? up.from : this.t;
		this.bubble = { text, from, until: this.t + lasting };
	}

	// What Yap looks like now: its form, or what an antic turned it into.
	get shape(): Form {
		return this.guise ?? FORMS[this.form];
	}

	// Asshole mode on, with the page's grips, or off. Turned on, the first
	// antic comes soon; turned off, one under way stops.
	setMischief(mischief: Mischief | undefined) {
		if (mischief !== undefined && this.mischief === undefined)
			this.mischiefIn = FIRST_ANTIC;
		this.mischief = mischief;
		if (mischief === undefined) this.stopAntic();
	}

	// The antic under way, if any.
	misbehaving(): AnticKind | undefined {
		return this.antic === undefined ? undefined : this.lastAntic;
	}

	cue(cue: Cue) {
		this.cues.push(cue);
	}

	// Where the pointer is now; it moved.
	point(at: Point) {
		this.pointer = at;
		this.pointerStill = 0;
	}

	nap() {
		this.napAfter = true;
	}

	// The sounds since the last call.
	takeCues(): readonly Cue[] {
		const taken = this.cues;
		this.cues = [];
		return taken;
	}

	// Flows into what an antic turns Yap into, or back into its form.
	disguise(guise: Form | undefined) {
		if (guise === this.guise) return;
		const was = this.shape;
		this.guise = guise;
		this.reshape(was);
		this.shake = Math.max(this.shake, 2);
	}

	// Ends the antic under way: it drops what Yap holds and puts back what it
	// moved, and Yap stands as itself again.
	private stopAntic() {
		this.antic?.stop();
		this.napAfter = false;
		this.endAntic();
	}

	private endAntic() {
		this.antic = undefined;
		this.lean = 0;
		this.engine = undefined;
		this.disguise(undefined);
		this.plan = resting(between(this.random, ...AFTER_ANTIC));
		if (this.napAfter) this.fidget("sleep");
		this.napAfter = false;
	}

	// Starts the flow from the outline shown now into the shape's.
	private reshape(was: Form) {
		const to = this.shape.outline;
		this.morph = { from: this.outline, to, t: 0, was };
		reweigh(this.skin, to);
		pop(this.skin, this.outline, [0, -8], 40, this.mover.facing);
		this.squash = -0.25;
	}

	feel(mood: Mood, seconds = 3) {
		this.mood = mood;
		this.moodUntil = this.t + seconds;
	}

	setWorld(world: World) {
		this.world = world;
		keepInside(this.mover, world);
	}

	// The view moved `dy` art pixels down the world, as a game's camera does:
	// Yap and what it left about move up by as much.
	shift(dy: number) {
		this.mover.y -= dy;
		for (const particle of this.particles) particle.y -= dy;
		for (const link of this.rope) {
			link.y -= dy;
			link.py -= dy;
		}
		for (const mark of [...this.rings, ...this.trail, ...this.echoes])
			mark.y -= dy;
		if (this.thrownAxe !== undefined) this.thrownAxe.y -= dy;
	}

	// Takes the player's input, or gives control back to Yap.
	setControlled(controlled: boolean) {
		this.stopAntic();
		this.controlled = controlled;
		this.plan = resting(1.2);
		this.wake();
	}

	// Starts an idle animation, one of the form's if none is named.
	private fidget(kind?: ActKind) {
		const m = this.mover;
		if (this.state !== "normal" || !m.grounded || this.fainted > 0) return;
		if (this.morph !== undefined || this.charge > 0) return;
		const chosen = kind ?? oneOf(this.random, FIDGETS[this.form]);
		if (chosen !== "sleep" && !FIDGETS[this.form].includes(chosen)) return;
		if (chosen === "toss" && this.thrownAxe !== undefined) return;
		this.act = { kind: chosen, t: 0, miss: this.random() < 0.25 };
		m.vx = 0;
		if (chosen === "roar") {
			this.feel("angry", 1.5);
			this.say(LINES.roar);
		} else if (chosen === "shake") {
			this.feel("happy", 1.2);
		} else if (chosen === "sleep") {
			this.say(LINES.sleep);
		}
	}

	private wake() {
		if (this.act?.kind !== "sleep") return;
		this.act = undefined;
		this.stillFor = 0;
		this.say(LINES.woke);
	}

	// The form's special move: the drop's curl whips, the viking throws its
	// axe, the dino charges.
	private special() {
		if (this.state !== "normal" || this.fainted > 0 || this.cooldown > 0)
			return;
		if (this.morph !== undefined) return;
		const m = this.mover;
		if (
			this.form === "viking" &&
			(this.thrownAxe !== undefined || this.windUp > 0)
		)
			return;
		if (this.form === "dino" && !m.grounded) return;
		this.wake();
		this.act = undefined;
		this.cooldown = COOLDOWN[this.form];
		switch (this.form) {
			case "drop":
				this.lash = LASH_TIME;
				this.cracked = false;
				this.stretch(0.18);
				break;
			case "viking":
				// In the air the axe goes at once; on the ground the viking
				// winds up first.
				if (!m.grounded) this.throwAxe();
				else {
					this.windUp = WIND_UP;
					this.stretch(0.12);
				}
				break;
			case "dino":
				// On its own, Yap charges the way with more room.
				if (!this.controlled) m.facing = m.x < this.world.width / 2 ? 1 : -1;
				this.charge = CHARGE_WIND + CHARGE_TIME;
				this.feel("angry", 1);
				this.stretch(0.2);
				break;
		}
	}

	// Whether Yap is napping.
	asleep() {
		return this.act?.kind === "sleep";
	}

	// Whether the special move can go now.
	ready() {
		return (
			this.cooldown <= 0 &&
			this.fainted <= 0 &&
			this.thrownAxe === undefined &&
			this.windUp <= 0
		);
	}

	// Loses a heart; with none left Yap faints and comes back as the drop.
	private hurt() {
		if (this.fainted > 0) return;
		this.hearts = Math.max(0, this.hearts - 1);
		this.shake = Math.max(this.shake, 3);
		if (this.hearts > 0) return;
		this.fainted = FAINT_TIME;
		this.act = undefined;
		this.charge = 0;
		this.feel("dizzy", FAINT_TIME);
		this.say(LINES.fainted);
	}

	// Bitten by a bug at x: a heart, a knock away from it, and a moment in
	// which nothing bites it again. Whether it was bitten.
	bitten(x: number): boolean {
		const m = this.mover;
		// A dash goes through what bites.
		if (
			this.guard > 0 ||
			this.fainted > 0 ||
			this.state !== "normal" ||
			m.dashTimer > 0
		)
			return false;
		this.guard = GUARD;
		this.act = undefined;
		this.charge = 0;
		m.slam = "none";
		m.dashTimer = 0;
		m.vx = (m.x < x ? -1 : 1) * KNOCK[0];
		m.vy = -KNOCK[1];
		m.grounded = false;
		this.cue(OUCH);
		this.hurt();
		if (this.fainted > 0) return true;
		this.feel("sad", 1);
		this.say(LINES.bitten);
		return true;
	}

	// Thrown up at `speed` off what it landed on: a bug or a trampoline.
	bounceOff(speed: number) {
		bounce(this.mover, speed);
		this.stretch(-0.3);
	}

	// A blow landed at x, y: everything stops for `stop` seconds, the window
	// shakes, and sparks burst there.
	impact(x: number, y: number, stop: number) {
		this.hitstop = Math.max(this.hitstop, stop);
		this.shake = Math.max(this.shake, 2 + stop * 40);
		this.particles.push(
			...drops(this.random, x, y, 8, { x: [-110, 110], y: [-120, -10] }),
		);
	}

	// Whether a blow that landed holds everything still.
	get stopped() {
		return this.hitstop > 0;
	}

	// A dash sets off along x, y: a beat of stillness, Yap stretched the way
	// it goes, a jolt, goo sprayed out behind and dust kicked up off the
	// ground.
	private dashOff(x: number, y: number) {
		const m = this.mover;
		this.hitstop = Math.max(this.hitstop, DASH_FREEZE);
		this.stretch(x === 0 ? -0.35 : 0.3);
		this.shake = Math.max(this.shake, 2.5);
		const spray = (along: number): [number, number] => [
			-along * 140 - 35,
			-along * 140 + 35,
		];
		const [px, py] = this.place([0, -8]);
		this.particles.push(
			...drops(this.random, px, py, 7, { x: spray(x), y: spray(y) }),
		);
		if (m.grounded || y > 0)
			this.particles.push(...dust(this.random, m.x - x * 4, m.y, 5));
	}

	// The charge ends: run out, or cut short by a jump, which keeps its
	// speed, or by turning, which digs in and stops.
	private endCharge(turned: boolean) {
		const m = this.mover;
		this.charge = 0;
		if (!m.grounded) return;
		if (turned) m.vx *= 0.35;
		this.stretch(0.22);
		this.particles.push(...dust(this.random, m.x + m.facing * 3, m.y, 5));
	}

	// Where the special move hits now: the whip's tip while it lashes, the
	// thrown axe while it flies, and the dino's jaw while it charges.
	strikes(): Strike[] {
		const m = this.mover;
		const strikes: Strike[] = [];
		// The whip hits all along the curl, and wherever its tip swept since
		// the step before, however fast it moved.
		const swept = this.swept;
		if (swept !== undefined) {
			const [from, tip] = swept;
			strikes.push({ a: this.place(this.bend(CURL_ROOT)), b: tip, r: 4 });
			strikes.push({ a: from, b: tip, r: 5 });
		}
		const a = this.thrownAxe;
		if (a !== undefined && (a.phase === "fly" || a.phase === "back"))
			strikes.push({ a: [a.x, a.y], b: [a.x, a.y], r: 6 });
		if (this.charge > 0 && this.charge <= CHARGE_TIME) {
			const jaw: Point = [m.x + m.facing * 6, m.y - 6];
			strikes.push({ a: jaw, b: jaw, r: 7 });
		}
		return strikes;
	}

	transform(form: FormId) {
		if (this.morph !== undefined || form === this.form) return;
		this.stopAntic();
		this.act = undefined;
		this.thrownAxe = undefined;
		this.windUp = 0;
		this.lash = 0;
		this.charge = 0;
		const was = this.shape;
		this.form = form;
		this.reshape(was);
		this.shake = 3;
		const [x, y] = this.place([0, -8]);
		this.particles.push(
			...drops(this.random, x, y, 26, { x: [-60, 60], y: [-90, 10] }),
		);
	}

	// Whether a point is on Yap, for the pointer.
	hits(x: number, y: number) {
		const m = this.mover;
		return x > m.x - 9 && x < m.x + 9 && y > m.y - 22 && y < m.y + 1;
	}

	pick(x: number, y: number, time: number) {
		this.stopAntic();
		this.wake();
		this.act = undefined;
		this.charge = 0;
		this.state = "held";
		this.stuck = undefined;
		this.held = {
			x,
			y,
			dx: this.mover.x - x,
			dy: this.mover.y - y,
			history: [{ x, y, time }],
		};
		this.say(LINES.picked);
	}

	drag(x: number, y: number, time: number) {
		const held = this.held;
		if (held === undefined) return;
		held.x = x;
		held.y = y;
		held.history.push({ x, y, time });
		held.history = held.history.filter((entry) => entry.time > time - 90);
	}

	// Lets go at the speed the pointer moved over the last moments.
	release() {
		const held = this.held;
		if (held === undefined) return;
		const first = item(held.history, 0);
		const last = item(held.history, -1);
		const seconds = Math.max(16, last.time - first.time) / 1000;
		let vx = (last.x - first.x) / seconds;
		let vy = (last.y - first.y) / seconds;
		const speed = Math.hypot(vx, vy);
		if (speed > THROW_LIMIT) {
			vx *= THROW_LIMIT / speed;
			vy *= THROW_LIMIT / speed;
		}
		const m = this.mover;
		m.vx = vx;
		m.vy = vy;
		m.grounded = false;
		this.spin = clamp(vx / 18, -18, 18);
		this.held = undefined;
		this.state = "thrown";
		if (Math.hypot(vx, vy) > THROWN) this.say(LINES.thrown);
	}

	// One step of `dt` seconds; `input` is the player's while controlled.
	// What Yap did on its own feet, for a game to score or sound.
	update(dt: number, given: Input): readonly MoveEvent[] {
		if (this.hitstop > 0) {
			this.hitstop -= dt;
			this.waiting =
				this.waiting === undefined ? given : pressedSince(this.waiting, given);
			return [];
		}
		const input =
			this.waiting === undefined ? given : pressedSince(this.waiting, given);
		this.waiting = undefined;
		this.t += dt;
		if (
			this.mood !== "idle" &&
			this.t > this.moodUntil &&
			this.state !== "held"
		) {
			this.mood = "idle";
		}
		this.shake *= Math.exp(-10 * dt);
		this.flash = this.flash < 0.01 ? 0 : this.flash * Math.exp(-5 * dt);
		this.pointerStill += dt;
		this.swing *= Math.exp(-7 * dt);
		if (Math.abs(this.swing) < 0.02) this.swing = 0;
		this.updateMoves(dt);
		let events: readonly MoveEvent[] = [];
		if (this.state === "held") this.updateHeld(dt);
		else if (this.state === "thrown") this.updateThrown(dt);
		else if (this.state === "stuck") this.updateStuck(dt);
		else events = this.updateNormal(dt, input);
		this.updateMorph(dt);
		settle(this.skin, this.outline, this.mover.facing, dt);
		this.updatePose(dt);
		this.updateRope(dt);
		this.particles = advance(this.particles, this.world, this.random, dt);
		for (const event of this.mess.update(dt, this.world, this.random)) {
			if (event.kind === "land") {
				this.cue(CLINK);
				continue;
			}
			this.cue(event.crack ? CLONK : SPLAT);
			this.shake = Math.max(this.shake, event.crack ? 5 : 1.5);
		}
		if (this.bubble !== undefined && this.t > this.bubble.until) {
			this.bubble = undefined;
		}
		return events;
	}

	private updateNormal(dt: number, player: Input) {
		const m = this.mover;
		let input = player;
		let pace = this.shape.pace ?? 1;
		const antic = this.antic;
		if (antic !== undefined) {
			const step: Step | undefined = antic.update(dt);
			if (step === "carried") return [];
			if (step === undefined) this.endAntic();
			else {
				input = step.input;
				pace *= step.pace ?? 1;
			}
		} else if (!this.controlled) {
			// With an antic due, what Yap is doing ends in a short rest, from
			// which the antic starts.
			if (
				this.mischief !== undefined &&
				this.mischiefIn <= 0 &&
				this.plan.kind !== "idle" &&
				this.plan.left <= dt &&
				m.grounded
			)
				this.plan = resting(between(this.random, ...BEFORE_ANTIC));
			const thought = think(
				this.plan,
				m,
				this.world,
				this.random,
				this.activity,
				this.t,
				dt,
			);
			const was = this.plan;
			this.plan = thought.plan;
			if (
				this.plan.kind === "read" &&
				this.plan.since !== undefined &&
				(was.kind !== "read" || was.since === undefined) &&
				this.random() < 0.6
			)
				this.say(LINES.reading);
			input = thought.input;
			pace *= thought.pace;
			this.decide(dt);
		}
		const moving =
			input.x !== 0 ||
			input.jumpPressed ||
			input.dashPressed ||
			input.dropPressed;
		if (this.act?.kind === "sleep" && moving) this.wake();
		if (this.controlled && moving) this.act = undefined;
		if (input.specialPressed) this.special();
		// Fainted, or in the middle of an idle animation, Yap stays put.
		if (this.fainted > 0 || this.act !== undefined) input = NO_INPUT;
		// The player cuts a charge short with a jump or by turning back.
		if (
			this.charge > 0 &&
			this.controlled &&
			(input.jumpPressed || input.x === -m.facing)
		)
			this.endCharge(!input.jumpPressed);
		if (this.charge > 0) ({ input, pace } = this.charging(dt, input, pace));
		const events = step(m, input, this.world, dt, pace);
		for (const event of events) {
			switch (event.kind) {
				case "jump":
					this.stretch(-0.24);
					this.particles.push(...dust(this.random, m.x, m.y, 3));
					break;
				case "airJump":
					this.stretch(-0.2);
					this.particles.push(
						...drops(this.random, m.x, m.y, 5, { x: [-50, 50], y: [20, 60] }),
					);
					break;
				case "dash":
					this.dashOff(event.x, event.y);
					break;
				case "land":
					this.land(event.speed);
					break;
				case "slam":
					this.act = undefined;
					this.stretch(0.2);
					if (this.form === "drop" && this.random() < 0.3)
						this.say(LINES.splash);
					break;
				case "slamLand":
					this.slamLand();
					break;
				case "wall":
					// Zoomies or a charge into a wall: bonk. The player's Yap
					// running into it just stops, and so does a ride in an antic.
					if (
						(!this.controlled || this.charge > 0) &&
						this.antic === undefined &&
						event.speed > 200
					) {
						this.charge = 0;
						this.wallSplat(event.side, event.speed);
						this.feel("dizzy", 1.4);
						this.say(LINES.bonk);
						this.plan = resting(1.2);
					}
					break;
				case "wallJump":
					this.stretch(-0.22);
					this.particles.push(
						...drops(this.random, this.side(event.side), m.y - 6, 4, {
							x: event.side > 0 ? [-60, -10] : [10, 60],
							y: [-60, -10],
						}),
					);
					break;
				case "slide":
					// A thin trail of goo left on the wall now and then.
					if (this.random() < dt * 8) {
						this.particles.push({
							kind: "wall",
							x: this.side(event.side),
							y: m.y - between(this.random, 2, 12),
							length: 1,
							drip: 0,
							age: 0,
							life: 1.6,
						});
					}
					break;
			}
		}
		if (m.grounded && Math.abs(m.vx) > 60 && this.random() < dt * 6) {
			this.particles.push(...dust(this.random, m.x, m.y, 1));
		}
		if (m.slam === "fall") this.slamFalling(dt);
		else if (m.slam === "hang" && this.form === "dino")
			this.rot += m.facing * 6 * dt;
		return events;
	}

	// The charge: feet planted and head lowered, then off at CHARGE_PACE,
	// head down and trailing light, taking no jumps, until it runs out.
	private charging(dt: number, input: Input, pace: number) {
		const m = this.mover;
		const before = this.charge;
		this.charge -= dt;
		if (this.charge > CHARGE_TIME) {
			m.vx = 0;
			if (this.random() < dt * 40)
				this.particles.push(...dust(this.random, m.x - m.facing * 4, m.y, 1));
			return { input: NO_INPUT, pace };
		}
		if (before > CHARGE_TIME) this.burst();
		const fast = pace * CHARGE_PACE;
		// On its own, Yap stops short of the window's side; the player's
		// charge runs into it.
		const ahead = m.facing > 0 ? this.world.width - m.x : m.x;
		if (
			this.charge <= 0 ||
			(!this.controlled && ahead < HALF_WIDTH + brake(fast) + 2)
		)
			this.endCharge(false);
		if (m.grounded && this.random() < dt * 45)
			this.particles.push(...dust(this.random, m.x - m.facing * 4, m.y, 1));
		const [x, y] = this.place([5, -12]);
		this.trail.push({ x, y, age: 0 });
		return {
			input: { ...input, x: m.facing, jumpPressed: false, dashPressed: false },
			pace: fast,
		};
	}

	// The charge goes: a stamp, a shockwave along the ground behind, dust
	// thrown up.
	private burst() {
		const m = this.mover;
		this.stretch(0.35);
		this.shake = Math.max(this.shake, 3.5);
		this.ring(m.x - m.facing * 5, m.y, 0, true, true);
		this.particles.push(...dust(this.random, m.x - m.facing * 5, m.y, 8));
		this.cue(CHARGE);
	}

	// What Yap starts on its own besides moving: an idle animation while it
	// rests, a nap after resting long, and now and then its special move.
	private decide(dt: number) {
		const m = this.mover;
		const still = this.plan.kind === "idle" && m.grounded && m.vx === 0;
		this.stillFor = still ? this.stillFor + dt : 0;
		if (this.mischief !== undefined) this.mischiefIn -= dt;
		// An antic waits for Yap to stand still between one thing and the
		// next; it wakes Yap from a nap.
		if (
			this.mischief !== undefined &&
			this.mischiefIn <= 0 &&
			still &&
			this.misbehave()
		)
			return;
		if (this.act !== undefined) return;
		if (!still) {
			if (m.grounded && this.random() < dt * this.activity.special)
				this.special();
			return;
		}
		if (this.stillFor > this.activity.sleepAfter) this.fidget("sleep");
		else if (this.random() < dt * this.activity.fidget) this.fidget();
	}

	// Starts an antic now, of `kind` or else one that can go and is not the
	// last, when asshole mode is on and Yap is on its feet and free, or
	// napping; whether it did.
	misbehave(kind?: AnticKind) {
		const m = this.mover;
		if (
			this.mischief === undefined ||
			this.antic !== undefined ||
			(this.act !== undefined && this.act.kind !== "sleep") ||
			!m.grounded ||
			this.state !== "normal" ||
			this.fainted > 0 ||
			this.morph !== undefined ||
			this.charge > 0
		)
			return false;
		const grips = this.mischief.grips();
		this.mischiefIn = anticGap(this.random, this.activity);
		const tried = new Set<AnticKind>();
		if (this.lastAntic !== undefined) tried.add(this.lastAntic);
		let chosen = kind ?? pickAntic(this.random, tried);
		let antic: Antic | undefined;
		while (chosen !== undefined) {
			antic = startAntic(chosen, this, grips);
			if (antic !== undefined || kind !== undefined) break;
			tried.add(chosen);
			chosen = pickAntic(this.random, tried);
		}
		if (antic === undefined || chosen === undefined) return false;
		if (this.act?.kind === "sleep") {
			this.act = undefined;
			this.stillFor = 0;
		}
		this.antic = antic;
		this.lastAntic = chosen;
		m.vx = 0;
		return true;
	}

	// Falling in a slam, each form its own way: the drop stretches into a
	// long teardrop and trails goo, the viking points its axe down, the dino
	// spins like a drill.
	private slamFalling(dt: number) {
		switch (this.form) {
			case "drop":
				this.stretch(-0.4);
				if (this.random() < dt * 30) {
					const [x, y] = this.place([between(this.random, -3, 3), -16]);
					this.particles.push(
						...drops(this.random, x, y, 1, { x: [-15, 15], y: [-60, -20] }),
					);
				}
				break;
			case "viking":
				this.stretch(-0.15);
				break;
			case "dino":
				this.rot += this.mover.facing * 26 * dt;
				break;
		}
	}

	// A slam hits: two shockwaves along the surface, a shake and dust both
	// ways. Each form lands its own way.
	private slamLand() {
		const m = this.mover;
		this.rot = 0;
		this.spin = 0;
		this.shake = Math.max(this.shake, 4);
		this.hitstop = Math.max(this.hitstop, HITSTOP);
		this.ring(m.x, m.y, 0, true, true);
		this.ring(m.x, m.y, -0.1, true, true);
		this.particles.push(...dust(this.random, m.x - 6, m.y, 8));
		this.particles.push(...dust(this.random, m.x + 6, m.y, 8));
		switch (this.form) {
			case "drop":
				// A splash: flat for a moment, goo thrown out low to both sides.
				this.stretch(0.55);
				this.particles.push(
					...drops(this.random, m.x, m.y - 2, 9, {
						x: [-140, -40],
						y: [-90, -20],
					}),
					...drops(this.random, m.x, m.y - 2, 9, {
						x: [40, 140],
						y: [-90, -20],
					}),
				);
				break;
			case "viking": {
				// The axe strikes the ground: a flash where it hits.
				this.stretch(0.3);
				this.swing = 0.9;
				const [x, y] = this.place([10, -1]);
				this.ring(x, y, 0.25, false, false);
				this.particles.push(...dust(this.random, x, y + 1, 6));
				break;
			}
			case "dino":
				this.stretch(0.4);
				this.feel("dizzy", 0.8);
				break;
		}
	}

	private ring(
		x: number,
		y: number,
		age: number,
		full: boolean,
		flat: boolean,
	) {
		this.rings.push({ x, y, age, full, flat });
	}

	// What runs whatever state Yap is in: the special's timers, the marks it
	// leaves, a faint, an idle animation and the thrown axe.
	private updateMoves(dt: number) {
		this.cooldown = Math.max(0, this.cooldown - dt);
		this.guard = Math.max(0, this.guard - dt);
		this.updateLash(dt);
		this.updateWindUp(dt);
		for (const ghost of this.trail) ghost.age += dt;
		this.trail = this.trail.filter((ghost) => ghost.age < GHOST_LIFE);
		for (const echo of this.echoes) echo.age += dt;
		this.echoes = this.echoes.filter((echo) => echo.age < ECHO_LIFE);
		const m = this.mover;
		if (m.dashTimer > 0 && (this.echoes[0]?.age ?? ECHO_GAP) >= ECHO_GAP)
			this.echoes.unshift({ x: Math.round(m.x), y: Math.round(m.y), age: 0 });
		for (const ring of this.rings) ring.age += dt;
		this.rings = this.rings.filter((ring) => ring.age < RING_LIFE);
		if (this.fainted > 0) {
			this.fainted -= dt;
			this.squash = 0.32;
			this.squashSpeed = 0;
			if (this.fainted <= 0) {
				this.fainted = 0;
				this.hearts = MAX_HEARTS;
				this.squash = 0;
				this.feel("happy", 1.5);
				this.transform(HOME_FORM);
				this.say(LINES.reformed);
			}
		}
		const act = this.act;
		if (act !== undefined) {
			act.t += dt;
			this.actStep(act, dt);
			if (act.t >= ACT_LENGTH[act.kind]) this.act = undefined;
		}
		this.updateAxe(dt);
	}

	// The whip: the tip leaves a glowing trail, and where the lash snaps
	// straight it cracks.
	private updateLash(dt: number) {
		if (this.lash <= 0) {
			this.swept = undefined;
			return;
		}
		this.lash = Math.max(0, this.lash - dt);
		const elapsed = LASH_TIME - this.lash;
		const [x, y] = this.place(this.bend(CURL_TIP));
		const hitting = elapsed > LASH_HITS[0] && elapsed < LASH_HITS[1];
		this.swept = hitting ? [this.swept?.[1] ?? [x, y], [x, y]] : undefined;
		if (hitting) this.trail.push({ x, y, age: 0 });
		// The crack: a snap of light, sparks flung ahead, a jolt, and Yap
		// stepping into it on the ground.
		if (!this.cracked && elapsed > LASH_CRACK) {
			const m = this.mover;
			this.cracked = true;
			this.shake = Math.max(this.shake, 3.5);
			this.stretch(0.25);
			this.ring(x, y, 0.1, false, false);
			this.ring(x, y, 0.04, false, false);
			this.particles.push(
				...drops(this.random, x, y, 10, {
					x: m.facing > 0 ? [40, 180] : [-180, -40],
					y: [-90, 20],
				}),
			);
			if (m.grounded) m.vx += m.facing * 80;
			this.cue(CRACK);
		}
	}

	// The viking pulls back, leans into it, and lets go: a heavy, fast spin.
	private updateWindUp(dt: number) {
		if (this.windUp <= 0) return;
		const m = this.mover;
		this.windUp -= dt;
		this.rot = -0.14 * m.facing * (1 - Math.max(0, this.windUp) / WIND_UP);
		if (this.windUp > 0) return;
		this.windUp = 0;
		this.rot = 0;
		this.throwAxe();
	}

	// The axe leaves the hand: a heavy spin, a jolt and a step back.
	private throwAxe() {
		const m = this.mover;
		const [x, y] = this.place([11, -10]);
		this.thrownAxe = {
			x,
			y,
			vx: m.facing * 380,
			vy: 0,
			dir: m.facing,
			angle: 0,
			phase: "fly",
			missed: false,
			t: 0,
			travelled: 0,
		};
		this.swing = -1;
		this.stretch(-0.22);
		this.shake = Math.max(this.shake, 3);
		m.vx -= m.facing * 60;
		if (m.grounded)
			this.particles.push(...dust(this.random, m.x - m.facing * 3, m.y, 6));
		this.feel("angry", 0.5);
	}

	// The axe lands in the hand: a flash where it lands and a flourish.
	private catchAxe(x: number, y: number) {
		this.thrownAxe = undefined;
		this.swing = 0.8;
		this.stretch(0.15);
		this.ring(x, y, 0.3, true, false);
		this.feel("happy", 0.8);
		if (this.random() < 0.4) this.say(LINES.caught);
	}

	// A bonk on the helmet, from an axe that came down wrong.
	private bonked(lines: readonly string[]) {
		this.feel("dizzy", 1.4);
		this.shake = 3;
		this.stretch(0.25);
		this.say(lines);
	}

	private actStep(act: Act, dt: number) {
		const before = act.t - dt;
		const passed = (at: number) => before < at && act.t >= at;
		switch (act.kind) {
			case "sway":
				if (passed(SWAY_SNAP)) {
					const [x, y] = this.place(this.bend(CURL_TIP));
					this.ring(x, y, 0, true, false);
					this.ring(x, y, -0.12, true, false);
					this.shake = Math.max(this.shake, 2.5);
					this.feel("happy", 1);
					const m = this.mover;
					this.particles.push(...dust(this.random, m.x - 8, m.y, 5));
					this.particles.push(...dust(this.random, m.x + 8, m.y, 5));
				}
				break;
			case "shake":
				if (this.random() < dt * 14) {
					const [x, y] = this.place(this.bend(CURL_TIP));
					this.particles.push(
						...drops(this.random, x, y, 1, { x: [-70, 70], y: [-80, -20] }),
					);
				}
				break;
			case "chase": {
				const m = this.mover;
				const turns = Math.floor(act.t / 0.22);
				if (turns !== Math.floor(before / 0.22)) {
					m.facing = m.facing > 0 ? -1 : 1;
					this.particles.push(...dust(this.random, m.x, m.y, 2));
					if (turns % 2 === 0 && m.grounded) {
						m.vy = -95;
						m.grounded = false;
					}
				}
				m.vx = m.facing * 45;
				if (passed(ACT_LENGTH.chase - 0.05)) {
					m.vx = 0;
					this.feel("dizzy", 1.6);
					this.say(LINES.chased);
				}
				break;
			}
			case "roar":
				if (act.t > 0.2 && act.t < 1.1) this.shake = Math.max(this.shake, 1.2);
				for (const at of [0.25, 0.5, 0.75, 1]) {
					if (!passed(at)) continue;
					const [x, y] = this.place([15, -15.4]);
					this.ring(x, y, 0, false, false);
				}
				break;
			case "toss":
				if (!passed(1.3)) break;
				if (act.miss) this.bonked(LINES.headCatch);
				else this.catchAxe(...this.place([9, -7]));
				break;
			case "sleep":
				break;
		}
	}

	private updateAxe(dt: number) {
		const a = this.thrownAxe;
		if (a === undefined) return;
		a.t += dt;
		switch (a.phase) {
			case "fly":
				a.x += a.vx * dt;
				a.travelled += Math.abs(a.vx * dt);
				a.angle += 22 * dt;
				this.trail.push({ x: a.x, y: a.y, age: 0 });
				if (a.x < 3 || a.x > this.world.width - 3 || a.travelled > 150) {
					a.x = clamp(a.x, 3, this.world.width - 3);
					a.phase = "stuck";
					a.t = 0;
					this.shake = Math.max(this.shake, 2);
					this.ring(a.x, a.y, 0.2, false, false);
					this.particles.push(...dust(this.random, a.x, a.y + 4, 8));
				}
				break;
			case "stuck":
				if (a.t > AXE_STUCK) {
					a.phase = "back";
					a.t = 0;
				}
				break;
			case "back": {
				const [hx, hy] = this.place([10, -10]);
				const dx = hx - a.x;
				const dy = hy - a.y;
				const distance = Math.hypot(dx, dy);
				const speed = AXE_BACK * dt;
				a.angle -= 22 * dt;
				if (distance >= speed + 2) {
					a.x += (dx / distance) * speed;
					a.y += (dy / distance) * speed;
				} else if (!a.missed && !this.controlled && this.random() < 0.3) {
					// A miss, on its own only: it clangs off the helmet and drops.
					a.missed = true;
					a.phase = "fall";
					a.vy = -120;
					a.vx = -a.dir * 60;
					this.bonked(LINES.missed);
				} else {
					this.catchAxe(hx, hy);
				}
				break;
			}
			case "fall": {
				const top = Math.round(a.y);
				a.vy += 900 * dt;
				a.x += a.vx * dt;
				a.y += a.vy * dt;
				a.angle += 12 * dt;
				const floor = surfaceBelow(this.world, a.x, top) - 3;
				if (a.y >= floor) {
					a.y = floor;
					a.phase = "lying";
					a.t = 0;
					this.particles.push(...dust(this.random, a.x, floor + 3, 4));
				}
				break;
			}
			case "lying":
				if (a.t > 0.9) {
					a.phase = "back";
					a.t = 0;
				}
				break;
		}
	}

	// Bends the drop's curl, as its sway, shake and whip do: each point turns
	// about the curl's root by more the further up it is, a moment after the
	// points below, so the motion runs up the curl like a wave.
	private bend(point: Point): Point {
		if (this.form !== "drop" || this.morph !== undefined) return point;
		const h = clamp((CURL_ROOT[1] - point[1]) / CURL_LENGTH, 0, 1);
		if (h <= 0) return point;
		const act = this.act;
		let angle = 0;
		let stretch = 1;
		if (act?.kind === "sway") {
			angle = swayAngle(act.t - h * 0.12) * h ** 1.2;
		} else if (act?.kind === "shake") {
			const fade = Math.min(1, (ACT_LENGTH.shake - act.t) / 0.4);
			angle = 0.55 * fade * Math.sin(32 * (act.t - h * 0.04)) * h;
		}
		if (this.lash > 0) {
			const tau = LASH_TIME - this.lash - h * 0.025;
			angle += lashAngle(tau) * h ** 1.1;
			stretch += 1.1 * h * Math.sin(Math.PI * clamp(tau / 0.3, 0, 1));
		}
		if (angle === 0 && stretch === 1) return point;
		const dx = (point[0] - CURL_ROOT[0]) * stretch;
		const dy = (point[1] - CURL_ROOT[1]) * stretch;
		const c = Math.cos(angle);
		const s = Math.sin(angle);
		return [CURL_ROOT[0] + dx * c - dy * s, CURL_ROOT[1] + dx * s + dy * c];
	}

	// The art pixel column of the window's side.
	private side(side: 1 | -1) {
		return side > 0 ? this.world.width - 1 : 0;
	}

	stretch(amount: number) {
		this.squash = amount;
		this.squashSpeed = 0;
	}

	// Gravity presses into the floor every few frames; only a real landing
	// squashes, or a Yap standing still would shimmer.
	private land(speed: number) {
		if (speed < 60) return;
		this.stretch(clamp(speed / 900, 0.06, 0.38));
		if (speed > 180) {
			this.particles.push(
				...dust(
					this.random,
					this.mover.x,
					this.mover.y,
					Math.min(8, Math.floor(speed / 50)),
				),
			);
		}
	}

	private updateHeld(dt: number) {
		const held = this.held;
		if (held === undefined) return;
		const m = this.mover;
		const follow = 1 - Math.exp(-24 * dt);
		const x = m.x + (held.x + held.dx - m.x) * follow;
		const y = m.y + (held.y + held.dy - m.y) * follow;
		m.vx = (x - m.x) / dt;
		m.vy = (y - m.y) / dt;
		m.x = x;
		m.y = y;
		this.rot +=
			(clamp(-m.vx * 0.004, -0.9, 0.9) - this.rot) * (1 - Math.exp(-10 * dt));
		m.grounded = false;
	}

	private updateThrown(dt: number) {
		const m = this.mover;
		const world = this.world;
		m.vy = Math.min(m.vy + 1000 * dt, 420);
		this.rot += this.spin * dt;
		let x = m.x + m.vx * dt;
		if (x - HALF_WIDTH < 0 || x + HALF_WIDTH > world.width) {
			x = clamp(x, HALF_WIDTH, world.width - HALF_WIDTH);
			if (Math.abs(m.vx) > 160) {
				m.x = x;
				this.wallSplat(m.vx > 0 ? 1 : -1, Math.abs(m.vx));
				return;
			}
			m.vx *= -0.35;
			this.spin *= -0.5;
		}
		let y = m.y + m.vy * dt;
		if (y < SQUEEZED) {
			y = SQUEEZED;
			m.vy = Math.abs(m.vy) * 0.3;
		}
		const surface =
			m.vy > 0
				? surfaceBelow(world, m.x, Math.round(m.y))
				: Number.POSITIVE_INFINITY;
		m.x = x;
		m.y = y;
		if (y < surface) return;
		m.y = surface;
		if (m.vy > 360 && Math.abs(this.spin) > 2) {
			m.vy *= -0.32;
			this.spin *= 0.4;
			this.splat(360);
			return;
		}
		const speed = m.vy;
		this.state = "normal";
		this.rot = 0;
		this.spin = 0;
		m.vx *= 0.3;
		m.vy = 0;
		m.x = Math.round(m.x);
		m.y = Math.round(m.y);
		m.rx = 0;
		m.ry = 0;
		m.grounded = true;
		this.land(speed);
		if (speed > 300) {
			this.splat(speed);
			this.feel("dizzy", 1.6);
			this.say(LINES.landedHard);
			this.hurt();
		}
	}

	// Hit a wall hard: flatten against it, leave goo that drips, slide off.
	private wallSplat(side: 1 | -1, speed: number) {
		const m = this.mover;
		this.state = "stuck";
		this.stuck = { t: 0, side };
		m.x = Math.round(m.x);
		m.y = Math.round(m.y);
		m.vx = 0;
		m.vy = 0;
		m.facing = side;
		this.rot = 0;
		this.spin = 0;
		this.stretch(-0.34);
		this.shake = Math.min(6, speed / 70);
		this.hurt();
		const wall = this.side(side);
		const [, y] = this.place([0, -8]);
		for (let i = 0; i < 7; i++) {
			this.particles.push({
				kind: "wall",
				x: wall,
				y: y + between(this.random, -6, 6),
				length: between(this.random, 1, 4),
				drip: between(this.random, 1, 6),
				age: 0,
				life: between(this.random, 2.5, 4),
			});
		}
		this.particles.push(
			...drops(this.random, wall - side * 2, y, 10, {
				x: side > 0 ? [-80, -20] : [20, 80],
				y: [-90, -10],
			}),
		);
	}

	private updateStuck(dt: number) {
		const stuck = this.stuck;
		if (stuck === undefined) return;
		stuck.t += dt;
		this.squash = lerp(this.squash, -0.3, 0.2);
		if (stuck.t <= 0.45) return;
		const m = this.mover;
		this.state = "thrown";
		m.vx = -stuck.side * 25;
		m.vy = 0;
		m.facing = stuck.side > 0 ? -1 : 1;
		this.stuck = undefined;
		// Fainted, Yap has said so already.
		if (this.fainted > 0) return;
		this.feel("dizzy", 1.4);
		this.say(LINES.splat);
	}

	private splat(speed: number) {
		this.shake = Math.min(6, speed / 80);
		const [x, y] = this.place([0, -6]);
		this.particles.push(
			...drops(this.random, x, y, 14, { x: [-70, 70], y: [-100, -20] }),
		);
	}

	private updateMorph(dt: number) {
		const morph = this.morph;
		if (morph === undefined) {
			this.outline = this.shape.outline;
			return;
		}
		morph.t += dt;
		const k = ease(clamp(morph.t / MORPH_TIME, 0, 1));
		const next = morph.from.map(
			([x, y], i): Point => [
				lerp(x, item(morph.to, i)[0], k),
				lerp(y, item(morph.to, i)[1], k),
			],
		);
		lag(this.skin, this.outline, next, this.mover.facing);
		this.outline = next;
		if (morph.t >= MORPH_TIME) {
			this.morph = undefined;
			this.stretch(0.28);
			this.swing = 1;
		}
	}

	// The scarf's tail: a rope of links from the knot that hangs, streams back
	// as Yap runs and ripples more the faster it goes.
	private updateRope(dt: number) {
		const scarf = this.shape.scarf;
		if (scarf === undefined || this.morph !== undefined) {
			this.rope = [];
			return;
		}
		const m = this.mover;
		const [ax, ay] = this.place(
			scarf.knot,
			offsetAt(this.skin, this.outline, scarf.knot),
		);
		if (this.rope.length === 0) {
			this.rope = Array.from({ length: ROPE_LINKS }, (_, i) => {
				const x = ax - m.facing * i * ROPE_GAP;
				return { x, y: ay, px: x, py: ay };
			});
		}
		const rope = this.rope;
		const first = item(rope, 0);
		first.x = ax;
		first.y = ay;
		const gravity = this.state === "held" ? 140 : 95;
		for (const [i, link] of rope.entries()) {
			if (i === 0) continue;
			const vx = (link.x - link.px) * 0.93;
			const vy = (link.y - link.py) * 0.93;
			link.px = link.x;
			link.py = link.y;
			const flutter = (1 + Math.abs(m.vx) / 50) * (i / rope.length);
			const wave = Math.sin(this.t * (5 + Math.abs(m.vx) / 25) - i * 1.1);
			link.x +=
				vx +
				(-m.vx * 0.25 - m.facing * 30 + Math.sin(this.t * 4 - i * 0.8) * 45) *
					dt *
					dt;
			link.y += vy + (gravity + wave * 110 * flutter) * dt * dt;
		}
		// The tail lies on what Yap stands on rather than through it.
		for (const link of rope) {
			link.y = Math.min(
				link.y,
				surfaceBelow(this.world, link.x, Math.round(ay)) - 0.6,
			);
		}
		for (let pass = 0; pass < 4; pass++) {
			for (let i = 1; i < rope.length; i++) {
				const p = item(rope, i - 1);
				const q = item(rope, i);
				const dx = q.x - p.x;
				const dy = q.y - p.y;
				const d = Math.hypot(dx, dy) || 1e-6;
				const c = (d - ROPE_GAP) / d;
				// The knot is fixed, so the first link takes the whole pull.
				const share = i === 1 ? 0 : 0.5;
				p.x += dx * c * share;
				p.y += dy * c * share;
				q.x -= dx * c * (1 - share);
				q.y -= dy * c * (1 - share);
			}
		}
		// However fast Yap moves, no link stretches past half again its length,
		// so the tail never streaks across the window.
		for (let i = 1; i < rope.length; i++) {
			const p = item(rope, i - 1);
			const q = item(rope, i);
			const dx = q.x - p.x;
			const dy = q.y - p.y;
			const d = Math.hypot(dx, dy);
			const most = ROPE_GAP * 1.5;
			if (d > most) {
				q.x = p.x + (dx / d) * most;
				q.y = p.y + (dy / d) * most;
				q.px = q.x;
				q.py = q.y;
			}
		}
	}

	// How the dino's tiny arms turn: flailing as it runs, roars, charges or
	// chases its tail, up in the air, and a twitch now and then when it
	// stands.
	private flail(): number {
		const act = this.act?.kind;
		if (act === "roar" || act === "chase" || this.charge > 0)
			return -0.6 + Math.sin(this.t * 24) * 0.7;
		if (this.running()) return Math.sin(this.phase * 2) * 0.8;
		if (!this.mover.grounded) return -0.9;
		return (
			Math.sin(this.t * 1.3) * 0.12 +
			(Math.sin(this.t * 0.37) > 0.92 ? -0.5 : 0)
		);
	}

	private updatePose(dt: number) {
		const m = this.mover;
		// Under the window's top, Yap squeezes flat to fit.
		const tall = -Math.min(...this.outline.map(([, y]) => y));
		this.squeezed = clamp(1 - m.y / tall, 0, 0.6);
		const running = this.running();
		this.phase += dt * (running ? Math.abs(m.vx) / 9 : 0);
		if (this.state !== "stuck") {
			this.squashSpeed += -this.squash * 300 * dt;
			this.squashSpeed *= Math.exp(-12 * dt);
			this.squash += this.squashSpeed * dt;
			if (Math.abs(this.squash) < 0.008 && Math.abs(this.squashSpeed) < 0.05) {
				this.squash = 0;
				this.squashSpeed = 0;
			}
		}
		// Asleep, Yap breathes.
		if (this.act?.kind === "sleep") {
			this.squash = Math.sin(this.t * 1.8) * 0.03;
			this.squashSpeed = 0;
		}
		this.blinkIn -= dt;
		if (this.blinkIn < 0) {
			this.blink = 0.12;
			this.blinkIn = between(this.random, 2, 5);
		}
		this.blink -= dt;
		let lx = 0.5;
		let ly = 0;
		// Reading, the eyes run along each line of the chat, top to bottom,
		// a page at a time.
		const plan = this.plan;
		if (
			plan.kind === "read" &&
			plan.since !== undefined &&
			this.antic === undefined &&
			this.act === undefined
		) {
			const page =
				(((this.t - plan.since) % READ_PAGE) / READ_PAGE) * READ_LINES;
			const line = Math.floor(page);
			lx = 0.2 + 0.8 * (page - line);
			ly = -1 + (1.4 * line) / (READ_LINES - 1);
		}
		if (this.pointer !== undefined) {
			const dx = this.pointer[0] - m.x;
			const dy = this.pointer[1] - (m.y - 10);
			if (Math.hypot(dx, dy) < 70) {
				lx = clamp((dx * m.facing) / 25, -1, 1);
				ly = clamp(dy / 25, -1, 1);
			}
		}
		if (this.mood === "working") ly = 0.8;
		this.look[0] = approach(this.look[0], lx, dt * 6);
		this.look[1] = approach(this.look[1], ly, dt * 6);
	}

	private running() {
		const m = this.mover;
		return m.grounded && Math.abs(m.vx) > 15 && this.state === "normal";
	}

	// How far a move leans Yap: into a dash, the dino back as it plants its
	// feet and head down as it charges, the drop with its whip.
	private tilt() {
		const { facing, dashTimer, dashX } = this.mover;
		if (dashTimer > 0) return 0.25 * dashX;
		if (this.charge > CHARGE_TIME) return -0.12 * facing;
		if (this.charge > 0) return 0.18 * facing;
		if (this.lash > 0) return lashLean(LASH_TIME - this.lash) * facing;
		return 0;
	}

	// A point of the form, in the world: squashed, leaning into a run,
	// bobbing, rotated while flying, leaning into a special move, and moved
	// by `offset`.
	place(point: Point, offset: Point = [0, 0]): Point {
		const m = this.mover;
		const squash = Math.max(this.squash, this.squeezed);
		let x = point[0] * m.facing * (1 + squash);
		let y = point[1] * (1 - squash);
		x += clamp(m.vx / 300, -0.6, 0.6) * -y * 0.12;
		if (this.running()) {
			y += -Math.abs(Math.sin(this.phase)) * 0.96 * (y < -2 ? 1 : 0.3);
		}
		const turn = this.rot + this.lean + this.tilt();
		if (turn !== 0) {
			const c = Math.cos(turn);
			const s = Math.sin(turn);
			const dy = y + 8;
			[x, y] = [x * c - dy * s, -8 + x * s + dy * c];
		}
		return [Math.round(m.x) + x + offset[0], Math.round(m.y) + y + offset[1]];
	}

	// Yap's middle in the world, for its light.
	middle(): Point {
		return this.place([0, -9]);
	}

	// Just over Yap's head, however tall its shape, for its speech.
	crown(): Point {
		const top = Math.min(...this.outline.map(([, y]) => y));
		return this.place([0, top - 3]);
	}

	// What to draw: polygons back to front, then the eyes.
	picture(): { polygons: Polygon[]; sprites: Sprite[] } {
		const form = this.shape;
		const m = this.mover;
		// What the antics left about, and what the one under way puts about,
		// behind Yap.
		const polygons: Polygon[] = [
			...this.mess.polygons(),
			...(this.antic?.scenery?.() ?? []),
		];
		// Just bitten, Yap blinks.
		if (this.guard > 0 && Math.floor(this.guard * 12) % 2 === 1)
			return { polygons, sprites: [] };
		// The scarf's tail, behind everything, thinning to its end.
		for (let i = 0; i + 1 < this.rope.length; i++) {
			const a = item(this.rope, i);
			const b = item(this.rope, i + 1);
			polygons.push({
				material: "band",
				points: capsule(
					[a.x, a.y],
					[b.x, b.y],
					lerp(1.3, 0.55, i / (this.rope.length - 1)),
				),
			});
		}
		let turn: ((point: Point) => Point) | undefined;
		const draw: Draw = {
			poly: (material, points, anchor) => {
				const offset = offsetAt(
					this.skin,
					this.outline,
					anchor ?? item(points, 0),
				);
				polygons.push({
					material,
					points: points.map((point) =>
						this.place(this.bend(turn ? turn(point) : point), offset),
					),
				});
			},
			// Turns nest: a part turned inside another turns with it.
			rotated: (pivot, angle, inside) => {
				const c = Math.cos(angle);
				const s = Math.sin(angle);
				const outer = turn;
				const own = ([x, y]: Point): Point => [
					pivot[0] + (x - pivot[0]) * c - (y - pivot[1]) * s,
					pivot[1] + (x - pivot[0]) * s + (y - pivot[1]) * c,
				];
				turn = outer === undefined ? own : (point) => outer(own(point));
				inside();
				turn = outer;
			},
		};
		const part = (
			material: Material,
			points: readonly Point[],
			anchor: Point,
		) => draw.poly(material, points, anchor);
		const morphing = this.morph !== undefined;
		const running = this.running();
		const flying = this.state !== "normal" || !m.grounded;
		// Arms swing against the feet; the back arm is behind the body.
		const arm = (shoulder: Point, front: boolean) => {
			const swing = running
				? Math.sin(this.phase + (front ? 2 : 1) * Math.PI) * 1.6
				: 0;
			const hand: Point = [
				shoulder[0] + swing + (front ? 0.4 : -0.4),
				shoulder[1] + 2.6 + (flying ? -2.4 : 0),
			];
			part("limb", capsule(shoulder, hand, 0.9), shoulder);
		};
		const [back, front] = form.arms ?? [undefined, undefined];
		if (back !== undefined && !morphing) arm(back, false);
		for (const [k, foot] of form.feet.entries()) {
			const phase = this.phase + k * Math.PI;
			let dx = running ? Math.sin(phase) * 1.8 : 0;
			let dy = running ? -Math.max(0, -Math.cos(phase)) * 1.3 : 0;
			if (flying) {
				dx = k ? 0.8 : -0.8;
				dy = m.vy < 0 ? -1.2 : 0.4;
			}
			const hip = this.place([foot, -2.6]);
			const toe: Point = [hip[0] + dx * m.facing, hip[1] + 1.9 + dy];
			polygons.push({ material: "limb", points: capsule(hip, toe, 1.15) });
		}
		polygons.push({
			material: "goo",
			points: this.outline.map((point, i) => {
				const [x, y] = this.place(this.bend(point));
				const [ox, oy] = item(this.skin.offsets, i);
				return [x + ox, y + oy];
			}),
		});
		const sprites: Sprite[] = [];
		const morph = this.morph;
		if (morph !== undefined) {
			// The face slides from the old form's place to the new one's, so
			// Yap keeps looking out while it flows.
			const k = ease(clamp(morph.t / MORPH_TIME, 0, 1));
			const was = morph.was.face;
			const hollow = was.hollow.map((n, i) =>
				lerp(n, form.face.hollow[i] ?? n, k),
			);
			const [hx = 0, hy = 0, hrx = 0, hry = 0] = hollow;
			const source = k < 0.5 ? was : form.face;
			if (hrx > 0.1) part("void", ellipse([hx, hy], hrx, hry), [hx, hy]);
			this.eyes(
				sprites,
				source.eyes.map(
					([x, y]): Point => [
						x + hx - source.hollow[0],
						y + hy - source.hollow[1],
					],
				),
			);
			return { polygons, sprites };
		}
		const [hx, hy, hrx, hry] = form.face.hollow;
		if (form.face.rim)
			part("rim", ellipse([hx - 0.2, hy - 0.3], hrx + 1, hry + 1), [hx, hy]);
		if (hrx > 0.1) part("void", ellipse([hx, hy], hrx, hry), [hx, hy]);
		if (form.shine !== undefined) {
			part("shine", capsule(form.shine[0], form.shine[1], 0.55), form.shine[0]);
		}
		const scarf = form.scarf;
		if (scarf !== undefined) {
			part("band", scarf.wrap, item(scarf.wrap, 0));
			part("band", ellipse(scarf.knot, 1.2, 1.1), scarf.knot);
		}
		if (front !== undefined) arm(front, true);
		const act = this.act;
		const tossing = act?.kind === "toss" && act.t > 0.2 && act.t < 1.3;
		form.extra?.(draw, {
			swing: this.swing,
			axeOut: tossing || this.thrownAxe !== undefined,
			mouth:
				act?.kind === "roar"
					? Math.sin(clamp(act.t / 1.3, 0, 1) * Math.PI) ** 0.5
					: this.charge > 0
						? 0.35
						: 0,
			raise: this.raise(),
			flail: this.flail(),
			roll: this.roll,
		});
		this.antic?.draw(draw);
		if (tossing) {
			// Up and back down into the hand, spinning; a miss lands on the head.
			const q = (act.t - 0.2) / 1.1;
			const across = act.miss ? -q * 9 : 0;
			drawAxe(draw, [across - 0.4, -120 * q * (1 - q) - 2.1], -q * TAU * 3);
		}
		if (this.thrownAxe !== undefined) polygons.push(...thrown(this.thrownAxe));
		this.eyes(sprites, form.face.eyes);
		return { polygons, sprites };
	}

	// How high the viking raises its axe arm: overhead in a slam, back for a
	// throw, up for a toss.
	private raise(): number {
		if (this.form !== "viking") return 0;
		const act = this.act;
		if (this.mover.slam !== "none") return -2.1;
		if (this.windUp > 0) return 1.1 * ease(1 - this.windUp / WIND_UP);
		if (act?.kind !== "toss") return 0;
		if (act.t < 0.2) return act.t / 0.2;
		if (act.t < 1.3) return 1;
		return Math.max(0, 1 - (act.t - 1.3) / 0.3);
	}

	private eyes(sprites: Sprite[], places: readonly Point[]) {
		const asleep = this.act?.kind === "sleep";
		const look: EyeLook =
			asleep || (this.blink > 0 && this.mood !== "dizzy") ? "blink" : this.mood;
		const facing = this.mover.facing;
		const lx = Math.round(this.look[0] * 0.8);
		const ly = Math.round(this.look[1] * 0.8);
		for (const [k, eye] of eyePlaces(places).entries()) {
			const [x, y] = this.place(eye, offsetAt(this.skin, this.outline, eye));
			sprites.push({
				rows: eyeRows(look, k === 1),
				x: x + lx * facing,
				y: y + ly,
				flip: facing < 0,
			});
		}
	}

	// Stars that circle a dizzy Yap's head, in the world.
	stars(): Point[] {
		if (this.mood !== "dizzy") return [];
		const [x, y] = this.place([0, -23]);
		return [0, 1, 2].map((k): Point => {
			const angle = this.t * 5 + (k * TAU) / 3;
			return [
				Math.round(x + Math.cos(angle) * 6),
				Math.round(y + Math.sin(angle) * 1.6),
			];
		});
	}
}
