// The wall-jump tower: climb an endless open tower as any form, ahead of
// goo rising from below. Ledges are jumped up through, ice keeps Yap's speed,
// boost pads throw Yap the way they point, thorns on the walls hurt. Behind
// it, three layers of night sky scroll at their own speeds.
import { type Input, NO_INPUT } from "../controller.ts";
import type { FormId } from "../forms.ts";
import type { World } from "../world.ts";
import { Yap } from "../yap.ts";
import { ART, INK, skyColour } from "./art.ts";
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
import type { Effect } from "./sound.svelte.ts";
import {
	type Boost,
	type Builder,
	build,
	builder,
	GROUND,
	type Ledge,
	type Piece,
	topOf,
} from "./tower-map.ts";

// The camera keeps Yap's feet between these, from the top of the field.
const VIEW_TOP = 84;
const VIEW_BOTTOM = 124;
const HEARTS = 3;
// How far below Yap's feet the goo may fall behind, and how fast it rises
// at the start and at most, in art pixels and art pixels a second.
const GOO_LAG = 110;
const GOO_SPEED = 4;
const GOO_TOP_SPEED = 28;

const pick = <T>(list: readonly T[], index: number): T => {
	const found = list[index];
	if (found === undefined) throw new Error(`No colour ${index}`);
	return found;
};

type Spark = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	age: number;
	color: string;
};

// Bricks for the tower's walls, drawn once: a tile that repeats every
// 100 pixels down.
const BRICK_ROWS = 20;
let bricks: HTMLCanvasElement | undefined;
const brickTile = () => {
	if (bricks !== undefined) return bricks;
	const tile = document.createElement("canvas");
	tile.width = SHAFT_X;
	tile.height = BRICK_ROWS * 5;
	const c = tile.getContext("2d");
	if (c === null) throw new Error("No canvas for the tower's bricks");
	for (let y = 0; y < tile.height; y++) {
		const row = Math.floor(y / 5);
		const offset = row % 2 === 0 ? 0 : 6;
		for (let x = 0; x < tile.width; x++) {
			const seam = (x + offset) % 12 === 0 || y % 5 === 0;
			c.fillStyle = seam
				? ART.mortar
				: pick(
						ART.brick,
						hash(row * 31 + Math.floor((x + offset) / 12)) < 0.5 ? 0 : 1,
					);
			c.fillRect(x, y, 1, 1);
		}
	}
	bricks = tile;
	return tile;
};

// A pixel ellipse, filled row by row.
const blob = (
	c: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	rx: number,
	ry: number,
	color: string,
) => {
	c.fillStyle = color;
	for (let dy = -Math.floor(ry); dy <= Math.floor(ry); dy++) {
		const half = Math.round(
			rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))),
		);
		if (half > 0)
			c.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2, 1);
	}
};

export class Tower implements Game {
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
	// The best height reached, in metres of 10 art pixels.
	height = 0;
	gems = 0;
	boosts = 0;
	wallJumps = 0;
	// The goo's surface, in world y.
	rise = GROUND + 40;
	private pieces: Piece[] = [];
	private sparks: Spark[] = [];
	private readonly builder: Builder;

	constructor(seed: number, form: FormId) {
		this.seed = seed;
		this.builder = builder(seed);
		this.extend();
		this.yap = new Yap(this.world(), Math.random, SHAFT_W / 2);
		this.yap.setControlled(true);
		this.yap.transform(form);
	}

	get score() {
		return this.height * 10 + this.gems * 25;
	}

	detail() {
		return `${this.height} m`;
	}

	hud(): readonly (readonly [string, string, string])[] {
		return [
			["HEIGHT", `${this.height} M`, INK.cyan],
			["SCORE", String(this.score), INK.yellow],
		];
	}

	ready(): readonly Line[] {
		return [
			["↑", "JUMP, TWICE"],
			["← →", "MOVE"],
			["↑ ON A WALL", "WALL JUMP"],
			["SHIFT", "DASH"],
			["ESC", "PAUSE"],
		];
	}

	stats(): readonly Line[] {
		return [
			["HEIGHT", `${this.height} M`],
			["GEMS", String(this.gems)],
			["WALL JUMPS", String(this.wallJumps)],
			["BOOSTS", String(this.boosts)],
		];
	}

