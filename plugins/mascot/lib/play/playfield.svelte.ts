// Draws what Yap plays with on a canvas of art pixels the page scales up,
// under Yap, every frame: the lifts on their tracks, the trampolines, the
// gems and bugs with a light rim so they show on any ground, and the points
// they score, big while a combo multiplies them, over the bits flung about.
// A bug blinks as it comes out; hit, it flashes white; squashed, it lies
// flat a moment; struck, it tumbles off upside down. A null pointer shows
// faintly while it is not there. A gem bobs and glints,
// and blinks ever faster before it goes. Over it all, the game over.
import { INK } from "../games/art.ts";
import { drawText } from "../games/font.svelte.ts";
import { item } from "../math.ts";
import {
	type Bug,
	type BugKind,
	DEAD_TIME,
	EMERGE,
	NULL_CYCLE,
	NULL_FADING,
	NULL_SOLID,
	solid,
	TURNING,
} from "./bugs.ts";
import { drawGameOver } from "./gameover.svelte.ts";
import { GEM_BLINK, GEM_TIME } from "./gems.ts";
import { type Playground, POPUP_TIME } from "./playground.ts";
import { LIFT_HALF } from "./reach.ts";
import { BLINK_TIME, FOLD_TIME, SPRING_TIME, SPRUNG_TIME } from "./spring.ts";
import {
	type Art,
	artOf,
	flashed,
	gemArt,
	LIFT,
	POINTS,
	RIM,
	springArt,
	squashedArt,
} from "./sprites.ts";

const SHADOW = INK.shadow;
// How long a bug shows white as it is hit.
const FLASH_TIME = 0.08;

export type Playfield = {
	// Sizes the canvas to the window: `unit` CSS pixels to an art pixel.
	resize(width: number, height: number, unit: number): void;
	draw(playground: Playground): void;
};

// Every other sixth of a second, for what blinks.
const blinking = (t: number) => Math.floor(t * 12) % 2 === 1;

// Frames a second for the kinds that do not walk at the usual rate.
const FRAME_RATE: Partial<Record<BugKind, number>> = { fly: 20, null: 6 };

// How much of a bug shows: a null pointer only faintly while it is not
// there, and flickering just before it goes.
const ghostly = (bug: Bug) => {
	if (bug.kind !== "null") return 1;
	if (!solid(bug)) return 0.2;
	const there = (bug.age - EMERGE) % NULL_CYCLE;
	return there > NULL_SOLID - NULL_FADING && blinking(there) ? 0.5 : 1;
};

