// Warp: Yap rides a hoverboard down an endless tunnel, faster and faster,
// as any form. Hazards rush up from the far end: jump, duck, steer, dash
// through crystal; rings lead the way through, each in a row chiming higher
// and filling the warp meter; full, it throws Yap into hyperspace, smashing
// all in its way. Portals lead into new zones, each a different tunnel.
import { type Input, NO_INPUT, pressedSince } from "../controller.ts";
import type { FormId } from "../forms.ts";
import { approach, type Point } from "../math.ts";
import type { World } from "../world.ts";
import { Yap } from "../yap.ts";
import { INK, rainbow, tint, WARP, WARP_ZONES, type WarpZone } from "./art.ts";
import {
	FIELD_H,
	FIELD_W,
	type GameState,
	type Line,
	type Pop,
	SHAFT_W,
	SHAFT_X,
} from "./field.ts";
import { drawText } from "./font.svelte.ts";
import type { Game } from "./game.svelte.ts";
import { type Effect, moveSound } from "./sound.svelte.ts";
import {
	type Banner,
	drawBanner,
	drawBoard,
	drawMeter,
	drawMote,
	drawPiece,
	drawShadow,
	drawWireframe,
	type Mote,
	NEAREST,
	onFloor,
	type Scene,
} from "./warp-art.svelte.ts";
import {
	boxOf,
	CEILING,
	clearance,
	cruise,
	FLOOR,
	GROUND,
	type Hazard,
	inLava,
	type Layer,
	lay,
	layer,
	middleOf,
	PAD_LENGTH,
	type Piece,
	type Portal,
	RING_REACH,
	type Ring,
	ZONE_KINDS,
} from "./warp-map.ts";
import {
	CLOSE,
	DROP_OUT,
	GO,
	HEART,
	HYPER,
	ringCue,
	SMASH,
	ZONE,
} from "./warp-noises.ts";
import { tunnel } from "./warp-tunnel.svelte.ts";

const HEARTS = 3;
// Rings, near misses and crystals that fill the warp meter.
const METER = 20;
const HYPER_TIME = 4.5;
const HYPER_SPEED = 1.9;
// How far down the tunnel is laid ahead of Yap.
const AHEAD = 1700;
// Closer than this, in pixels, passing a hazard is a near miss.
const NEAR_MISS = 3.5;
// Seconds after a dash, slam or strike that crystal still breaks.
const STRUCK = 0.24;
const VANISH: Point = [FIELD_W / 2, 72];
const MOTES = 520;
// How far past Yap what it passed is still drawn.
const PASSING = 26;

type Blast = { x: number; y: number; age: number; strength: number };

const zoneOf = (zone: number): WarpZone => {
	const found = WARP_ZONES[zone % ZONE_KINDS];
	if (found === undefined) throw new Error(`No zone ${zone}`);
	return found;
};

const REASONS: Readonly<Record<Hazard["kind"] | "lava", string>> = {
	block: "Hit a wall.",
	gate: "Missed the gap.",
	spinner: "Swatted.",
	lava: "Toasted.",
};

export class Warp implements Game {
	readonly yap: Yap;
	readonly seed: number;
	state: GameState = "ready";
	t = 0;
	readonly cam = 0;
	hearts = HEARTS;
	readonly maxHearts = HEARTS;
	invuln = 0;
	overFor = 0;
	reason = "";
	pops: Pop[] = [];
	distance = 0;
	speed = 0;
	points = 0;
	chain = 0;
	bestChain = 0;
	rings = 0;
	crystals = 0;
	nearMisses = 0;
	hypers = 0;
	zone = 0;
	// The warp meter, 0 to METER, and the seconds of hyperspace left.
	private meter = 0;
	private hyper = 0;
	private boost = 0;
	// Seconds the world holds still for a blow; the presses made meanwhile.
	private stop = 0;
	private held: Input | undefined;
	private struck = 0;
	private readonly layer: Layer;
	private pieces: Piece[] = [];
	// Rings taken and hazards smashed, no longer drawn.
	private readonly gone = new WeakSet<Piece>();
	private motes: Mote[] = [];
	private blasts: Blast[] = [];
	private banners: Banner[] = [];
	// What is shown, easing towards what happens.
	private was = 0;
	private fade = 1;
	private warp = 0;
	private split = 0;
	private dim = 0;
	private shake = 0;
	private flash = 0;
	private flashColor: readonly [number, number, number] = WARP.flash;
	private readonly world: World = {
		width: SHAFT_W,
		floor: FLOOR,
		platforms: [],
	};