	update(dt: number, input: Input, sound: (effect: Effect) => void) {
		this.t += dt;
		const yap = this.yap;
		const m = yap.mover;
		this.pops = this.pops.filter((pop) => this.t - pop.t < 0.9);
		this.sparks = this.sparks
			.map((s) => ({
				...s,
				x: s.x + s.vx * dt,
				y: s.y + s.vy * dt,
				vy: s.vy + 120 * dt,
				age: s.age + dt,
			}))
			.filter((s) => s.age < 0.6);
		if (this.state === "over") {
			this.overFor += dt;
			yap.update(dt, NO_INPUT);
			return;
		}
		const before = m.vx;
		yap.setWorld(this.world());
		for (const event of yap.update(dt, input)) {
			if (event.kind === "wallJump") this.wallJumps++;
			if (
				event.kind === "jump" ||
				event.kind === "airJump" ||
				event.kind === "wallJump" ||
				event.kind === "dash"
			) {
				sound(event.kind);
			}
		}
		if (this.state === "ready") {
			if (m.grounded) return;
			this.state = "play";
		}
		this.invuln = Math.max(0, this.invuln - dt);
		if (this.standingOn()?.ice === true) {
			// Ice keeps the speed Yap had and gives little grip.
			m.vx = before + (m.vx - before) * 0.08;
			if (Math.abs(m.vx) > 40 && Math.random() < 0.4) {
				this.sparks.push({
					x: m.x,
					y: m.y + this.cam,
					vx: -m.vx * 0.2,
					vy: -20,
					age: 0,
					color: ART.spark[0],
				});
			}
		}
		this.touch(dt, sound);
		const feet = m.y + this.cam;
		this.height = Math.max(this.height, Math.floor((GROUND - feet) / 10));
		if (m.y < VIEW_TOP || m.y > VIEW_BOTTOM) {
			const dy = m.y < VIEW_TOP ? m.y - VIEW_TOP : m.y - VIEW_BOTTOM;
			yap.shift(dy);
			this.cam += dy;
		}
		// The goo rises faster the higher Yap has been, and never lags far
		// behind.
		const speed =
			GOO_SPEED + Math.min(GOO_TOP_SPEED - GOO_SPEED, this.height * 0.05);
		this.rise = Math.min(this.rise - speed * dt, feet + GOO_LAG);
		if (this.state === "play" && feet >= this.rise - 2) {
			this.hurt("The goo got you.", sound);
			m.vy = -430;
			m.grounded = false;
		}
		this.extend();
	}

	// The world as Yap sees it: the shaft, the ground and the ledges, in
	// view pixels.
	private world(): World {
		const platforms = this.pieces
			.filter((piece): piece is Ledge => piece.kind === "ledge")
			.map((ledge) => ({ x1: ledge.x1, x2: ledge.x2, y: ledge.y - this.cam }));
		return { width: SHAFT_W, floor: GROUND - this.cam, platforms };
	}

	// Builds the tower a little above the view and forgets what is far below.
	private extend() {
		this.pieces.push(...build(this.builder, this.cam - 70));
		const below = this.cam + FIELD_H + 60;
		this.pieces = this.pieces.filter((piece) => topOf(piece) < below);
	}

	private standingOn() {
		const m = this.yap.mover;
		if (!m.grounded) return undefined;
		return this.pieces.find(
			(piece): piece is Ledge =>
				piece.kind === "ledge" &&
				piece.y - this.cam === m.y &&
				m.x + 4 > piece.x1 &&
				m.x - 4 < piece.x2,
		);
	}

	private near(x: number, y: number) {
		const [mx, my] = this.yap.middle();
		return Math.hypot(mx - x, my - (y - this.cam)) <= 9;
	}

	private touch(dt: number, sound: (effect: Effect) => void) {
		const m = this.yap.mover;
		const feet = m.y + this.cam;
		for (const piece of this.pieces) {
			if (piece.kind === "boost") {
				piece.cool = Math.max(0, piece.cool - dt);
				if (piece.cool === 0 && this.near(piece.x, piece.y))
					this.boost(piece, sound);
			} else if (piece.kind === "gem") {
				if (piece.taken || !this.near(piece.x, piece.y)) continue;
				piece.taken = true;
				this.gems++;
				sound("gem");
				this.pops.push({ text: "+25", x: piece.x, y: piece.y - 6, t: this.t });
			} else if (piece.kind === "thorns") {
				if (m.wall === piece.side && feet > piece.y1 && feet - 16 < piece.y2) {
					this.hurt("Thorned.", sound);
				}
			}
		}
	}

