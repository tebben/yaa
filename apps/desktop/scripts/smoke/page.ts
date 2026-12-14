// What the smoke test does in a page: waiting, clicking and typing.
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { STEP_TIMEOUT_MS } from "./app.ts";

// An expression that resolves to the condition's value once it is truthy,
// checked every frame, or rejects after the step timeout.
export const until = (condition: string) => `new Promise((resolve, reject) => {
	const end = performance.now() + ${STEP_TIMEOUT_MS};
	const check = () => {
		const value = ${condition};
		if (value) resolve(value);
		else if (performance.now() > end) reject(new Error(${JSON.stringify(`Timed out waiting for ${condition}`)}));
		else requestAnimationFrame(check);
	};
	check();
})`;

export const buttonNamed = (name: string) =>
	`[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(name)})`;

export const PALETTE = `document.querySelector('[aria-label="Command palette"]')`;

export const waitFor = (page: Connection, condition: string) =>
	evaluate(page, until(`Boolean(${condition})`), z.literal(true));

export const click = async (page: Connection, name: string) => {
	await waitFor(page, buttonNamed(name));
	await evaluate(page, `${buttonNamed(name)}.click()`, z.undefined());
};

// A key as CDP sends it. A key with text, such as Enter, also types it,
// which is what submits a form.
export type Key = {
	key: string;
	code: string;
	keyCode: number;
	modifiers?: number;
	text?: string;
};
export const SHIFT = 8;
export const CTRL_SHIFT = 2 | SHIFT;
export const OPEN_PALETTE: Key = {
	key: "P",
	code: "KeyP",
	keyCode: 80,
	modifiers: CTRL_SHIFT,
};
export const ESCAPE: Key = { key: "Escape", code: "Escape", keyCode: 27 };
export const SLASH: Key = { key: "/", code: "Slash", keyCode: 191, text: "/" };
export const ENTER: Key = {
	key: "Enter",
	code: "Enter",
	keyCode: 13,
	text: "\r",
};
export const NEW_WORKTREE: Key = {
	key: "N",
	code: "KeyN",
	keyCode: 78,
	modifiers: CTRL_SHIFT,
};
// The Archive or delete dialog's keys; Shift D deletes whatever that loses.
export const ARCHIVE: Key = { key: "a", code: "KeyA", keyCode: 65, text: "a" };
export const DELETE: Key = {
	key: "D",
	code: "KeyD",
	keyCode: 68,
	modifiers: SHIFT,
	text: "D",
};

// The Archive or delete dialog open on a branch.
export const endDialog = (branch: string) =>
	`document.querySelector('dialog[aria-label=${JSON.stringify(`Archive or delete ${branch}?`)}]')`;

export const press = async (
	page: Connection,
	{ key, code, keyCode, modifiers = 0, text }: Key,
) => {
	const event = { key, code, windowsVirtualKeyCode: keyCode, modifiers };
	await page.send(
		"Input.dispatchKeyEvent",
		text === undefined
			? { type: "rawKeyDown", ...event }
			: { type: "keyDown", text, ...event },
	);
	await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
};

export const type = (page: Connection, text: string) =>
	page.send("Input.insertText", { text });

const centre = (page: Connection, element: string) =>
	evaluate(
		page,
		`(() => {
			const rect = (${element}).getBoundingClientRect();
			return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
		})()`,
		z.object({ x: z.number(), y: z.number() }),
	);

// Puts the pointer on the element's centre.
export const hover = async (page: Connection, element: string) => {
	await waitFor(page, element);
	await evaluate(
		page,
		`void (${element}).scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" })`,
		z.undefined(),
	);
	await page.send("Input.dispatchMouseEvent", {
		type: "mouseMoved",
		...(await centre(page, element)),
	});
};

export const clickElement = async (page: Connection, element: string) => {
	await waitFor(page, element);
	await evaluate(
		page,
		`void (${element}).scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" })`,
		z.undefined(),
	);
	// Where to click, measured as the target is seen clickable and in the
	// same place as a frame before: one drawn again a moment later, as a list
	// does when it updates, is clicked where it is, one gone a moment waits,
	// and one still moving, as a menu that places itself, is not missed.
	await evaluate(
		page,
		"void (globalThis.smokeClickAt = undefined)",
		z.undefined(),
	);
	const { x, y } = await evaluate(
		page,
		until(`(() => {
			const target = (${element});
			if (!target || target.disabled || target.getAttribute("aria-disabled") === "true") return false;
			const rect = target.getBoundingClientRect();
			const x = rect.left + rect.width / 2;
			const y = rect.top + rect.height / 2;
			const before = globalThis.smokeClickAt;
			globalThis.smokeClickAt = { x, y };
			return before?.x === x && before?.y === y && target.contains(document.elementFromPoint(x, y)) && { x, y };
		})()`),
		z.object({ x: z.number(), y: z.number() }),
	).catch(async (error: unknown) => {
		// What is in the way, which a log from CI can only say in words.
		const inTheWay = await evaluate(
			page,
			`(() => {
				const target = (${element});
				const rect = target.getBoundingClientRect();
				const there = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
				const name = (node) => node ? node.tagName + "." + [...node.classList].join(".") + " " + (node.getAttribute("aria-label") ?? "") + " " + (node.textContent ?? "").trim().slice(0, 80) : "nothing";
				const disabled = target.disabled || target.getAttribute("aria-disabled") === "true";
				return "Target " + name(target) + (disabled ? " (disabled)" : "") + " at " + JSON.stringify(rect) + " in a window of " + innerWidth + "x" + innerHeight + "; at its centre: " + name(there) + ", in " + name(there?.parentElement);
			})()`,
			z.string(),
		).catch((why: unknown) => `Nothing to say of it: ${String(why)}`);
		throw new Error(`${String(error)}\n${inTheWay}`);
	});
	await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
	await page.send("Input.dispatchMouseEvent", {
		type: "mousePressed",
		x,
		y,
		button: "left",
		clickCount: 1,
	});
	await page.send("Input.dispatchMouseEvent", {
		type: "mouseReleased",
		x,
		y,
		button: "left",
		clickCount: 1,
	});
};