	constructor(seed: number, form: FormId) {
		this.seed = seed;
		this.layer = layer(seed);
		this.yap = new Yap(this.world, Math.random, SHAFT_W / 2);
		this.yap.setControlled(true);
		this.yap.transform(form);
		for (let k = 0; k < 90; k++)
			this.dust(this.distance + Math.random() * AHEAD);
	}

	get metres() {
		return Math.floor(this.distance / 10);
	}

	get score() {
		return this.metres + this.points;
	}

	// Points a ring or a crystal is worth times this, more the longer the
	// row of rings.
	get multiplier() {
		return Math.min(8, 1 + Math.floor(this.chain / 5));
	}

	detail() {
		return `${this.metres} m`;
	}

	hud(): readonly (readonly [string, string, string])[] {
		return [
			["DIST", `${this.metres} M`, INK.cyan],
			["SCORE", String(this.score), INK.yellow],
			[
				"CHAIN",
				this.multiplier > 1
					? `${this.chain} ×${this.multiplier}`
					: String(this.chain),
				INK.purple,
			],
			["SPEED", String(Math.round(this.speed)), INK.green],
		];
	}

	ready(): readonly Line[] {
		return [
			["← → ↑", "GO"],
			["↑", "JUMP, TWICE"],
			["SHIFT", "DASH"],
			["↓ IN THE AIR", "SLAM"],
			["E", "SPECIAL"],
			["RINGS", "FILL THE WARP"],
		];
	}

	stats(): readonly Line[] {
		return [
			["DISTANCE", `${this.metres} M`],
			["ZONE", String(this.zone + 1)],
			["RINGS", String(this.rings)],
			["BEST CHAIN", String(this.bestChain)],
			["HYPERSPACE", `×${this.hypers}`],
		];
	}

	update(dt: number, given: Input, sound: (effect: Effect) => void) {
		this.t += dt;
		this.pops = this.pops.filter((pop) => this.t - pop.t < 0.9);
		this.settle(dt);
		if (this.stop > 0) {
			// A blow holds everything still; what is pressed meanwhile waits.
			this.stop -= dt;
			this.held =
				this.held === undefined ? given : pressedSince(this.held, given);
			return;
		}
		const input =
			this.held === undefined ? given : pressedSince(this.held, given);
		this.held = undefined;
		const yap = this.yap;
		const m = yap.mover;
		if (this.state === "over") {
			this.overFor += dt;
			this.speed = Math.max(0, this.speed - (this.speed * 2.4 + 30) * dt);
			this.advance(dt);
			yap.update(dt, NO_INPUT);
			return;
		}
		for (const event of yap.update(dt, input)) {
			const effect = moveSound(event);
			if (effect !== undefined) sound(effect);
		}
		for (const cue of yap.takeCues()) sound(cue);
		if (m.y < CEILING) {
			m.y = CEILING;
			m.vy = Math.max(0, m.vy);
		}
		this.struck =
			m.dashTimer > 0 || m.slam !== "none" || yap.strikes().length > 0
				? STRUCK
				: Math.max(0, this.struck - dt);
		this.trail();
		if (this.state === "ready") {
			// Drifting while the player reads the keys, not far.
			this.speed = this.distance < 600 ? 36 : 0;
			this.advance(dt);
			if (
				input.x !== 0 ||
				input.jumpPressed ||
				input.dashPressed ||
				input.specialPressed
			)
				this.go(sound);
			return;
		}
		this.invuln = Math.max(0, this.invuln - dt);
		this.boost = Math.max(0, this.boost - 110 * dt);
		if (this.hyper > 0) {
			this.hyper -= dt;
			if (this.hyper <= 0) this.dropOut(sound);
		}
		const target =
			cruise(this.distance) * (this.hyper > 0 ? HYPER_SPEED : 1) + this.boost;
		this.speed = approach(
			this.speed,
			target,
			(target > this.speed ? 420 : 260) * dt,
		);
		const before = this.distance;
		this.advance(dt);
		for (const piece of this.pieces) {
			if (piece.done || piece.at > this.distance || piece.at <= before)
				continue;
			piece.done = true;
			this.meet(piece, sound);
		}
		this.burn(sound);
		if (this.meter >= METER && this.hyper <= 0) this.startHyper(sound);
		this.lay();
	}

