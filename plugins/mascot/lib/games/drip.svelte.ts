// Drip: the drop falls down an endless dark goo cave lit only by its curl
// tip. Slam or fall through crystal floors for points that grow with each
// one in a row, keep off spikes and thorns, take orbs for light, and stay
// ahead of the dark coming down from above.
import { type Input, NO_INPUT } from "../controller.ts";
import type { Platform, World } from "../world.ts";
import { Yap } from "../yap.ts";
import { CAVE, INK } from "./art.ts";
import {
	bottomOf,
	type Crystal,
	type Digger,
	dig,
	digger,
	type Rock,
	START_Y,
	type Thing,
} from "./drip-map.ts";
import {
	FIELD_H,
	FIELD_W,
	type GameState,
	hash,
	type Line,
	type Pop,
	SHAFT_W,
	SHAFT_X,
} from "./field.ts";
import type { Game } from "./game.svelte.ts";
import { type Effect, moveSound } from "./sound.svelte.ts";

// Where the camera keeps Yap's feet, from the top of the field: high, so
// there is room to see what comes.
const VIEW_Y = 48;
const HEARTS = 5;
// How far the curl tip lights the cave, and more for a while after an orb.
const LIGHT = 54;
const ORB_LIGHT = 18;
// A 4 by 4 ordered dither, for the light's steps.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// How dark each step of the light is.
const SHADE = [0, 90, 160, 210, 238];

type Shard = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	age: number;
	pale: boolean;
};

export class Drip implements Game {
	readonly yap: Yap;
	readonly seed: number;
	state: GameState = "ready";
	t = 0;
	cam = 0;
	hearts = HEARTS;
	readonly maxHearts = HEARTS;
	invuln = 0;
	overFor = 0;
	reason = "";
	pops: Pop[] = [];
	points = 0;
	combo = 0;
	bestCombo = 0;
	orbs = 0;
	crystals = 0;
	// How much brighter the light still is after an orb, 1 to 0.
	private glow = 0;
	// The dark's edge, in world y.
	private dark = -90;
	private things: Thing[] = [];
	private shards: Shard[] = [];
	private readonly digger: Digger;
	private image: ImageData | undefined;

	constructor(seed: number) {
		this.seed = seed;
		this.digger = digger(seed);
		this.extend();
		this.yap = new Yap(this.world(), Math.random, SHAFT_W / 2);
		this.yap.mover.y = START_Y;
		this.yap.setControlled(true);
	}

	get depth() {
		return Math.max(
			0,
			Math.floor((this.yap.mover.y + this.cam - START_Y) / 10),
		);
	}

	get score() {
		return this.depth * 10 + this.points;
	}

	detail() {
		return `${this.depth} m ×${this.bestCombo}`;
	}

	hud(): readonly (readonly [string, string, string])[] {
		return [
			["DEPTH", `${this.depth} M`, INK.cyan],
			["SCORE", String(this.score), INK.yellow],
			["COMBO", `×${this.combo}`, INK.purple],
		];
	}

	ready(): readonly Line[] {
		return [
			["↓", "DROP IN"],
			["← →", "STEER"],
			["↓ IN THE AIR", "SLAM"],
			["HOLD ↑", "FLOAT"],
			["E", "WHIP"],
			["ESC", "PAUSE"],
		];
	}

	stats(): readonly Line[] {
		return [
			["DEPTH", `${this.depth} M`],
			["CRYSTALS", String(this.crystals)],
			["ORBS", String(this.orbs)],
			["BEST COMBO", `×${this.bestCombo}`],
		];
	}