	// Throws Yap up, or up and away from the wall, with its air jump and
	// dash back.
	private boost(pad: Boost, sound: (effect: Effect) => void) {
		const m = this.yap.mover;
		pad.cool = 0.6;
		this.boosts++;
		m.grounded = false;
		m.varJumpTimer = 0;
		m.dashTimer = 0;
		m.vy = pad.dx === 0 ? -430 : -330;
		if (pad.dx !== 0) {
			m.vx = pad.dx * 260;
			m.facing = pad.dx;
			m.wallLock = 0.3;
		}
		m.canDash = true;
		m.airJumps = 1;
		sound("boost");
		for (let k = 0; k < 10; k++) {
			this.sparks.push({
				x: pad.x,
				y: pad.y,
				vx: (Math.random() - 0.5) * 80,
				vy: 20 + Math.random() * 60,
				age: 0,
				color: ART.spark[1],
			});
		}
	}

	private hurt(reason: string, sound: (effect: Effect) => void) {
		if (this.invuln > 0) return;
		const m = this.yap.mover;
		this.hearts--;
		this.invuln = 1.6;
		this.yap.feel("dizzy", 1.2);
		this.yap.shake = 3;
		if (m.wall !== 0) m.vx = -m.wall * 140;
		m.vy = Math.min(m.vy, -170);
		m.grounded = false;
		if (this.hearts > 0) {
			sound("hurt");
			return;
		}
		this.state = "over";
		this.reason = reason;
		sound("over");
	}

	// The sky in three layers behind the tower, then the tower and what is
	// on it.
	drawWorld(c: CanvasRenderingContext2D) {
		const up = Math.max(0, -this.cam);
		this.drawSky(c, up);
		this.drawIslands(c, up * 0.2);
		this.drawClouds(c, up * 0.5);
		this.drawWalls(c);
		const ground = GROUND - this.cam;
		if (ground < FIELD_H) {
			c.fillStyle = ART.grass[0];
			c.fillRect(SHAFT_X, ground, SHAFT_W, FIELD_H - ground);
			c.fillStyle = ART.grass[1];
			c.fillRect(SHAFT_X, ground, SHAFT_W, 1);
		}
		for (const piece of this.pieces) {
			if (piece.kind === "ledge") this.drawLedge(c, piece);
			else if (piece.kind === "thorns") {
				const wall = piece.side < 0 ? SHAFT_X : SHAFT_X + SHAFT_W - 1;
				for (let y = piece.y1 - this.cam; y < piece.y2 - this.cam; y += 5) {
					c.fillStyle = ART.thorn[0];
					c.fillRect(piece.side < 0 ? wall : wall - 2, y, 3, 3);
					c.fillStyle = ART.thorn[1];
					c.fillRect(piece.side < 0 ? wall + 3 : wall - 3, y + 1, 1, 1);
				}
			}
		}
	}

	// Far: the sky, darker towards space the higher Yap is, with stars and
	// a moon that barely move.
	private drawSky(c: CanvasRenderingContext2D, up: number) {
		const space = Math.min(1, up / 4000);
		const sky = (band: number) => skyColour(band, space);
		for (let band = 0; band < 15; band++) {
			c.fillStyle = sky(band);
			c.fillRect(0, band * 10, FIELD_W, 10);
		}
		for (let i = 0; i < 160; i++) {
			const x = Math.floor(hash(i) * FIELD_W);
			const y =
				Math.floor((((hash(i + 300) * 300 + up * 0.04) % 300) + 300) % 300) -
				75;
			if (y < 0 || y >= FIELD_H) continue;
			const bright = hash(i + 7);
			const twinkle = bright < 0.15 && Math.sin(this.t * 2.5 + i * 1.7) > 0.5;
			c.fillStyle = twinkle
				? ART.star[2]
				: bright < 0.5
					? ART.star[0]
					: ART.star[1];
			c.fillRect(x, y, 1, 1);
		}
		const moon = Math.round(30 + up * 0.03);
		if (moon < FIELD_H + 12) {
			// A crescent: the sky takes a bite out of the full moon.
			blob(c, 146, moon, 7, 7, ART.moon);
			blob(c, 149, moon - 1, 6, 6, sky(Math.floor((moon - 1) / 10)));
		}
	}

