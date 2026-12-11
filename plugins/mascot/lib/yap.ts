// Yap: the controller moves it, and everything else here is how it looks
// doing so: squash and stretch, the goo, the face, a transformation's flow,
// being picked up and thrown, and splatting. Units are art pixels.
import {
	ACTIVITIES,
	type Activity,
	type Plan,
	resting,
	think,
} from "./brain.ts";
import {
	HALF_WIDTH,
	HEIGHT,
	type Input,
	keepInside,
	type MoveEvent,
	type Mover,
	mover,
	step,
} from "./controller.ts";
import { type EyeLook, eyePlaces, eyeRows, type Mood } from "./eyes.ts";
import {
	type Draw,
	FORMS,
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
// The scarf's tail: how many links, and how far apart.
const ROPE_LINKS = 11;
const ROPE_GAP = 1.25;

type Link = { x: number; y: number; px: number; py: number };

type Morph = {
	from: readonly Point[];
	to: readonly Point[];
	t: number;
	was: FormId;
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

export class Yap {
	world: World;
	readonly random: Random;
	readonly mover: Mover;
	state: YapState = "normal";
	form: FormId = HOME_FORM;
	mood: Mood = "idle";
	moodUntil = 0;
	// Seconds since Yap appeared.
	t = 0;
	controlled = false;
	activity: Activity = ACTIVITIES.chill;
	bubble: Bubble | undefined;
	particles: Particle[] = [];
	shake = 0;
	// The pointer, to look at.
	pointer: Point | undefined;
	outline: readonly Point[] = FORMS[HOME_FORM].outline;
	readonly skin: Skin = skin(FORMS[HOME_FORM].outline);
	private plan: Plan = resting(1);
	private morph: Morph | undefined;
	private held: Held | undefined;
	private stuck: { t: number; side: 1 | -1 } | undefined;
	private rope: Link[] = [];
	private phase = 0;
	private squash = 0;
	private squashSpeed = 0;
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

	// Long enough to read, however short; never so long it hangs about.
	say(lines: readonly string[]) {
		const text = oneOf(this.random, lines);
		const lasting = clamp(1.4 + text.length * 0.07, 2.6, 6);
		this.bubble = { text, from: this.t, until: this.t + lasting };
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
	}

	// Takes the player's input, or gives control back to Yap.
	setControlled(controlled: boolean) {
		this.controlled = controlled;
		this.plan = resting(1.2);
	}

	transform(form: FormId) {
		if (this.morph !== undefined || form === this.form) return;
		const to = FORMS[form].outline;
		this.morph = { from: this.outline, to, t: 0, was: this.form };
		this.form = form;
		reweigh(this.skin, to);
		pop(this.skin, this.outline, [0, -8], 40, this.mover.facing);
		this.squash = -0.25;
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
	}

	// One step of `dt` seconds; `input` is the player's while controlled.
	// What Yap did on its own feet, for a game to score or sound.
	update(dt: number, input: Input): readonly MoveEvent[] {
		this.t += dt;
		if (
			this.mood !== "idle" &&
			this.t > this.moodUntil &&
			this.state !== "held"
		) {
			this.mood = "idle";
		}
		this.shake *= Math.exp(-10 * dt);
		this.swing *= Math.exp(-7 * dt);
		if (Math.abs(this.swing) < 0.02) this.swing = 0;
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
		if (this.bubble !== undefined && this.t > this.bubble.until) {
			this.bubble = undefined;
		}
		return events;
	}

	private updateNormal(dt: number, player: Input) {
		const m = this.mover;
		let input = player;
		let pace = FORMS[this.form].pace ?? 1;
		if (!this.controlled) {
			const thought = think(
				this.plan,
				m,
				this.world,
				this.random,
				this.activity,
				this.t,
				dt,
			);
			this.plan = thought.plan;
			input = thought.input;
			pace *= thought.pace;
		}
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
					this.stretch(event.x === 0 ? -0.3 : 0.25);
					this.shake = Math.max(this.shake, 1.5);
					break;
				case "land":
					this.land(event.speed);
					break;
				case "wall":
					// Zoomies into a wall: bonk. The player's Yap just stops.
					if (!this.controlled && event.speed > 200) {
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
		return events;
	}

	// The art pixel column of the window's side.
	private side(side: 1 | -1) {
		return side > 0 ? this.world.width - 1 : 0;
	}

	private stretch(amount: number) {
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
		if (y - HEIGHT < 0) {
			y = HEIGHT;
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
			this.outline = FORMS[this.form].outline;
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
		const scarf = FORMS[this.form].scarf;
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

	// How the dino's tiny arms turn: flailing as it runs, up in the air, and
	// a twitch now and then when it stands.
	private flail(): number {
		if (this.running()) return Math.sin(this.phase * 2) * 0.8;
		if (!this.mover.grounded) return -0.9;
		return (
			Math.sin(this.t * 1.3) * 0.12 +
			(Math.sin(this.t * 0.37) > 0.92 ? -0.5 : 0)
		);
	}

	private updatePose(dt: number) {
		const m = this.mover;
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
		this.blinkIn -= dt;
		if (this.blinkIn < 0) {
			this.blink = 0.12;
			this.blinkIn = between(this.random, 2, 5);
		}
		this.blink -= dt;
		let lx = 0.5;
		let ly = 0;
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

	// A point of the form, in the world: squashed, leaning into a run,
	// bobbing, rotated while flying, and moved by `offset`.
	place(point: Point, offset: Point = [0, 0]): Point {
		const m = this.mover;
		let x = point[0] * m.facing * (1 + this.squash);
		let y = point[1] * (1 - this.squash);
		x += clamp(m.vx / 300, -0.6, 0.6) * -y * 0.12;
		if (this.running()) {
			y += -Math.abs(Math.sin(this.phase)) * 0.96 * (y < -2 ? 1 : 0.3);
		}
		if (this.rot !== 0) {
			const c = Math.cos(this.rot);
			const s = Math.sin(this.rot);
			const dy = y + 8;
			[x, y] = [x * c - dy * s, -8 + x * s + dy * c];
		}
		return [Math.round(m.x) + x + offset[0], Math.round(m.y) + y + offset[1]];
	}

	// Yap's middle in the world, for its light and its speech.
	middle(): Point {
		return this.place([0, -9]);
	}

	// What to draw: polygons back to front, then the eyes.
	picture(): { polygons: Polygon[]; sprites: Sprite[] } {
		const form = FORMS[this.form];
		const m = this.mover;
		const polygons: Polygon[] = [];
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
						this.place(turn ? turn(point) : point, offset),
					),
				});
			},
			rotated: (pivot, angle, inside) => {
				const c = Math.cos(angle);
				const s = Math.sin(angle);
				turn = ([x, y]) => [
					pivot[0] + (x - pivot[0]) * c - (y - pivot[1]) * s,
					pivot[1] + (x - pivot[0]) * s + (y - pivot[1]) * c,
				];
				inside();
				turn = undefined;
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
				const [x, y] = this.place(point);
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
			const was = FORMS[morph.was].face;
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
		form.extra?.(draw, { swing: this.swing, flail: this.flail() });
		this.eyes(sprites, form.face.eyes);
		return { polygons, sprites };
	}

	private eyes(sprites: Sprite[], places: readonly Point[]) {
		const look: EyeLook =
			this.blink > 0 && this.mood !== "dizzy" ? "blink" : this.mood;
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
