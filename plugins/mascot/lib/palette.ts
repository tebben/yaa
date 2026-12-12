// Yap's art palette, which is the plugin's own as an image's would be
// (docs/decisions/0123-yap-and-scenes.md), and the theme tone each mood
// glows in.
import type { Mood } from "./eyes.ts";
import type { Material } from "./forms.ts";
import { mix, type Rgb } from "./math.ts";

// A colour for a canvas's fill.
export const cssColour = (colour: Rgb) =>
	`rgb(${colour[0]}, ${colour[1]}, ${colour[2]})`;

const rgb = (hex: string): Rgb => [
	Number.parseInt(hex.slice(1, 3), 16),
	Number.parseInt(hex.slice(3, 5), 16),
	Number.parseInt(hex.slice(5, 7), 16),
];

// The outline around Yap and between hard materials.
export const INK = rgb("#05060b");
export const EYE = rgb("#eefcff");

// The Drop's body from dark to light, dimmed a little so the glow stands out.
const BODY = ["#0f2a3a", "#184460", "#24688e", "#48a0c8"].map((hex) => {
	const colour = rgb(hex);
	return mix(
		[colour[0] * 0.35, colour[1] * 0.35, colour[2] * 0.35],
		colour,
		0.45,
	);
});

const shade = (index: number): Rgb => BODY[index] ?? INK;

// Dark, middle and light, for the materials that do not glow.
export const SHADES: Readonly<
	Record<
		Exclude<Material, "eye" | "eyeHi" | "band" | "tip">,
		readonly [Rgb, Rgb, Rgb]
	>
> = {
	goo: [shade(0), shade(1), shade(2)],
	limb: [mix(shade(0), INK, 0.4), shade(0), shade(1)],
	rim: [shade(1), shade(2), shade(3)],
	shine: [shade(3), shade(3), mix(shade(3), [255, 255, 255], 0.25)],
	void: [rgb("#020306"), rgb("#030409"), rgb("#06070e")],
	metal: [rgb("#414b63"), rgb("#8892ac"), rgb("#dbe2ef")],
	bronze: [rgb("#5e3b1c"), rgb("#a8743a"), rgb("#e9bb6c")],
	bronzeHi: [rgb("#a8743a"), rgb("#e9bb6c"), rgb("#fff1c8")],
	bone: [rgb("#77654a"), rgb("#cbb992"), rgb("#f5ebd2")],
	beard: [rgb("#5a2a12"), rgb("#a45626"), rgb("#e48f4c")],
	beardHi: [rgb("#a45626"), rgb("#e48f4c"), rgb("#ffc18a")],
	wood: [rgb("#2f1d0e"), rgb("#5a391f"), rgb("#8a5c35")],
	// What Yap eats, drinks, smokes and drops in asshole mode.
	can: [rgb("#1d4a2a"), rgb("#2f7a3f"), rgb("#6cc27a")],
	paper: [rgb("#a9a49a"), rgb("#e4e0d6"), rgb("#fbf8f1")],
	bread: [rgb("#8a5a2b"), rgb("#d39b55"), rgb("#f2cc8a")],
	leaf: [rgb("#2c5a1e"), rgb("#4f9a33"), rgb("#8fd86a")],
	wrapper: [rgb("#5e1a2a"), rgb("#b02e4a"), rgb("#f0708a")],
	red: [rgb("#5a1010"), rgb("#c42a2a"), rgb("#ff6a5a")],
	orange: [rgb("#6a3008"), rgb("#d8721e"), rgb("#ffb25a")],
	yellow: [rgb("#6e5a0a"), rgb("#e0c22a"), rgb("#fff08a")],
	pink: [rgb("#6a2048"), rgb("#e05a9e"), rgb("#ffa8d4")],
	blue: [rgb("#0e2a5e"), rgb("#2a62c4"), rgb("#7ab0ff")],
	plastic: [rgb("#16181e"), rgb("#2c3038"), rgb("#4e5462")],
	cash: [rgb("#24401c"), rgb("#5a8a3c"), rgb("#a8d88a")],
};

// The smoke of Yap's cigarette, hanging over the window.
export const SMOKE = rgb("#c9ced8");
// A fart's cloud.
export const GAS = rgb("#8fbf3a");
// Dust blown up, and an engine's exhaust at its dirtiest.
export const SOOT = rgb("#5a5e68");

// Splats and drops, in the body's colours.
export const GOO_DARK = shade(0);
export const GOO_MIDDLE = shade(1);
export const GOO_LIGHT = shade(2);
export const DUST = rgb("#6e788c");

// The theme's CSS variable each mood glows in.
export const MOOD_TONES: Readonly<Record<Mood, string>> = {
	idle: "--color-tone-blue",
	happy: "--color-tone-green",
	angry: "--color-tone-red",
	sad: "--color-tone-neutral",
	working: "--color-tone-orange",
	dizzy: "--color-tone-purple",
};

export const STAR = rgb("#ffd76a");