	// Moves down the tunnel at the speed Yap goes, and everything that drifts
	// with it.
	private advance(dt: number) {
		this.distance += this.speed * dt;
		for (const mote of this.motes) {
			mote.x += mote.vx * dt;
			mote.y += mote.vy * dt;
			mote.vy += mote.fall * dt;
			mote.at += mote.vat * dt;
			mote.age += dt;
		}
		this.motes = this.motes.filter(
			(mote) => mote.age < mote.life && mote.at - this.distance > NEAREST,
		);
		let due = this.speed * dt * (this.hyper > 0 ? 0.24 : 0.07);
		while (due > 0 && this.motes.length < MOTES) {
			if (Math.random() < due)
				this.dust(this.distance + AHEAD * (0.35 + Math.random() * 0.65));
			due -= 1;
		}
		if (
			this.zone % ZONE_KINDS === 1 &&
			Math.random() < this.speed * dt * 0.05
		) {
			// Embers rising off the magma's floor.
			this.motes.push({
				x: SHAFT_X + Math.random() * SHAFT_W,
				y: GROUND - 2,
				at: this.distance + 80 + Math.random() * 600,
				vx: (Math.random() - 0.5) * 10,
				vy: -12 - Math.random() * 25,
				vat: 0,
				fall: -8,
				age: 0,
				life: 3,
				color: Math.random() < 0.5 ? WARP.lava[1] : WARP.lava[2],
				size: 2,
				streak: false,
			});
		}
	}

	// A speck far down the tunnel that streams past as Yap rides.
	private dust(at: number) {
		const zone = zoneOf(this.zone);
		const lit = Math.random();
		this.motes.push({
			x: SHAFT_X + 2 + Math.random() * (SHAFT_W - 4),
			y: 14 + Math.random() * (GROUND - 16),
			at,
			vx: 0,
			vy: 0,
			vat: 0,
			fall: 0,
			age: 0,
			life: 30,
			color:
				this.hyper > 0
					? rainbow(Math.random())
					: lit < 0.5
						? WARP.dust[0]
						: lit < 0.8
							? WARP.dust[1]
							: zone.edge,
			size: 1 + Math.random(),
			streak: true,
		});
	}

	// Sparks off the board's jet, left behind as Yap rides on.
	private trail() {
		const m = this.yap.mover;
		if (this.state === "ready" || Math.random() > 0.8) return;
		this.motes.push({
			x: SHAFT_X + m.x - m.facing * 7,
			y: m.y + 1 + Math.random() * 2,
			at: this.distance,
			vx: (Math.random() - 0.5) * 16,
			vy: (Math.random() - 0.3) * 10,
			vat: 0,
			fall: 30,
			age: 0,
			life: 0.6,
			color:
				this.hyper > 0
					? rainbow(this.t * 2)
					: Math.random() < 0.5
						? WARP.board[0]
						: WARP.spark[1],
			size: 1.5,
			streak: false,
		});
	}

