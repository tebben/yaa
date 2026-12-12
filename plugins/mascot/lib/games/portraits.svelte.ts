// Live portraits of Yap for the menu's tabs: a small Yap per tab that stands
// about and plays its idle animations, painted in its own pixels. The tab
// any form can play cycles through the forms.
import type { Activity } from "../brain.ts";
import { NO_INPUT } from "../controller.ts";
import { type Canvas, canvas, clear, paint } from "../paint.ts";
import type { PixelBox } from "../raster.ts";
import type { Tones } from "../tones.svelte.ts";
import { Yap } from "../yap.ts";
import { FORM_ORDER, TABS, type Tab } from "./catalog.svelte.ts";

export const PORTRAIT = 28;
// Seconds between the forms in the tab any form can play.
const CYCLE = 3;
const WHOLE: PixelBox = {
	left: 0,
	top: 0,
	right: PORTRAIT - 1,
	bottom: PORTRAIT - 1,
};

// Always resting, so it stays in its frame, and fidgeting often.
const POSING: Activity = {
	rest: 1,
	restFor: [1.5, 3],
	walk: 0,
	zoom: 0,
	fidget: 0.45,
	special: 0,
	sleepAfter: Number.POSITIVE_INFINITY,
	mischief: 0,
};

type Portrait = { tab: Tab; yap: Yap; pixels: Canvas };

export const createPortraits = () => {
	const portraits: Portrait[] = TABS.map((tab) => {
		const yap = new Yap(
			{ width: PORTRAIT, floor: PORTRAIT - 3, platforms: [] },
			Math.random,
			PORTRAIT / 2,
		);
		yap.activity = POSING;
		yap.transform(tab === "any" ? "drop" : tab);
		return { tab, yap, pixels: canvas(PORTRAIT, PORTRAIT) };
	});
	const scratch = document.createElement("canvas");
	scratch.width = PORTRAIT;
	scratch.height = PORTRAIT;
	const scratchContext = scratch.getContext("2d");
	let t = 0;

	return {
		update(dt: number) {
			const before = Math.floor(t / CYCLE);
			t += dt;
			const turned = Math.floor(t / CYCLE) !== before;
			for (const { tab, yap } of portraits) {
				yap.update(dt, NO_INPUT);
				yap.bubble = undefined;
				if (tab === "any" && turned) {
					const next = (FORM_ORDER.indexOf(yap.form) + 1) % FORM_ORDER.length;
					yap.transform(FORM_ORDER[next] ?? "drop");
				}
			}
		},
		// Paints the tab's Yap with its top left at x, y.
		draw(
			c: CanvasRenderingContext2D,
			tab: Tab,
			x: number,
			y: number,
			tones: Tones,
		) {
			const portrait = portraits.find((p) => p.tab === tab);
			if (portrait === undefined || scratchContext === null) return;
			const { yap, pixels } = portrait;
			clear(pixels, WHOLE);
			paint(pixels, yap, tones[yap.mood]);
			scratchContext.putImageData(
				new ImageData(pixels.image, PORTRAIT, PORTRAIT),
				0,
				0,
			);
			c.drawImage(scratch, x, y);
		},
	};
};

export type Portraits = ReturnType<typeof createPortraits>;