	update(dt: number, input: Input, sound: (effect: Effect) => void) {
		this.t += dt;
		const yap = this.yap;
		const m = yap.mover;
		this.pops = this.pops.filter((pop) => this.t - pop.t < 0.9);
		for (const s of this.shards) {
			s.x += s.vx * dt;
			s.y += s.vy * dt;
			s.vy += 260 * dt;
			s.age += dt;
		}
		this.shards = this.shards.filter((s) => s.age < 0.9);
		if (this.state === "over") {
			this.overFor += dt;
			yap.update(dt, NO_INPUT);
			return;
		}
		const before = m.y;
		const slamming = m.slam !== "none";
		yap.setWorld(this.world());
		for (const event of yap.update(dt, input)) {
			const effect = moveSound(event);
			if (effect !== undefined) sound(effect);
		}
		for (const cue of yap.takeCues()) sound(cue);
		// Holding up spreads the goo: Yap floats down slowly, to steer.
		if (input.y === -1 && m.slam === "none" && m.vy > 60)
			m.vy = Math.max(60, m.vy - 1400 * dt);
		if (this.state === "ready") {
			if (m.y <= START_Y - this.cam + 2) return;
			this.state = "play";
		}
		this.invuln = Math.max(0, this.invuln - dt);
		this.glow = Math.max(0, this.glow - dt / 3);
		for (const thing of this.things) {
			if (thing.kind !== "crystal" || thing.broken) continue;
			const y = thing.y - this.cam;
			const through = before <= y && m.y > y;
			const slammed = slamming && m.grounded && m.y === y;
			if (through || slammed) this.smash(thing, slammed, sound);
		}
		const rock = this.standingOn();
		if (rock !== undefined || m.wall !== 0) this.breakCombo();
		if (rock?.spikes === true) this.hurt("Spiked.", sound);
		const feet = m.y + this.cam;
		for (const thing of this.things) {
			if (
				thing.kind === "thorns" &&
				m.wall === thing.side &&
				feet > thing.y1 &&
				feet - 16 < thing.y2
			)
				this.hurt("Thorned.", sound);
		}
		this.collect(sound);
		if (m.y > VIEW_Y) {
			const dy = m.y - VIEW_Y;
			yap.shift(dy);
			this.cam += dy;
		}
		// The dark comes down faster the deeper Yap is, and is never far
		// behind.
		const speed = 8 + Math.min(40, this.cam * 0.006);
		this.dark = Math.max(this.dark + speed * dt, feet - 160);
		if (this.dark >= feet - 20) this.hurt("Swallowed by the dark.", sound);
		this.extend();
	}

	// The world as Yap sees it, in view pixels: the starting ledge, rock that
	// holds even when dropping, and crystal floors Yap can drop through.
	private world(): World {
		const platforms: Platform[] = [];
		if (this.cam < 120)
			platforms.push({ x1: 0, x2: SHAFT_W, y: START_Y - this.cam });
		for (const thing of this.things) {
			if (thing.kind === "rock")
				platforms.push({
					x1: thing.x1,
					x2: thing.x2,
					y: thing.y - this.cam,
					solid: true,
				});
			if (thing.kind === "crystal" && !thing.broken)
				platforms.push({ x1: 0, x2: SHAFT_W, y: thing.y - this.cam });
		}
		return {
			width: SHAFT_W,
			floor: Number.POSITIVE_INFINITY,
			platforms,
		};
	}

	// Digs the cave a little below the view and forgets what is far above.
	private extend() {
		this.things.push(...dig(this.digger, this.cam + FIELD_H + 80));
		this.things = this.things.filter(
			(thing) => bottomOf(thing) > this.cam - 60,
		);
	}

	private standingOn() {
		const m = this.yap.mover;
		if (!m.grounded) return undefined;
		return this.things.find(
			(thing): thing is Rock =>
				thing.kind === "rock" &&
				thing.y - this.cam === m.y &&
				m.x + 4 > thing.x1 &&
				m.x - 4 < thing.x2,
		);
	}

	private breakCombo() {
		if (this.combo > 1) this.pop("COMBO LOST");
		this.combo = 0;
	}

	private smash(
		crystal: Crystal,
		slammed: boolean,
		sound: (effect: Effect) => void,
	) {
		const yap = this.yap;
		const m = yap.mover;
		crystal.broken = true;
		this.combo++;
		this.bestCombo = Math.max(this.bestCombo, this.combo);
		this.crystals++;
		const gain = 50 * this.combo;
		this.points += gain;
		this.pop(this.combo > 1 ? `+${gain} ×${this.combo}` : `+${gain}`);
		yap.shake = Math.max(yap.shake, 2.5);
		sound("crystal");
		if (slammed) {
			// Through, but not so fast that the next thing comes unseen.
			m.grounded = false;
			m.vy = 140;
		} else {
			const y = crystal.y - this.cam;
			yap.rings.push({ x: m.x, y, age: 0, full: true, flat: true });
		}
		for (let k = 0; k < 22; k++) {
			this.shards.push({
				x: m.x + (Math.random() - 0.5) * 40,
				y: crystal.y,
				vx: (Math.random() - 0.5) * 160,
				vy: -40 - Math.random() * 120,
				age: Math.random() * 0.2,
				pale: Math.random() < 0.5,
			});
		}
	}

	// Orbs Yap touches or whips light the cave brighter for a while.
	private collect(sound: (effect: Effect) => void) {
		const [mx, my] = this.yap.middle();
		for (const thing of this.things) {
			if (thing.kind !== "orb" || thing.taken) continue;
			const y = thing.y - this.cam;
			const near = Math.hypot(mx - thing.x, my - y) < 9;
			const whipped = this.yap.trail.some(
				(ghost) => Math.hypot(ghost.x - thing.x, ghost.y - y) < 6,
			);
			if (!near && !whipped) continue;
			thing.taken = true;
			this.orbs++;
			this.points += 25;
			this.glow = 1;
			sound("orb");
			this.pops.push({ text: "+25", x: thing.x, y: thing.y, t: this.t });
		}
	}