	// Sparks thrown out from field (x, y), `at` down the tunnel, drifting
	// with Yap a while before falling behind.
	private burst(
		x: number,
		y: number,
		at: number,
		count: number,
		colors: readonly string[],
		power = 90,
	) {
		for (let k = 0; k < count && this.motes.length < MOTES + 200; k++) {
			const a = Math.random() * Math.PI * 2;
			const speed = power * (0.4 + Math.random() * 0.8);
			this.motes.push({
				x,
				y,
				at,
				vx: Math.cos(a) * speed,
				vy: Math.sin(a) * speed,
				vat: this.speed * (0.55 + Math.random() * 0.35),
				fall: 140,
				age: Math.random() * 0.1,
				life: 0.55 + Math.random() * 0.45,
				color: colors[k % colors.length] ?? WARP.spark[0],
				size: 1 + Math.random() * 2,
				streak: false,
			});
		}
	}

	private lay() {
		this.pieces.push(...lay(this.layer, this.distance + AHEAD));
		this.pieces = this.pieces.filter(
			(piece) =>
				piece.at +
					(piece.kind === "lava"
						? piece.length
						: piece.kind === "pad"
							? PAD_LENGTH
							: 0) >
				this.distance + NEAREST,
		);
	}

	private middle(): Point {
		const m = this.yap.mover;
		return [SHAFT_X + m.x, middleOf(m.y)];
	}

	// The tunnel is laid from where Yap sets off, however long it idled.
	private go(sound: (effect: Effect) => void) {
		this.state = "play";
		this.layer.next += this.distance;
		this.lay();
		this.boost = 160;
		this.flashOf(WARP.flash, 0.55);
		this.split = 0.8;
		this.blast(...this.middle(), 1);
		this.show("GO!", "", 1, INK.green, 3);
		sound(GO);
	}

	private meet(piece: Piece, sound: (effect: Effect) => void) {
		const m = this.yap.mover;
		switch (piece.kind) {
			case "ring":
				this.ring(piece, sound);
				return;
			case "pad":
				if (m.grounded && m.x + 6 > piece.x1 && m.x - 6 < piece.x2) {
					this.boost = 220;
					this.meter += 1;
					this.split = Math.max(this.split, 0.5);
					this.blast(...this.middle(), 0.6);
					this.burst(SHAFT_X + m.x, FLOOR, this.distance, 14, WARP.pad);
					this.pop("BOOST!");
					sound("boost");
				}
				return;
			case "portal":
				this.portal(piece, sound);
				return;
			case "lava":
				return;
			default:
				this.hazard(piece, sound);
		}
	}

	private ring(ring: Ring, sound: (effect: Effect) => void) {
		const [mx, my] = this.middle();
		const near = Math.hypot(mx - SHAFT_X - ring.x, my - ring.y) <= RING_REACH;
		if (!near && this.hyper <= 0) {
			if (!ring.heart) {
				if (this.chain >= 5) this.pop("CHAIN LOST");
				this.chain = 0;
			}
			return;
		}
		this.gone.add(ring);
		this.burst(
			mx,
			my,
			this.distance,
			ring.heart ? 22 : 12,
			ring.heart ? WARP.heart : WARP.spark,
			70,
		);
		if (ring.heart) {
			if (this.hearts < this.maxHearts) {
				this.hearts++;
				this.pop("+♥");
			} else {
				this.points += 100;
				this.pop("+100");
			}
			this.flashOf(WARP.hurt, 0.18);
			sound(HEART);
			return;
		}
		const was = this.multiplier;
		this.chain++;
		this.bestChain = Math.max(this.bestChain, this.chain);
		this.rings++;
		this.points += 10 * this.multiplier;
		if (this.hyper <= 0) this.meter = Math.min(METER, this.meter + 1);
		if (this.multiplier > was) {
			this.pop(`×${this.multiplier}!`);
			this.flashOf(WARP.flash, 0.12);
		}
		sound(ringCue(this.chain));
	}

