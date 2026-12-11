// Reads the theme's tones as RGB. A colour variable may hold any CSS colour
// syntax, so a one-pixel canvas resolves it.
import type { Mood } from "./eyes.ts";
import type { Rgb } from "./math.ts";
import { MOOD_TONES } from "./palette.ts";

export type Tones = Readonly<Record<Mood, Rgb>>;

export const readTones = (element: Element): Tones => {
	const canvas = document.createElement("canvas");
	canvas.width = 1;
	canvas.height = 1;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (context === null) throw new Error("No 2D canvas to read the theme with");
	const style = getComputedStyle(element);
	const read = (variable: string): Rgb => {
		context.clearRect(0, 0, 1, 1);
		context.fillStyle = style.getPropertyValue(variable).trim();
		context.fillRect(0, 0, 1, 1);
		const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
		return [r, g, b];
	};
	return {
		idle: read(MOOD_TONES.idle),
		happy: read(MOOD_TONES.happy),
		angry: read(MOOD_TONES.angry),
		sad: read(MOOD_TONES.sad),
		working: read(MOOD_TONES.working),
		dizzy: read(MOOD_TONES.dizzy),
	};
};
