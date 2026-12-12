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

// A colour as red, green and blue, 0 to 255, for the shaders.
type Channels = readonly [number, number, number];

// Warp's zones, each a kind of tunnel. `tunnel` is the shader's: the walls,
// their lines, an accent, the haze far down and the light at the end.
// `block`, `edge` and `hot` draw the hazards, in colours that stand out from
// the tunnel; `accent` the zone's name and the warp meter.
export type WarpZone = {
	name: string;
	hint: string;
	tunnel: readonly [Channels, Channels, Channels, Channels, Channels];
	block: string;
	edge: string;
	hot: string;
	accent: string;
};

export const WARP_ZONES: readonly WarpZone[] = [
	{
		name: "NEON GRID",
		hint: "RIDE THE LINES",
		tunnel: [
			[14, 6, 34],
			[255, 64, 210],
			[70, 226, 255],
			[46, 12, 82],
			[255, 196, 250],
		],
		block: "rgba(16, 6, 30, 0.93)",
		edge: "#ff3b5c",
		hot: "#ffd0d8",
		accent: "#46e2ff",
	},
	{
		name: "MAGMA",
		hint: "JUMP THE LAVA",
		tunnel: [
			[26, 10, 8],
			[255, 112, 28],
			[255, 214, 92],
			[70, 18, 8],
			[255, 236, 170],
		],
		block: "rgba(14, 8, 10, 0.94)",
		edge: "#7fe6ff",
		hot: "#e8fbff",
		accent: "#ffb23a",
	},
	{
		name: "CRYSTAL",
		hint: "DASH THROUGH CRYSTAL",
		tunnel: [
			[12, 26, 48],
			[150, 236, 255],
			[156, 255, 196],
			[22, 54, 92],
			[230, 250, 255],
		],
		block: "rgba(10, 12, 28, 0.93)",
		edge: "#ff5c8a",
		hot: "#ffd6e2",
		accent: "#9cffc4",
	},
	{
		name: "THE VOID",
		hint: "ALL OF IT",
		tunnel: [
			[3, 2, 8],
			[255, 230, 170],
			[176, 120, 255],
			[8, 4, 18],
			[255, 150, 60],
		],
		block: "rgba(12, 6, 20, 0.94)",
		edge: "#ff4d4d",
		hot: "#ffd0c0",
		accent: "#b078ff",
	},
];

// What Warp draws the same in every zone.
export const WARP = {
	ring: ["#ffd23f", "#fff3b0", "#b8861a"],
	heart: ["#ff4d6d", "#ffd0da"],
	crystal: [
		"rgba(120, 230, 255, 0.38)",
		"#bff4ff",
		"#ffffff",
		"rgba(60, 150, 220, 0.55)",
	],
	lava: ["#ff5a1a", "#ffb02e", "#fff1a8", "#8a1d08"],
	pad: ["#3cff9e", "#d8ffe9", "rgba(60, 255, 158, 0.25)"],
	board: ["#20e0ff", "#e6fbff", "#0a4a66"],
	shadow: "rgba(0, 0, 0, 0.45)",
	spark: ["#ffffff", "#fff3b0", "#ffd23f"],
	dust: ["#ffffff", "#bfe9ff"],
	flash: [255, 255, 255],
	hurt: [255, 60, 80],
	hyper: [255, 255, 255],
} as const;

// A colour from its channels, `alpha` see-through.
export const tint = (rgb: Channels, alpha: number) =>
	`rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;

// A colour of the rainbow, `turn` of the way round, for hyperspace.
export const rainbow = (turn: number, light = 62) =>
	`hsl(${Math.round((((turn % 1) + 1) % 1) * 360)}, 100%, ${light}%)`;

// The tower's night sky in a band of ten rows, 0 at the top to 14 at the
// bottom, lighter towards the bottom and darker towards `space`, 0 to 1.
export const skyColour = (band: number, space: number) => {
	const k = Math.min(14, Math.max(0, band)) / 14;
	const r = Math.round(14 + 20 * k - 8 * space);
	const g = Math.round(16 + 6 * k - 8 * space);
	const b = Math.round(44 + 26 * k - 20 * space);
	return `rgb(${r}, ${g}, ${b})`;
};