	private hazard(hazard: Hazard, sound: (effect: Effect) => void) {
		const m = this.yap.mover;
		if (this.hyper > 0) {
			this.smash(hazard, 100, sound);
			return;
		}
		const room = clearance(hazard, boxOf(m.x, m.y), this.t);
		if (room < 0) {
			if (hazard.kind === "block" && hazard.crystal && this.struck > 0) {
				this.crystals++;
				this.meter = Math.min(METER, this.meter + 2);
				this.smash(hazard, 50 * this.multiplier, sound);
				this.stop = 0.06;
				return;
			}
			this.hurt(REASONS[hazard.kind], sound);
			return;
		}
		if (room < NEAR_MISS) {
			this.nearMisses++;
			this.points += 25;
			this.meter = Math.min(METER, this.meter + 1);
			this.split = Math.max(this.split, 0.45);
			this.pop("CLOSE!");
			sound(CLOSE);
		}
	}

	// Breaks a hazard into shards that fly past Yap.
	private smash(
		hazard: Hazard,
		points: number,
		sound: (effect: Effect) => void,
	) {
		const [mx, my] = this.middle();
		this.gone.add(hazard);
		this.points += points;
		this.pop(`+${points}`);
		const colors =
			hazard.kind === "block" && hazard.crystal
				? WARP.crystal.slice(1, 3)
				: [zoneOf(this.zone).edge, zoneOf(this.zone).hot];
		for (let k = 0; k < 34; k++) {
			const x = SHAFT_X + 4 + Math.random() * (SHAFT_W - 8);
			const y = 16 + Math.random() * (GROUND - 18);
			const away = Math.atan2(y - my, x - mx);
			const speed = 40 + Math.random() * 120;
			this.motes.push({
				x,
				y,
				at: this.distance + Math.random() * 8,
				vx: Math.cos(away) * speed,
				vy: Math.sin(away) * speed - 30,
				vat: this.speed * (0.35 + Math.random() * 0.3),
				fall: 200,
				age: 0,
				life: 0.9,
				color: colors[k % colors.length] ?? WARP.spark[0],
				size: 2 + Math.random() * 2,
				streak: false,
			});
		}
		this.blast(mx, my, 1);
		this.shake = Math.max(this.shake, 2.5);
		this.split = Math.max(this.split, 0.7);
		this.flashOf(WARP.flash, 0.2);
		this.yap.shake = Math.max(this.yap.shake, 2);
		sound(SMASH);
	}

	// Lava burns while Yap rides over it on the floor.
	private burn(sound: (effect: Effect) => void) {
		const m = this.yap.mover;
		if (!m.grounded || this.hyper > 0) return;
		for (const piece of this.pieces) {
			if (
				piece.kind === "lava" &&
				piece.at <= this.distance &&
				piece.at + piece.length > this.distance &&
				inLava(piece, m.x)
			) {
				this.burst(SHAFT_X + m.x, FLOOR, this.distance, 16, WARP.lava, 80);
				this.hurt(REASONS.lava, sound);
				return;
			}
		}
	}

	private portal(portal: Portal, sound: (effect: Effect) => void) {
		this.was = this.zone;
		this.zone = portal.zone;
		this.fade = 0;
		const bonus = 250 * portal.zone;
		this.points += bonus;
		this.pop(`+${bonus}`);
		this.flashOf(WARP.flash, 0.85);
		this.split = 1;
		this.blast(...this.middle(), 1.4);
		const zone = zoneOf(this.zone);
		this.show(
			`ZONE ${this.zone + 1}`,
			`${zone.name} - ${zone.hint}`,
			2.6,
			zone.accent,
			2,
		);
		sound(ZONE);
		for (let k = 0; k < 60; k++)
			this.dust(this.distance + Math.random() * AHEAD);
	}