	// Middle: islands floating far off, with a lit house and a spire.
	private drawIslands(c: CanvasRenderingContext2D, mid: number) {
		const period = 190;
		for (let k = -1; k < 3; k++) {
			const slot = Math.floor(mid / period) - k;
			const y = Math.round(mid - slot * period - 40 + hash(slot * 7) * 40);
			const x = Math.round(SHAFT_X + 8 + hash(slot * 11) * (SHAFT_W - 50));
			const w = 22 + Math.floor(hash(slot * 13) * 16);
			c.fillStyle = ART.island[0];
			for (let row = 0; row < 12; row++) {
				const inset = Math.round(row * row * 0.12 + row * 0.6);
				if (inset * 2 >= w) break;
				c.fillRect(x + inset, y + row, w - inset * 2, 1);
			}
			c.fillStyle = ART.island[1];
			c.fillRect(x, y, w, 1);
			const house = x + 4 + Math.floor(hash(slot * 17) * (w - 12));
			c.fillStyle = ART.island[0];
			c.fillRect(house, y - 5, 6, 5);
			c.fillRect(house + 1, y - 6, 4, 1);
			c.fillRect(house + 2, y - 7, 2, 1);
			c.fillStyle = ART.window;
			c.fillRect(house + 2, y - 3, 2, 2);
			if (hash(slot * 19) < 0.6) {
				const spire = house + 8 < x + w - 3 ? house + 8 : house - 5;
				c.fillStyle = ART.island[0];
				c.fillRect(spire, y - 10, 3, 10);
				c.fillRect(spire + 1, y - 13, 1, 3);
			}
		}
	}

	// Near: clouds drifting past at half speed.
	private drawClouds(c: CanvasRenderingContext2D, near: number) {
		const period = 260;
		for (let k = 0; k < 5; k++) {
			const y = Math.round(((hash(k + 50) * period + near) % period) - 50);
			const x = Math.round(
				((hash(k + 60) * 320 + this.t * (2 + k)) % 320) - 60,
			);
			const w = 14 + Math.floor(hash(k + 70) * 10);
			blob(c, x, y, w, 4, ART.cloud[0]);
			blob(c, x - w / 3, y - 2, w / 2.4, 4, ART.cloud[0]);
			blob(c, x + w / 4, y - 4, w / 2, 5, ART.cloud[0]);
			c.fillStyle = ART.cloud[1];
			c.fillRect(x, y - 9, Math.round(w / 2), 1);
		}
	}

	private drawWalls(c: CanvasRenderingContext2D) {
		const tile = brickTile();
		const offset = ((this.cam % tile.height) + tile.height) % tile.height;
		for (const x of [0, SHAFT_X + SHAFT_W]) {
			for (let y = -offset; y < FIELD_H; y += tile.height)
				c.drawImage(tile, x, y);
		}
		c.fillStyle = ART.wallEdge;
		c.fillRect(SHAFT_X - 1, 0, 1, FIELD_H);
		c.fillRect(SHAFT_X + SHAFT_W, 0, 1, FIELD_H);
	}

	private drawLedge(c: CanvasRenderingContext2D, ledge: Ledge) {
		const y = ledge.y - this.cam;
		const x = SHAFT_X + ledge.x1;
		const w = ledge.x2 - ledge.x1;
		if (ledge.ice) {
			c.fillStyle = ART.ice[1];
			c.fillRect(x, y, w, 4);
			c.fillStyle = ART.ice[2];
			c.fillRect(x, y, w, 1);
			for (let k = 2; k < w - 2; k += 7) c.fillRect(x + k, y + 2, 2, 1);
			c.fillStyle = ART.ice[0];
			c.fillRect(x, y + 3, w, 1);
			// Icicles under it.
			c.fillStyle = ART.ice[3];
			for (let k = 3; k < w; k += 9) c.fillRect(x + k, y + 4, 1, 2);
			return;
		}
		c.fillStyle = ART.stone[1];
		c.fillRect(x, y, w, 4);
		c.fillStyle = ART.stone[2];
		c.fillRect(x, y, w, 1);
		c.fillStyle = ART.stone[0];
		c.fillRect(x, y + 3, w, 1);
		for (let k = 6; k < w; k += 8) c.fillRect(x + k, y + 1, 1, 2);
	}

