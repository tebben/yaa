// What Yap's antics leave about the window: litter that flies, bounces and
// lies where it lands for a while; things thrown at the screen, which grow as
// they come, crack the glass or stick to it, and slide down it; smoke and
// other clouds that drift and spread; the notes of a street organ; and shouts
// such as YEET!.
import {
	between,
	clamp,
	ease,
	lerp,
	type Point,
	type Random,
	type Rgb,
} from "../math.ts";
import type { Polygon } from "../raster.ts";
import { surfaceBelow, type World } from "../world.ts";
import type { Thing } from "./items.ts";

// How long litter lies before it goes, blinking for the last stretch.
export const LITTER_TIME = 20;
const BLINK_TIME = 2;
const GRAVITY = 700;
// A can at the screen: how long it takes to come, and how big it gets.
const COMING = 0.5;
const NEAREST = 7;
export const CRACK_LIFE = 3;
const SHOUT_LIFE = 1.4;
export const NOTE_LIFE = 1.8;

export type Trash = {
	thing: Thing;
	left: number;
	x: number;
	y: number;
	vx: number;
	vy: number;
	angle: number;
	spin: number;
	// How near the screen, as a scale: 1 in the window, more as it comes.
	z: number;
	phase: "fly" | "lying" | "coming" | "stuck" | "sliding";
	age: number;
	// Where a thing thrown at the screen hits it, and what then: whether
	// the glass cracks, how long it sticks there, and how fast it slides
	// down after, 1 as a can does.
	from: Point;
	to: Point;
	glass: Glass;
};

export type Glass = {
	readonly crack: boolean;
	readonly stick: number;
	readonly slide: number;
};

const CAN_ON_GLASS: Glass = { crack: true, stick: 0, slide: 1 };

// The smoke of a cigarette, unless tinted, as a fart is.
export type Puff = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	radius: number;
	grow: number;
	// How thick it is at its thickest, 0 to 1.
	thick: number;
	age: number;
	life: number;
	tint?: Rgb;
};

export type Crack = {
	x: number;
	y: number;
	age: number;
	lines: readonly (readonly [Point, Point])[];
};

export type Note = { x: number; y: number; age: number; sway: number };

export type Shout = { text: string; x: number; y: number; age: number };

// What happened this step, to sound and shake.
export type MessEvent =
	| { kind: "hit"; x: number; y: number; crack: boolean }
	| { kind: "land"; thing: Thing };

// Jagged lines out from a point, as of glass hit hard.
const crackLines = (random: Random, x: number, y: number) => {
	const lines: (readonly [Point, Point])[] = [];
	const rays = 7;
	for (let k = 0; k < rays; k++) {
		let angle = (k / rays) * Math.PI * 2 + between(random, -0.3, 0.3);
		let at: Point = [x, y];
		const pieces = 2 + Math.floor(random() * 3);
		for (let p = 0; p < pieces; p++) {
			const length = between(random, 4, 9);
			const next: Point = [
				at[0] + Math.cos(angle) * length,
				at[1] + Math.sin(angle) * length,
			];
			lines.push([at, next]);
			at = next;
			angle += between(random, -0.5, 0.5);
		}
	}
	return lines;
};

export class Mess {
	trash: Trash[] = [];
	puffs: Puff[] = [];
	cracks: Crack[] = [];
	notes: Note[] = [];
	shouts: Shout[] = [];

	// Throws a thing from x, y.
	toss(
		thing: Thing,
		[x, y]: Point,
		vx: number,
		vy: number,
		spin: number,
		left = 1,
	) {
		this.trash.push({
			thing,
			left,
			x,
			y,
			vx,
			vy,
			angle: 0,
			spin,
			z: 1,
			phase: "fly",
			age: 0,
			from: [x, y],
			to: [x, y],
			glass: CAN_ON_GLASS,
		});
	}

	// Throws a thing at the screen, to hit it at `to`: it cracks the glass
	// and slides down, as a can does, unless `glass` says otherwise.
	atScreen(thing: Thing, from: Point, to: Point, glass = CAN_ON_GLASS) {
		this.trash.push({
			thing,
			left: 1,
			x: from[0],
			y: from[1],
			vx: 0,
			vy: 0,
			angle: 0,
			spin: 9,
			z: 1,
			phase: "coming",
			age: 0,
			from,
			to,
			glass,
		});
	}

	// A gust from x, y along `direction`: litter within `reach` of it flies
	// off that way, faster the nearer it is.
	blow(x: number, y: number, direction: 1 | -1, reach: number, speed: number) {
		for (const trash of this.trash) {
			if (trash.phase !== "lying" && trash.phase !== "fly") continue;
			const ahead = (trash.x - x) * direction;
			const distance = Math.hypot(trash.x - x, trash.y - y);
			if (ahead < -4 || distance > reach) continue;
			const k = 1 - distance / reach;
			trash.phase = "fly";
			trash.vx = direction * speed * (0.5 + k);
			trash.vy = -speed * 0.6 * (0.3 + k);
			trash.spin = direction * 12 * k;
		}
	}

	puff(puff: Omit<Puff, "age">) {
		this.puffs.push({ ...puff, age: 0 });
	}