	private startHyper(sound: (effect: Effect) => void) {
		this.hyper = HYPER_TIME;
		this.hypers++;
		this.meter = 0;
		this.invuln = 0;
		this.flashOf(WARP.hyper, 1);
		this.split = 1.6;
		this.shake = 3;
		this.blast(...this.middle(), 1.6);
		this.show("HYPERSPACE!", "SMASH EVERYTHING", 2.2, undefined, 2);
		this.yap.feel("happy", HYPER_TIME);
		sound(HYPER);
	}

	private dropOut(sound: (effect: Effect) => void) {
		this.hyper = 0;
		// A moment to see what comes before anything can hurt.
		this.invuln = 1.2;
		this.flashOf(WARP.flash, 0.6);
		this.split = 0.9;
		this.blast(...this.middle(), 1);
		sound(DROP_OUT);
	}

	private hurt(reason: string, sound: (effect: Effect) => void) {
		if (this.invuln > 0 || this.hyper > 0) return;
		const yap = this.yap;
		const m = yap.mover;
		this.hearts--;
		this.invuln = 1.6;
		this.chain = 0;
		this.boost = 0;
		this.speed *= 0.55;
		yap.feel("dizzy", 1.2);
		yap.shake = 3;
		m.vy = -170;
		m.grounded = false;
		m.slam = "none";
		this.shake = 4;
		this.split = 1.2;
		this.flashOf(WARP.hurt, 0.45);
		this.blast(...this.middle(), 1.2);
		if (this.hearts > 0) {
			sound("hurt");
			return;
		}
		this.state = "over";
		this.reason = reason;
		sound("over");
	}

	private pop(text: string) {
		const m = this.yap.mover;
		this.pops.push({ text, x: m.x, y: m.y - 26, t: this.t });
	}

	private show(
		title: string,
		line: string,
		seconds: number,
		color: string | undefined,
		scale: number,
	) {
		this.banners = [{ title, line, from: this.t, for: seconds, color, scale }];
	}

	private blast(x: number, y: number, strength: number) {
		this.blasts.push({ x, y, age: 0, strength });
	}

	private flashOf(color: readonly [number, number, number], amount: number) {
		this.flashColor = color;
		this.flash = Math.max(this.flash, amount);
	}

	// Eases what is shown towards what is happening.
	private settle(dt: number) {
		this.flash *= Math.exp(-5 * dt);
		this.split = approach(this.split, this.hyper > 0 ? 0.35 : 0, 2.2 * dt);
		this.shake = approach(this.shake, 0, 14 * dt);
		this.warp = approach(
			this.warp,
			this.hyper > 0 ? 1 : 0,
			(this.hyper > 0 ? 3 : 1.4) * dt,
		);
		this.dim = approach(this.dim, this.state === "over" ? 0.7 : 0, 0.9 * dt);
		this.fade = approach(this.fade, 1, 1.1 * dt);
		for (const blast of this.blasts) blast.age += dt;
		this.blasts = this.blasts.filter((blast) => blast.age < 0.7);
		this.banners = this.banners.filter(
			(banner) => this.t - banner.from < banner.for,
		);
	}

	private vanish(): Point {
		const sway = 4 + Math.min(14, this.zone * 3);
		return [
			VANISH[0] +
				Math.sin(this.t * 0.37) * sway +
				Math.sin(this.t * 0.91) * sway * 0.3 +
				(Math.random() - 0.5) * this.shake,
			VANISH[1] +
				Math.sin(this.t * 0.29) * sway * 0.4 +
				(Math.random() - 0.5) * this.shake,
		];
	}

	private scene(): Scene {
		return {
			vanish: this.vanish(),
			distance: this.distance,
			time: this.t,
			speed: this.speed,
			zone: zoneOf(this.zone),
			hyper: this.warp,
			yap: this.middle(),
		};
	}