	private pop(text: string) {
		const m = this.yap.mover;
		this.pops.push({ text, x: m.x, y: m.y + this.cam - 24, t: this.t });
	}

	private hurt(reason: string, sound: (effect: Effect) => void) {
		if (this.invuln > 0) return;
		const yap = this.yap;
		const m = yap.mover;
		this.hearts--;
		this.invuln = 1.6;
		this.combo = 0;
		yap.feel("dizzy", 1.2);
		yap.shake = 3;
		if (m.wall !== 0) m.vx = -m.wall * 140;
		m.vy = -170;
		m.grounded = false;
		m.slam = "none";
		if (this.hearts > 0) {
			sound("hurt");
			return;
		}
		this.state = "over";
		this.reason = reason;
		sound("over");
	}

	// The cave and what is in it.
	drawWorld(c: CanvasRenderingContext2D) {
		const cam = this.cam;
		c.fillStyle = CAVE.back;
		c.fillRect(0, 0, FIELD_W, FIELD_H);
		this.drawFar(c);
		this.drawWalls(c);
		for (const thing of this.things) {
			if (thing.kind === "rock") this.drawRock(c, thing);
			else if (thing.kind === "crystal" && !thing.broken) {
				const y = thing.y - cam;
				c.fillStyle = CAVE.crystal[0];
				c.fillRect(SHAFT_X, y, SHAFT_W, 4);
				c.fillStyle = CAVE.crystal[1];
				c.fillRect(SHAFT_X, y, SHAFT_W, 1);
				c.fillStyle = CAVE.crystal[2];
				for (let x = 3; x < SHAFT_W; x += 9)
					c.fillRect(SHAFT_X + x + ((thing.y + x) % 4), y + 1, 2, 1);
				c.fillStyle = CAVE.crystal[3];
				c.fillRect(SHAFT_X, y + 3, SHAFT_W, 1);
			} else if (thing.kind === "thorns") {
				const wall = thing.side < 0 ? SHAFT_X : SHAFT_X + SHAFT_W - 1;
				for (let y = thing.y1 - cam; y < thing.y2 - cam; y += 5) {
					c.fillStyle = CAVE.rock[2];
					c.fillRect(thing.side < 0 ? wall : wall - 2, y, 3, 3);
					c.fillStyle = INK.red;
					c.fillRect(thing.side < 0 ? wall + 3 : wall - 3, y + 1, 1, 1);
				}
			}
		}
	}

	// Stalactites far behind the shaft, moving at half the speed.
	private drawFar(c: CanvasRenderingContext2D) {
		const far = this.cam * 0.5;
		c.fillStyle = CAVE.far;
		for (let i = -1; i < 9; i++) {
			const band = Math.floor(far / 24) + i;
			const y = band * 24 - far;
			for (let k = 0; k < 3; k++) {
				const x = SHAFT_X + Math.floor(hash(band * 7 + k) * SHAFT_W);
				const h = 4 + Math.floor(hash(band * 13 + k) * 10);
				for (let j = 0; j < h; j++) {
					const left = Math.floor((h - j) / 4);
					c.fillRect(
						x - left,
						Math.round(y + j),
						1 + Math.floor((h - j) / 2),
						1,
					);
				}
			}
		}
	}

	// The rock either side, speckled, and its uneven lip.
	private drawWalls(c: CanvasRenderingContext2D) {
		const cam = this.cam;
		for (const [x0, x1] of [
			[0, SHAFT_X],
			[SHAFT_X + SHAFT_W, FIELD_W],
		] as const) {
			c.fillStyle = CAVE.wall[0];
			c.fillRect(x0, 0, x1 - x0, FIELD_H);
			for (let y = 0; y < FIELD_H; y += 2) {
				const row = Math.floor((y + cam) / 2);
				for (let k = 0; k < 2; k++) {
					const x = x0 + Math.floor(hash(row * 31 + k + x0) * (x1 - x0));
					c.fillStyle =
						hash(row * 17 + k + x0) < 0.5 ? CAVE.wall[1] : CAVE.wall[2];
					c.fillRect(x, y - ((y + cam) % 2), 3, 2);
				}
			}
		}
		c.fillStyle = CAVE.lip;
		for (let y = 0; y < FIELD_H; y++) {
			const row = y + cam;
			const bulge = Math.round(
				Math.sin(row * 0.09) * 1.2 + hash(row >> 2) * 1.4,
			);
			c.fillRect(SHAFT_X - 2 - bulge, y, 2 + bulge, 1);
			c.fillRect(SHAFT_X + SHAFT_W, y, 2 + bulge, 1);
		}
	}

