// The games' colours, part of the plugin's art palette as Yap's are
// (docs/decisions/0123-yap-and-scenes.md): the games are pixel art drawn on
// canvases, not the app's interface.

// Text and frames.
export const INK = {
	text: "#e6eaf2",
	soft: "#a7b0c0",
	muted: "#6b7590",
	blue: "#73b8ff",
	cyan: "#82d0c8",
	green: "#70bf56",
	yellow: "#e5c07b",
	red: "#d95757",
	purple: "#c4a7f2",
	silver: "#c7ccd6",
	bronze: "#c98f5b",
	shadow: "#05060a",
	panel: "rgba(8, 10, 16, 0.92)",
	edge: "#2c3550",
	key: "#1a2034",
	lost: "#2a2f3c",
	fresh: "rgba(115, 184, 255, 0.16)",
} as const;

// The wall-jump tower's colours.
export const ART = {
	brick: ["#2c3150", "#30365a"],
	mortar: "#1a1e33",
	wallEdge: "#454c78",
	stone: ["#2a2f4a", "#4a5070", "#8a90b0"],
	ice: ["#4a8fc0", "#8fd3ff", "#e8f7ff", "#cdefff"],
	grass: ["#2f4a3a", "#4f7a4a"],
	thorn: ["#6b2a38", "#d95757"],
	boost: ["#ffd27a", "#b0703a", "#7a6650"],
	gem: ["#70bf56", "#d8f5c0"],
	star: ["#5d6699", "#8a93c8", "#ffffff"],
	moon: "#e9e4c6",
	island: ["#1a1f42", "#262d5a"],
	window: "#f0b183",
	cloud: ["#2e3668", "#5c68aa"],
	goo: ["rgba(60, 26, 92, 0.92)", "#c4a7f2", "rgba(196, 167, 242, 0.25)"],
	spark: ["#e8f7ff", "#f0b183"],
} as const;

// Drip's cave. The dark and the goo coming down are channels, written
// straight into an image.
export const CAVE = {
	back: "#07080d",
	far: "#0d1019",
	wall: ["#121620", "#171c28", "#0e1119"],
	lip: "#1c2230",
	rock: ["#262c3b", "#39415a", "#171b26"],
	spike: "#d9cfb8",
	crystal: [
		"rgba(122, 100, 230, 0.55)",
		"#c4a7f2",
		"rgba(230, 220, 255, 0.7)",
		"rgba(80, 60, 170, 0.9)",
		"rgba(196, 167, 242, 0.22)",
	],
	shard: ["#c4a7f2", "#ebe4ff"],
	orb: ["rgba(115, 184, 255, 0.22)", "#5fa8f0", "#bfe3ff", "#ffffff"],
	fungus: "#82d0c8",
	dark: [3, 4, 9],
	goo: [18, 10, 28],
} as const;

// The tower's night sky in a band of ten rows, 0 at the top to 14 at the
// bottom, lighter towards the bottom and darker towards `space`, 0 to 1.
export const skyColour = (band: number, space: number) => {
	const k = Math.min(14, Math.max(0, band)) / 14;
	const r = Math.round(14 + 20 * k - 8 * space);
	const g = Math.round(16 + 6 * k - 8 * space);
	const b = Math.round(44 + 26 * k - 20 * space);
	return `rgb(${r}, ${g}, ${b})`;
};
