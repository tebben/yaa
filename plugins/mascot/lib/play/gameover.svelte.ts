// The game over, drawn in art pixels over the window after Yap faints, as an
// arcade's: the window dims, GAME OVER drops in, the score counts up to what
// the run made, a new best blinks, and once Yap is up again PRESS ENTER
// blinks under INSERT COIN.
import { INK } from "../games/art.ts";
import { drawText } from "../games/font.svelte.ts";
import { panel } from "../games/panel.svelte.ts";
import { clamp, ease } from "../math.ts";
import { OVER_READY, OVER_SHOWS, type Over } from "./playground.ts";
import { DIM, POINTS } from "./sprites.ts";

const DIM_TIME = 0.6;
// How long GAME OVER takes to drop in, and the score to count up.
const DROP_TIME = 0.35;
const COUNT_TIME = 0.8;
const W = 132;
const H = 74;
const shadow = { shadow: INK.shadow } as const;

const blinking = (t: number, rate: number) => Math.floor(t * rate) % 2 === 0;

export const drawGameOver = (
	c: CanvasRenderingContext2D,
	over: Over,
	best: number,
	width: number,
	height: number,
) => {
	c.fillStyle = DIM;
	c.globalAlpha = clamp(over.age / DIM_TIME, 0, 1);
	c.fillRect(0, 0, width, height);
	c.globalAlpha = 1;
	const shown = over.age - OVER_SHOWS;
	if (shown < 0) return;
	const middle = Math.round(width / 2);
	const top = Math.round(height / 2 - H / 2);
	const left = middle - W / 2;
	// It drops in from above and lands with a little bounce.
	const fall = clamp(shown / DROP_TIME, 0, 1);
	const drop = Math.round((1 - ease(fall)) * -(top + H));
	const bounce = fall === 1 ? Math.round(Math.max(0, 3 - shown * 12)) : 0;
	const y = top + drop + bounce;
	panel(c, left, y, W, H, INK.red);
	drawText(c, "GAME OVER", middle, y + 7, INK.red, {
		scale: 2,
		align: "center",
		...shadow,
	});
	const counted = Math.round(
		over.score * clamp((shown - DROP_TIME) / COUNT_TIME, 0, 1),
	);
	const row = (k: number) => y + 29 + k * 10;
	drawText(c, "SCORE", left + 10, row(0), INK.muted);
	drawText(c, String(counted), left + W - 10, row(0), POINTS, {
		align: "right",
	});
	if (over.newBest) {
		if (blinking(shown, 4))
			drawText(c, "NEW BEST!", middle, row(1), INK.green, {
				align: "center",
			});
	} else {
		drawText(c, "BEST", left + 10, row(1), INK.muted);
		drawText(c, String(best), left + W - 10, row(1), INK.soft, {
			align: "right",
		});
	}
	if (over.age < OVER_READY) return;
	drawText(c, "INSERT COIN", middle, row(3) - 6, INK.soft, { align: "center" });
	if (blinking(over.age, 2.5))
		drawText(c, "PRESS ENTER", middle, row(4) - 6, INK.yellow, {
			align: "center",
		});
};