	// What glows, over Yap's light: boost pads, gems, sparks and the goo.
	drawGlow(c: CanvasRenderingContext2D) {
		c.clearRect(0, 0, FIELD_W, FIELD_H);
		for (const piece of this.pieces) {
			if (piece.kind === "boost") this.drawBoost(c, piece);
			else if (piece.kind === "gem" && !piece.taken) {
				const x = Math.round(SHAFT_X + piece.x);
				const y = Math.round(
					piece.y - this.cam + Math.sin(this.t * 3 + piece.y) * 1.2,
				);
				c.fillStyle = ART.gem[0];
				c.fillRect(x, y - 2, 1, 5);
				c.fillRect(x - 1, y - 1, 3, 3);
				c.fillRect(x - 2, y, 5, 1);
				c.fillStyle = ART.gem[1];
				c.fillRect(x - 1, y - 1, 1, 1);
			}
		}
		for (const s of this.sparks) {
			c.globalAlpha = 1 - s.age / 0.6;
			c.fillStyle = s.color;
			c.fillRect(Math.round(SHAFT_X + s.x), Math.round(s.y - this.cam), 1, 1);
		}
		c.globalAlpha = 1;
		this.drawGoo(c);
	}

	private drawBoost(c: CanvasRenderingContext2D, pad: Boost) {
		const x = Math.round(SHAFT_X + pad.x);
		const y = Math.round(pad.y - this.cam);
		c.fillStyle = pad.cool === 0 ? ART.boost[0] : ART.boost[2];
		const d = pad.dx;
		if (d === 0) {
			// An arrow up on a base.
			c.fillRect(x, y - 3, 1, 1);
			c.fillRect(x - 1, y - 2, 3, 1);
			c.fillRect(x - 2, y - 1, 5, 1);
			c.fillRect(x - 1, y, 3, 2);
			c.fillStyle = ART.boost[1];
			c.fillRect(x - 3, y + 2, 7, 1);
			return;
		}
		// An arrow up and away from the wall, on a plate on the wall.
		c.fillRect(x + d * 2, y - 2, 1, 1);
		c.fillRect(x + d, y - 2, 1, 1);
		c.fillRect(x + d * 2, y - 1, 1, 1);
		c.fillRect(x + d, y - 1, 1, 1);
		c.fillRect(x, y, 1, 1);
		c.fillRect(x - d, y + 1, 1, 1);
		c.fillStyle = ART.boost[1];
		c.fillRect(d > 0 ? x - 3 : x + 3, y - 3, 1, 7);
	}

	// The goo coming up, with a bright wavy surface and bubbles.
	private drawGoo(c: CanvasRenderingContext2D) {
		const surface = this.rise - this.cam;
		if (surface >= FIELD_H + 4) return;
		for (let x = 0; x < FIELD_W; x++) {
			const wave = Math.round(
				Math.sin(x * 0.18 + this.t * 3) * 1.5 +
					Math.sin(x * 0.07 - this.t * 2) * 1.5,
			);
			const top = Math.round(surface + wave);
			c.fillStyle = ART.goo[0];
			c.fillRect(x, top, 1, Math.max(0, FIELD_H - top));
			c.fillStyle = ART.goo[1];
			c.fillRect(x, top, 1, 1);
			c.fillStyle = ART.goo[2];
			c.fillRect(x, top - 3, 1, 3);
		}
		c.fillStyle = ART.goo[1];
		for (let k = 0; k < 12; k++) {
			const x = Math.floor(hash(k + 900) * FIELD_W);
			const y = Math.round(
				surface + 4 + ((((hash(k + 950) * 30 - this.t * 12) % 30) + 30) % 30),
			);
			if (y < FIELD_H) c.fillRect(x, y, 2, 2);
		}
	}
}