	// The tunnel, and what is in it further than Yap, far to near.
	drawWorld(c: CanvasRenderingContext2D) {
		const scene = this.scene();
		const screen = tunnel();
		if (screen === undefined) drawWireframe(c, scene);
		screen?.draw({
			vanish: scene.vanish,
			distance: this.distance,
			time: this.t,
			zone: this.zone,
			was: this.was,
			fade: this.fade,
			hyper: this.warp,
			split: this.split,
			dim: this.dim,
			waves: this.blasts.map((blast) => ({
				x: blast.x,
				y: blast.y,
				radius: blast.age * 260,
				strength: blast.strength * (1 - blast.age / 0.7),
			})),
		});
		if (screen !== undefined) c.drawImage(screen.canvas, 0, 0);
		const ahead = this.pieces
			.filter(
				(piece) =>
					!this.gone.has(piece) && (onFloor(piece) || piece.at > this.distance),
			)
			.sort((a, b) => b.at - a.at);
		for (const piece of ahead) if (onFloor(piece)) drawPiece(c, piece, scene);
		for (const piece of ahead) if (!onFloor(piece)) drawPiece(c, piece, scene);
		for (const mote of this.motes)
			if (mote.at > this.distance) drawMote(c, mote, scene);
		const m = this.yap.mover;
		drawShadow(c, m.x, m.y);
		drawBoard(c, m.x, m.y, m.facing, this.t);
	}

	// Over Yap: what has passed it on the way to the eye, hyperspace's
	// streaks, the flash, the banners and the meter.
	drawGlow(c: CanvasRenderingContext2D) {
		c.clearRect(0, 0, FIELD_W, FIELD_H);
		const scene = this.scene();
		// What Yap just passed, fading as it rushes at the eye.
		for (const piece of this.pieces) {
			const z = piece.at - this.distance;
			if (this.gone.has(piece) || onFloor(piece) || z > 0 || z <= -PASSING)
				continue;
			c.globalAlpha = 0.5 * (1 + z / PASSING);
			drawPiece(c, piece, scene);
		}
		c.globalAlpha = 1;
		for (const mote of this.motes)
			if (mote.at <= this.distance) drawMote(c, mote, scene);
		if (this.warp > 0.01) this.drawStreaks(c, scene.vanish);
		if (this.flash > 0.01) {
			c.fillStyle = tint(this.flashColor, Math.min(1, this.flash));
			c.fillRect(0, 0, FIELD_W, FIELD_H);
		}
		for (const banner of this.banners) drawBanner(c, banner, this.t);
		drawMeter(
			c,
			this.meter / METER,
			this.hyper / HYPER_TIME,
			zoneOf(this.zone),
			this.t,
		);
		const zone = zoneOf(this.zone);
		drawText(c, `ZONE ${this.zone + 1}`, FIELD_W - 4, 52, INK.muted, {
			align: "right",
			shadow: INK.shadow,
		});
		drawText(c, zone.name, FIELD_W - 4, 61, zone.accent, {
			align: "right",
			shadow: INK.shadow,
		});
	}

	// Light streaking out from the far end, over everything, in hyperspace.
	private drawStreaks(c: CanvasRenderingContext2D, v: Point) {
		c.lineWidth = 1;
		for (let k = 0; k < 26; k++) {
			const a = Math.random() * Math.PI * 2;
			const from = 20 + Math.random() * 90;
			const length = 20 + Math.random() * 60 * this.warp;
			c.globalAlpha = 0.25 + 0.35 * this.warp * Math.random();
			c.strokeStyle = rainbow(this.t + k / 26, 80);
			c.beginPath();
			c.moveTo(v[0] + Math.cos(a) * from, v[1] + Math.sin(a) * from);
			c.lineTo(
				v[0] + Math.cos(a) * (from + length),
				v[1] + Math.sin(a) * (from + length),
			);
			c.stroke();
		}
		c.globalAlpha = 1;
	}
}
