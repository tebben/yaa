export type Size = { width: number; height: number };
// Where the image is: its scale (shown pixels per image pixel) and the offset
// of its centre from the centre of the panel, in shown pixels.
export type View = { scale: number; x: number; y: number };
export type Point = { x: number; y: number };

export const MAX_SCALE = 32;
// A key or button step.
export const STEP = 1.25;
// Above this, pixels are drawn as squares so they can be inspected.
export const PIXELATED_ABOVE = 4;

const WHEEL_SENSITIVITY = 0.0025;
// How far a pan key moves the image, in shown pixels.
export const PAN_STEP = 64;

// The scale that fits the image in the panel; an image that is smaller is not
// enlarged.
export const fitScale = (image: Size, panel: Size): number =>
	Math.min(1, panel.width / image.width, panel.height / image.height);

export const fitView = (image: Size, panel: Size): View => ({
	scale: fitScale(image, panel),
	x: 0,
	y: 0,
});

const limit = (shown: number, room: number, offset: number) => {
	const spare = (shown - room) / 2;
	return spare <= 0 ? 0 : Math.min(spare, Math.max(-spare, offset));
};

// The view with its scale held between fit and the maximum, and the image
// kept over the panel: an axis it does not fill is centred, one it overfills
// does not show a gap beside the image.
export const clampView = (view: View, image: Size, panel: Size): View => {
	const scale = Math.min(
		MAX_SCALE,
		Math.max(fitScale(image, panel), view.scale),
	);
	return {
		scale,
		x: limit(image.width * scale, panel.width, view.x),
		y: limit(image.height * scale, panel.height, view.y),
	};
};

// The view scaled by `factor` so that the image point under `around`, given
// from the panel's centre, stays where it is.
export const zoomAround = (
	view: View,
	factor: number,
	around: Point,
	image: Size,
	panel: Size,
): View => {
	const next = clampView({ ...view, scale: view.scale * factor }, image, panel);
	const ratio = next.scale / view.scale;
	return clampView(
		{
			scale: next.scale,
			x: around.x - (around.x - view.x) * ratio,
			y: around.y - (around.y - view.y) * ratio,
		},
		image,
		panel,
	);
};

// The view scaled to `scale`, around the point.
export const zoomTo = (
	view: View,
	scale: number,
	around: Point,
	image: Size,
	panel: Size,
): View => zoomAround(view, scale / view.scale, around, image, panel);

// A wheel turn of `delta` pixels as a scale factor; turning up zooms in.
export const wheelFactor = (delta: number): number =>
	Math.exp(-delta * WHEEL_SENSITIVITY);

export const panBy = (view: View, by: Point, image: Size, panel: Size): View =>
	clampView({ ...view, x: view.x + by.x, y: view.y + by.y }, image, panel);

// Whether the image is larger than the panel on either axis, so it can pan.
export const canPan = (view: View, image: Size, panel: Size): boolean =>
	image.width * view.scale > panel.width ||
	image.height * view.scale > panel.height;

export const isFit = (view: View, image: Size, panel: Size): boolean =>
	view.scale <= fitScale(image, panel);

// Double-click: from fit to 100% around the point, from anything else to fit.
// An image that fits at 100% stays.
export const toggleFit = (
	view: View,
	around: Point,
	image: Size,
	panel: Size,
): View =>
	isFit(view, image, panel)
		? zoomTo(view, 1, around, image, panel)
		: fitView(image, panel);

export const pixelated = (view: View): boolean => view.scale > PIXELATED_ABOVE;

export const percent = (view: View): string =>
	`${Math.round(view.scale * 100)}%`;
