// What Yap walks on, in art pixels: the window's width, the floor and the
// tops of the panels, which Yap can stand on and jump through from below;
// and where the chat panel is, which Yap reads now and then.

// The surfaces a scene reports, in CSS pixels, each panel with the kind of
// the one in front.
type Surfaces = {
	readonly panels: readonly {
		left: number;
		top: number;
		width: number;
		height: number;
		kind: string | undefined;
	}[];
	readonly floor: number;
};

// A solid platform holds even while Yap drops: rock in a game's cave. A
// moving one is a lift, which nothing grows on.
export type Platform = {
	x1: number;
	x2: number;
	y: number;
	solid?: boolean;
	moving?: boolean;
};

export type Box = { x1: number; y1: number; x2: number; y2: number };

export type World = {
	width: number;
	floor: number;
	platforms: readonly Platform[];
	chat?: Box | undefined;
};

// The world from the surfaces on screen, with `unit` CSS pixels to an art
// pixel.
export const worldOf = (
	surfaces: Surfaces,
	width: number,
	unit: number,
): World => {
	const chat = surfaces.panels.find((panel) => panel.kind === "chat");
	return {
		width: Math.floor(width / unit),
		floor: Math.round(surfaces.floor / unit),
		platforms: surfaces.panels.map((panel) => ({
			x1: panel.left / unit,
			x2: (panel.left + panel.width) / unit,
			y: Math.round(panel.top / unit),
		})),
		chat: chat && {
			x1: chat.left / unit,
			y1: chat.top / unit,
			x2: (chat.left + chat.width) / unit,
			y2: (chat.top + chat.height) / unit,
		},
	};
};

// Whether feet at x, y, `half` wide either side, stand on something. While
// dropping, panels are passed through and only the floor and solid
// platforms hold.
export const standsOn = (
	world: World,
	x: number,
	y: number,
	half: number,
	dropping: boolean,
) =>
	y >= world.floor ||
	world.platforms.some(
		(platform) =>
			(!dropping || platform.solid === true) &&
			y === platform.y &&
			x + half > platform.x1 &&
			x - half < platform.x2,
	);

// The highest surface at or below y under x.
export const surfaceBelow = (world: World, x: number, y: number) =>
	world.platforms.reduce(
		(surface, platform) =>
			x > platform.x1 &&
			x < platform.x2 &&
			platform.y >= y &&
			platform.y < surface
				? platform.y
				: surface,
		world.floor,
	);