	private drawRock(c: CanvasRenderingContext2D, rock: Rock) {
		const y = rock.y - this.cam;
		const x = SHAFT_X + rock.x1;
		const w = rock.x2 - rock.x1;
		c.fillStyle = CAVE.rock[0];
		c.fillRect(x, y, w, 6);
		c.fillStyle = CAVE.rock[1];
		c.fillRect(x, y, w, 1);
		c.fillStyle = CAVE.rock[2];
		c.fillRect(x, y + 5, w, 1);
		if (!rock.spikes) return;
		c.fillStyle = CAVE.spike;
		for (let sx = x + 1; sx + 3 <= x + w; sx += 4) {
			c.fillRect(sx + 1, y - 3, 1, 1);
			c.fillRect(sx, y - 2, 3, 2);
		}
	}

	// Over Yap: the dark, lit around the curl tip in dithered steps, the goo
	// coming down, and what glows through it: orbs, fungus, shards.
	drawGlow(c: CanvasRenderingContext2D) {
		this.drawDark(c);
		const cam = this.cam;
		for (let y = 0; y < FIELD_H; y += 6) {
			const row = Math.floor((y + cam) / 6);
			if (hash(row * 5) > 0.35) continue;
			const left = hash(row * 11) < 0.5;
			const x = left
				? SHAFT_X - 4 - Math.floor(hash(row) * 10)
				: SHAFT_X + SHAFT_W + 3 + Math.floor(hash(row) * 10);
			const top = row * 6 - cam;
			c.globalAlpha = 0.25 + 0.2 * Math.sin(this.t * 2 + row);
			c.fillStyle = CAVE.fungus;
			c.fillRect(x, top, 2, 1);
			c.fillRect(x + (left ? -1 : 1), top + 1, 1, 1);
		}
		c.globalAlpha = 1;
		for (const thing of this.things) {
			if (thing.kind === "crystal" && !thing.broken) {
				c.fillStyle = CAVE.crystal[4];
				c.fillRect(SHAFT_X, thing.y - cam, SHAFT_W, 1);
			}
			if (thing.kind !== "orb" || thing.taken) continue;
			const x = SHAFT_X + Math.round(thing.x);
			const y = Math.round(
				thing.y - cam + Math.sin(this.t * 3 + thing.x) * 1.2,
			);
			// A round glowing bead: a soft halo, a body and a highlight.
			c.fillStyle = CAVE.orb[0];
			c.fillRect(x - 2, y - 3, 6, 8);
			c.fillRect(x - 3, y - 2, 8, 6);
			c.fillStyle = CAVE.orb[1];
			c.fillRect(x - 1, y - 2, 4, 6);
			c.fillRect(x - 2, y - 1, 6, 4);
			c.fillStyle = CAVE.orb[2];
			c.fillRect(x - 1, y - 1, 3, 3);
			c.fillStyle = CAVE.orb[3];
			c.fillRect(x - 1, y - 1, 1, 1);
		}
		for (const s of this.shards) {
			c.globalAlpha = 1 - s.age / 0.9;
			c.fillStyle = s.pale ? CAVE.shard[1] : CAVE.shard[0];
			c.fillRect(
				Math.round(SHAFT_X + s.x),
				Math.round(s.y - cam),
				1,
				s.pale ? 1 : 2,
			);
		}
		c.globalAlpha = 1;
	}

	private drawDark(c: CanvasRenderingContext2D) {
		this.image ??= c.createImageData(FIELD_W, FIELD_H);
		const data = this.image.data;
		const [tx, ty] = this.yap.place([2.5, -20.4]);
		const lx = SHAFT_X + tx;
		const radius = LIGHT + ORB_LIGHT * this.glow;
		const edge = this.dark - this.cam;
		const [dr, dg, db] = CAVE.dark;
		const [gr, gg, gb] = CAVE.goo;
		for (let x = 0; x < FIELD_W; x++) {
			// The goo's edge drips, longer here and there.
			const drip =
				2 +
				hash(x * 3 + Math.floor(this.t * 0.7)) * 5 +
				Math.sin(this.t * 2 + x) * 1.5;
			const goo = edge + (hash(x) < 0.2 ? drip * 2 : drip * 0.4);
			for (let y = 0; y < FIELD_H; y++) {
				const i = (y * FIELD_W + x) * 4;
				if (y < goo) {
					data[i] = gr;
					data[i + 1] = gg;
					data[i + 2] = gb;
					data[i + 3] = 250;
					continue;
				}
				const d = Math.hypot(x - lx, y - ty) / radius;
				const dither = (BAYER[(y % 4) * 4 + (x % 4)] ?? 0) / 16;
				const step = Math.round(Math.max(0, d - 0.55) * 4.2 + dither - 0.5);
				data[i] = dr;
				data[i + 1] = dg;
				data[i + 2] = db;
				data[i + 3] = SHADE[Math.min(4, Math.max(0, step))] ?? 238;
			}
		}
		c.putImageData(this.image, 0, 0);
	}
}
