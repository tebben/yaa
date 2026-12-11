// A box with notched corners and a one-pixel edge, for the games' frames.
import { INK } from "./art.ts";

export const panel = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	edge: string = INK.edge,
	fill: string = INK.panel,
) => {
	c.fillStyle = fill;
	c.fillRect(x + 1, y, w - 2, h);
	c.fillRect(x, y + 1, w, h - 2);
	c.fillStyle = edge;
	c.fillRect(x + 1, y - 1, w - 2, 1);
	c.fillRect(x + 1, y + h, w - 2, 1);
	c.fillRect(x - 1, y + 1, 1, h - 2);
	c.fillRect(x + w, y + 1, 1, h - 2);
	c.fillRect(x, y, 1, 1);
	c.fillRect(x + w - 1, y, 1, 1);
	c.fillRect(x, y + h - 1, 1, 1);
	c.fillRect(x + w - 1, y + h - 1, 1, 1);
};
