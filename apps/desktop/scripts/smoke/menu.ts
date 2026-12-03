import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { ENTER, press, waitFor } from "./page.ts";
import { DOCK } from "./panels.ts";

const HANDLE = `document.querySelector('[aria-label="Left menu width"]')`;
const DRAWER = `document.getElementById("left-menu")`;
const widthIs = (width: number) =>
	`(${DRAWER})?.getBoundingClientRect().width === ${width}`;

export const menuWidthRestored = (page: Connection) =>
	waitFor(page, widthIs(328));

export const useMenuWidth = async (page: Connection) => {
	await waitFor(page, widthIs(248));
	const before = await evaluate(
		page,
		`(() => {
			const handle = (${HANDLE}).getBoundingClientRect();
			const dock = (${DOCK}).getBoundingClientRect();
			return { x: handle.left + handle.width / 2, y: handle.top + handle.height / 2, dockLeft: dock.left, dockRight: dock.right };
		})()`,
		z.object({
			x: z.number(),
			y: z.number(),
			dockLeft: z.number(),
			dockRight: z.number(),
		}),
	);
	await page.send("Input.dispatchMouseEvent", {
		type: "mouseMoved",
		x: before.x,
		y: before.y,
	});
	await page.send("Input.dispatchMouseEvent", {
		type: "mousePressed",
		x: before.x,
		y: before.y,
		button: "left",
		clickCount: 1,
	});
	for (const delta of [20, 40, 80]) {
		await page.send("Input.dispatchMouseEvent", {
			type: "mouseMoved",
			x: before.x + delta,
			y: before.y,
			button: "left",
			buttons: 1,
		});
		await waitFor(page, widthIs(248 + delta));
		await waitFor(
			page,
			`(() => {
				const dock = (${DOCK}).getBoundingClientRect();
				return Math.abs(dock.left - ${before.dockLeft + delta}) < 1 &&
					Math.abs(dock.right - ${before.dockRight}) < 1;
			})()`,
		);
	}
	await page.send("Input.dispatchMouseEvent", {
		type: "mouseReleased",
		x: before.x + 80,
		y: before.y,
		button: "left",
		clickCount: 1,
	});
	await press(page, { key: "Tab", code: "Tab", keyCode: 9, modifiers: 8 });
	await press(page, { key: "Tab", code: "Tab", keyCode: 9 });
	await waitFor(page, `document.activeElement === (${HANDLE})`);
	await press(page, { key: "ArrowRight", code: "ArrowRight", keyCode: 39 });
	await waitFor(page, widthIs(336));
	await press(page, { key: "Home", code: "Home", keyCode: 36 });
	await waitFor(page, widthIs(180));
	await press(page, { key: "End", code: "End", keyCode: 35 });
	await waitFor(page, widthIs(480));
	await press(page, ENTER);
	await waitFor(page, widthIs(248));
	await press(page, { key: "ArrowRight", code: "ArrowRight", keyCode: 39 });
	await waitFor(page, widthIs(256));
	for (const type of ["mousePressed", "mouseReleased"]) {
		await page.send("Input.dispatchMouseEvent", {
			type,
			x: before.x + 8,
			y: before.y,
			button: "left",
			clickCount: 2,
		});
	}
	await waitFor(page, widthIs(248));
	for (let step = 0; step < 10; step += 1) {
		await press(page, { key: "ArrowRight", code: "ArrowRight", keyCode: 39 });
	}
	await waitFor(page, widthIs(328));
};