	note(x: number, y: number, random: Random) {
		this.notes.push({ x, y, age: 0, sway: between(random, 0, Math.PI * 2) });
	}

	shout(text: string, x: number, y: number) {
		this.shouts.push({ text, x, y, age: 0 });
	}

	// Whether anything is left about.
	empty() {
		return (
			this.trash.length +
				this.puffs.length +
				this.cracks.length +
				this.notes.length +
				this.shouts.length ===
			0
		);
	}

	update(dt: number, world: World, random: Random): MessEvent[] {
		const events: MessEvent[] = [];
		this.trash = this.trash.filter((trash) => {
			trash.age += dt;
			return this.move(trash, dt, world, random, events);
		});
		for (const puff of this.puffs) {
			puff.age += dt;
			puff.x += puff.vx * dt;
			puff.y += puff.vy * dt;
			puff.radius += puff.grow * dt;
		}
		this.puffs = this.puffs.filter((puff) => puff.age < puff.life);
		for (const crack of this.cracks) crack.age += dt;
		this.cracks = this.cracks.filter((crack) => crack.age < CRACK_LIFE);
		for (const note of this.notes) {
			note.age += dt;
			note.y -= 22 * dt;
		}
		this.notes = this.notes.filter((note) => note.age < NOTE_LIFE);
		for (const shout of this.shouts) {
			shout.age += dt;
			shout.y -= 8 * dt;
		}
		this.shouts = this.shouts.filter((shout) => shout.age < SHOUT_LIFE);
		return events;
	}

	// Moves a thing on; whether it is still about.
	private move(
		trash: Trash,
		dt: number,
		world: World,
		random: Random,
		events: MessEvent[],
	): boolean {
		switch (trash.phase) {
			case "coming": {
				const k = ease(clamp(trash.age / COMING, 0, 1));
				trash.x = lerp(trash.from[0], trash.to[0], k);
				trash.y =
					lerp(trash.from[1], trash.to[1], k) - Math.sin(k * Math.PI) * 30;
				trash.z = lerp(1, NEAREST, k * k);
				trash.angle += trash.spin * dt;
				if (trash.age < COMING) return true;
				trash.phase = "stuck";
				trash.age = 0;
				trash.vy = 10 * trash.glass.slide;
				trash.spin = between(random, -0.6, 0.6) * trash.glass.slide;
				if (trash.glass.crack)
					this.cracks.push({
						x: trash.x,
						y: trash.y,
						age: 0,
						lines: crackLines(random, trash.x, trash.y),
					});
				events.push({
					kind: "hit",
					x: trash.x,
					y: trash.y,
					crack: trash.glass.crack,
				});
				return true;
			}
			case "stuck":
				if (trash.age >= trash.glass.stick) trash.phase = "sliding";
				return true;
			case "sliding":
				// Down the glass, in front of everything, until it is gone.
				trash.vy += 260 * trash.glass.slide * dt;
				trash.y += trash.vy * dt;
				trash.angle += trash.spin * dt;
				return trash.y - 4 * trash.z < world.floor + 40;
			case "lying": {
				if (trash.age > LITTER_TIME) return false;
				// The panel it lay on moved away: it falls.
				if (surfaceBelow(world, trash.x, trash.y - 2) > trash.y + 1) {
					trash.phase = "fly";
					trash.vy = 0;
				}
				return true;
			}
			case "fly": {
				const top = Math.round(trash.y);
				trash.vy += GRAVITY * dt;
				trash.x += trash.vx * dt;
				trash.y += trash.vy * dt;
				trash.angle += trash.spin * dt;
				if (trash.x < -20 || trash.x > world.width + 20) return false;
				const surface =
					trash.vy > 0 ? surfaceBelow(world, trash.x, top) : world.floor;
				if (trash.y < surface - 1) return true;
				trash.y = surface - 1;
				if (trash.vy > 140) {
					trash.vy *= -0.35;
					trash.vx *= 0.6;
					trash.spin *= 0.5;
					events.push({ kind: "land", thing: trash.thing });
					return true;
				}
				trash.phase = "lying";
				trash.age = 0;
				trash.vx = 0;
				trash.vy = 0;
				trash.angle = trash.thing.onSide
					? Math.PI / 2
					: Math.round(trash.angle / Math.PI) * Math.PI;
				return true;
			}
		}
	}

	// The litter's parts in the world, minus what blinks out at its end.
	polygons(): Polygon[] {
		return this.trash.flatMap((trash) => {
			if (
				trash.phase === "lying" &&
				trash.age > LITTER_TIME - BLINK_TIME &&
				Math.floor(trash.age * 6) % 2 === 1
			)
				return [];
			const c = Math.cos(trash.angle);
			const s = Math.sin(trash.angle);
			// Lying, its bottom rests on what is under it.
			const lift = trash.phase === "lying" ? 1.4 : 0;
			return trash.thing.parts(trash.left).map(({ material, points }) => ({
				material,
				points: points.map(
					([x, y]): Point => [
						trash.x + (x * c - y * s) * trash.z,
						trash.y - lift + (x * s + y * c) * trash.z,
					],
				),
			}));
		});
	}
}
