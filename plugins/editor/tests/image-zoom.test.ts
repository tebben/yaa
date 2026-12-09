import { describe, expect, it } from "vitest";
import {
	clampView,
	fitScale,
	fitView,
	MAX_SCALE,
	panBy,
	pixelated,
	toggleFit,
	wheelFactor,
	zoomAround,
	zoomTo,
} from "../image-zoom.ts";

const panel = { width: 400, height: 300 };
const photo = { width: 800, height: 600 };
const icon = { width: 16, height: 16 };

describe("image zoom", () => {
	it("fits an image into the panel and never enlarges it", () => {
		expect(fitScale(photo, panel)).toBe(0.5);
		expect(fitScale({ width: 800, height: 150 }, panel)).toBe(0.5);
		expect(fitScale(icon, panel)).toBe(1);
	});

	it("keeps the point under the pointer where it is", () => {
		const view = fitView(photo, panel);
		const around = { x: 100, y: 50 };
		const next = zoomAround(view, 2, around, photo, panel);
		expect(next.scale).toBe(1);
		// The image point under the pointer, before and after.
		const point = (v: typeof view) => ({
			x: (around.x - v.x) / v.scale,
			y: (around.y - v.y) / v.scale,
		});
		expect(point(next)).toEqual(point(view));
	});

	it("holds the scale between fit and the maximum", () => {
		const view = fitView(photo, panel);
		expect(zoomAround(view, 0.1, { x: 0, y: 0 }, photo, panel)).toEqual(view);
		expect(zoomAround(view, 1000, { x: 0, y: 0 }, photo, panel).scale).toBe(
			MAX_SCALE,
		);
		expect(zoomTo(view, 99, { x: 0, y: 0 }, photo, panel).scale).toBe(
			MAX_SCALE,
		);
	});

	it("keeps part of the image reachable on each axis", () => {
		const far = clampView({ scale: 1, x: 900, y: -900 }, photo, panel);
		expect(far).toEqual({ scale: 1, x: 536, y: -386 });
		expect(clampView({ scale: 1, x: 50, y: 50 }, icon, panel)).toEqual({
			scale: 1,
			x: 50,
			y: 50,
		});
		const narrow = clampView(
			{ scale: 1, x: 90, y: 90 },
			{ width: 100, height: 600 },
			panel,
		);
		expect(narrow).toEqual({ scale: 1, x: 90, y: 90 });
		expect(clampView({ scale: 1, x: 900, y: -900 }, icon, icon)).toEqual({
			scale: 1,
			x: 8,
			y: -8,
		});
	});

	it("pans fitted and zoomed images within the limits", () => {
		const zoomed = { scale: 1, x: 0, y: 0 };
		expect(panBy(zoomed, { x: 500, y: 20 }, photo, panel)).toEqual({
			scale: 1,
			x: 500,
			y: 20,
		});
		expect(panBy(fitView(icon, panel), { x: 10, y: -20 }, icon, panel)).toEqual(
			{
				scale: 1,
				x: 10,
				y: -20,
			},
		);
	});

	it("zooms around the pointer even when an image fits", () => {
		const view = { scale: 1, x: 30, y: -20 };
		const around = { x: 80, y: 40 };
		const next = zoomAround(view, 2, around, icon, panel);
		expect((around.x - next.x) / next.scale).toBe(
			(around.x - view.x) / view.scale,
		);
		expect((around.y - next.y) / next.scale).toBe(
			(around.y - view.y) / view.scale,
		);
	});

	it("toggles between fit and 100%", () => {
		const fit = fitView(photo, panel);
		const actual = toggleFit(fit, { x: 0, y: 0 }, photo, panel);
		expect(actual.scale).toBe(1);
		expect(toggleFit(actual, { x: 0, y: 0 }, photo, panel)).toEqual(fit);
		expect(toggleFit({ ...fit, x: 20 }, { x: 0, y: 0 }, photo, panel)).toEqual(
			fit,
		);
		expect(
			toggleFit(fitView(icon, panel), { x: 0, y: 0 }, icon, panel).scale,
		).toBe(1);
	});

	it("zooms in when the wheel turns up, and pixelates above 400%", () => {
		expect(wheelFactor(-100)).toBeGreaterThan(1);
		expect(wheelFactor(100)).toBeLessThan(1);
		expect(pixelated({ scale: 4, x: 0, y: 0 })).toBe(false);
		expect(pixelated({ scale: 4.01, x: 0, y: 0 })).toBe(true);
	});
});