export const createPlayfield = (element: HTMLCanvasElement): Playfield => {
	const c = element.getContext("2d");
	if (c === null) throw new Error("No 2D canvas to draw Yap's playground on");

	const put = (x: number, y: number, colour: string) => {
		c.fillStyle = colour;
		c.fillRect(x, y, 1, 1);
	};

	// Draws art centred on x with its bottom row just above y, the ground's
	// top, mirrored to face left and upside down if asked, and with a rim
	// around it if given one.
	const stamp = (
		art: Art,
		x: number,
		y: number,
		flip: boolean,
		{ upside = false, rim }: { upside?: boolean; rim?: string } = {},
	) => {
		const { rows, palette } = art;
		const width = item(rows, 0).length;
		const left = Math.round(x - width / 2);
		const top = Math.round(y) - rows.length;
		const at = (r: number, k: number) => {
			const line = rows[upside ? rows.length - 1 - r : r];
			if (line === undefined || k < 0 || k >= width) return undefined;
			return palette[line[flip ? width - 1 - k : k] ?? "."];
		};
		for (let r = -1; r <= rows.length; r++) {
			for (let k = -1; k <= width; k++) {
				const colour = at(r, k);
				if (colour !== undefined) put(left + k, top + r, colour);
				else if (
					rim !== undefined &&
					[at(r - 1, k), at(r + 1, k), at(r, k - 1), at(r, k + 1)].some(
						(near) => near !== undefined,
					)
				)
					put(left + k, top + r, rim);
			}
		}
	};

	return {
		resize(width, height, unit) {
			const columns = Math.ceil(width / unit);
			const rows = Math.ceil(height / unit);
			element.width = columns;
			element.height = rows;
			element.style.width = `${columns * unit}px`;
			element.style.height = `${rows * unit}px`;
		},
		draw(playground) {
			c.clearRect(0, 0, element.width, element.height);
			for (const lift of playground.lifts) {
				const { x, top, bottom } = lift.track;
				for (let y = top; y <= bottom + 2; y += 2) put(x, y, LIFT.track);
				const y = Math.round(lift.y);
				for (let k = -LIFT_HALF; k < LIFT_HALF; k++) {
					put(x + k, y, LIFT.top);
					put(x + k, y + 1, LIFT.middle);
					if (Math.abs(k + 0.5) < LIFT_HALF - 1) put(x + k, y + 2, LIFT.bottom);
				}
			}
			for (const spring of playground.springs) {
				const { sprung, left } = spring;
				if (
					left > 0 &&
					spring.age > SPRING_TIME - BLINK_TIME &&
					blinking(spring.age)
				)
					continue;
				const pressed = sprung !== undefined && sprung < SPRUNG_TIME;
				if (left === 0 && sprung !== undefined && sprung >= SPRUNG_TIME)
					c.globalAlpha = Math.max(0, 1 - (sprung - SPRUNG_TIME) / FOLD_TIME);
				stamp(springArt(pressed, left), spring.x, spring.y, false);
				c.globalAlpha = 1;
			}
			for (const gem of playground.gems) {
				const left = GEM_TIME - gem.age;
				const rate = left < 1 ? 24 : 10;
				if (left < GEM_BLINK && Math.floor(gem.age * rate) % 2 === 1) continue;
				const bob = Math.round(Math.sin(gem.age * 3 + gem.x) * 1.2);
				const glint = gem.age % 1.6 < 0.12;
				// The art's middle row on the gem's height.
				stamp(gemArt(glint), gem.x + 0.5, gem.y + 3 + bob, false, { rim: RIM });
			}
			for (const bug of playground.bugs) {
				const flip = bug.facing < 0;
				const dead = bug.dead;
				if (dead !== undefined) {
					// A split merge conflict lives on in its halves.
					if (dead.how === "split") continue;
					if (dead.t > DEAD_TIME / 2 && blinking(dead.t)) continue;
					const art =
						dead.how === "squashed" ? squashedArt(bug.kind) : artOf(bug, 0);
					stamp(dead.t < FLASH_TIME ? flashed(art) : art, bug.x, bug.y, flip, {
						upside: dead.how === "struck",
					});
					continue;
				}
				if (bug.age < EMERGE && blinking(bug.age)) continue;
				const frame =
					bug.kind === "flea"
						? bug.grounded
							? 0
							: 1
						: Math.floor(bug.age * (FRAME_RATE[bug.kind] ?? 8));
				const floats = bug.kind === "fly" || bug.kind === "null";
				const bob = floats ? Math.round(Math.sin(bug.age * 6)) : 0;
				// A flaky test about to turn blinks the other colour.
				const looks =
					bug.kind === "flaky" && bug.wait < TURNING && blinking(bug.age)
						? { ...bug, red: !bug.red }
						: bug;
				const art = artOf(looks, frame);
				c.globalAlpha = ghostly(bug);
				stamp(
					bug.hurt > 0 && blinking(bug.hurt) ? flashed(art) : art,
					bug.x,
					bug.y + bob,
					flip,
					{ rim: RIM },
				);
				c.globalAlpha = 1;
			}
			for (const bit of playground.bits) {
				c.globalAlpha = Math.min(1, 3 * (1 - bit.age / bit.life));
				c.fillStyle = bit.colour;
				const size = bit.big ? 2 : 1;
				c.fillRect(Math.round(bit.x), Math.round(bit.y), size, size);
			}
			c.globalAlpha = 1;
			for (const popup of playground.popups) {
				c.globalAlpha = Math.min(1, 3 * (1 - popup.age / POPUP_TIME));
				// A multiplied score pops in big and settles.
				const scale = popup.big ? (popup.age < 0.08 ? 3 : 2) : 1;
				drawText(c, popup.text, popup.x, popup.y - 4 * (scale - 1), POINTS, {
					align: "center",
					shadow: SHADOW,
					scale,
				});
				c.globalAlpha = 1;
			}
			const over = playground.over;
			if (over !== undefined)
				drawGameOver(c, over, playground.best, element.width, element.height);
		},
	};
};
