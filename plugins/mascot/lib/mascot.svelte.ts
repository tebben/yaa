// Yap on screen: runs the game at a fixed 60 steps a second, keeps the
// world in step with the panels, draws, and takes the pointer and the keys.
// A click on Yap, or its command, hands Yap to the player until Escape or
// until focus leaves it; a drag picks Yap up and a release throws it.
import type { SceneContext, SceneSurfaces } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";
import { NO_INPUT } from "./controller.ts";
import type { FormId } from "./forms.ts";
import { keyDown, keyUp, pad, plays, take } from "./keys.ts";
import { LINES, TRANSFORMED } from "./lines.ts";
import { mix, type Rgb } from "./math.ts";
import { MOOD_TONES } from "./palette.ts";
import { createRenderer, type Renderer } from "./renderer.svelte.ts";
import { readTones, type Tones } from "./tones.svelte.ts";
import { worldOf } from "./world.ts";
import { Yap } from "./yap.ts";

// CSS pixels to an art pixel, before rounding to whole device pixels.
const PIXEL = 4;
const STEP = 1 / 60;
// A press that moves less than this, in CSS pixels, is a click.
const DRAG_START = 4;

export type Box = { left: number; top: number; width: number; height: number };

const FORM_COMMANDS: Readonly<Record<string, FormId>> = {
	"mascot.drop": "drop",
	"mascot.dino": "dino",
	"mascot.viking": "viking",
};

export const createMascot = (scene: SceneContext) => {
	let yap: Yap | undefined;
	let renderer: Renderer | undefined;
	let sprite: HTMLCanvasElement | undefined;
	let light: HTMLCanvasElement | undefined;
	let handleElement: HTMLElement | undefined;
	let surfaces: SceneSurfaces | undefined;
	let unit = PIXEL;
	let size = { width: 0, height: 0, scale: 0 };
	let tones: Tones | undefined;
	let glow: Rgb = [0, 0, 0];
	let frame = 0;
	let previous = 0;
	let carry = 0;
	const keys = pad();
	// Where focus was before the player took Yap, to give it back.
	let returnFocus: HTMLElement | undefined;
	let press: { x: number; y: number; dragging: boolean } | undefined;

	let handle = $state<Box>({ left: 0, top: 0, width: 0, height: 0 });
	let bubble = $state<{ text: string; left: number; top: number }>();
	let pool = $state<{ x: number; y: number; tone: string }>();
	let shake = $state("");
	let controlled = $state(false);

	const greet = () => yap?.say(LINES.hello);

	const fit = () => {
		if (surfaces === undefined) return;
		const ratio = window.devicePixelRatio || 1;
		const scale = Math.max(1, Math.round(PIXEL * ratio));
		unit = scale / ratio;
		const width = window.innerWidth;
		const height = window.innerHeight;
		if (
			renderer !== undefined &&
			(width !== size.width || height !== size.height || scale !== size.scale)
		) {
			renderer.resize(width, height, unit, scale);
			size = { width, height, scale };
		}
		const world = worldOf(surfaces, width, unit);
		if (yap === undefined) {
			yap = new Yap(world, Math.random, world.width * 0.6);
			greet();
		} else {
			yap.setWorld(world);
		}
	};

	// What the page shows of Yap besides its pixels, updated only on change.
	const show = (current: Yap) => {
		const m = current.mover;
		const next: Box = {
			left: (m.x - 9) * unit,
			top: (m.y - 23) * unit,
			width: 18 * unit,
			height: 24 * unit,
		};
		if (
			next.left !== handle.left ||
			next.top !== handle.top ||
			next.width !== handle.width ||
			next.height !== handle.height
		) {
			handle = next;
		}
		const [mx, my] = current.middle();
		const tone = `var(${MOOD_TONES[current.mood]})`;
		if (pool?.x !== mx * unit || pool.y !== my * unit || pool.tone !== tone) {
			pool = { x: mx * unit, y: my * unit, tone };
		}
		const said = current.bubble;
		if (said === undefined) {
			bubble = undefined;
		} else {
			const typed = said.text.slice(
				0,
				Math.max(0, Math.floor((current.t - said.from - 0.1) * 40)),
			);
			const [hx, hy] = current.place([0, -24]);
			const left = Math.round(hx * unit);
			const top = Math.round(hy * unit);
			if (
				bubble?.text !== typed ||
				bubble.left !== left ||
				bubble.top !== top
			) {
				bubble = { text: typed, left, top };
			}
		}
		const amount = current.shake > 0.3 ? current.shake * 0.5 : 0;
		const offset =
			amount === 0
				? ""
				: `translate(${Math.round((Math.random() * 2 - 1) * amount) * unit}px, ${Math.round((Math.random() * 2 - 1) * amount) * unit}px)`;
		if (offset !== shake) shake = offset;
	};

	const tick = (now: number) => {
		frame = requestAnimationFrame(tick);
		const current = yap;
		if (current === undefined || renderer === undefined || tones === undefined)
			return;
		carry = Math.min(
			carry + (previous === 0 ? STEP : (now - previous) / 1000),
			STEP * 5,
		);
		previous = now;
		while (carry >= STEP) {
			current.update(STEP, controlled ? take(keys) : NO_INPUT);
			carry -= STEP;
		}
		glow = mix(glow, tones[current.mood], 1 - Math.exp(-6 * STEP));
		// Whole channels, so a settled glow repeats exactly and nothing redraws.
		renderer.draw(current, [
			Math.round(glow[0]),
			Math.round(glow[1]),
			Math.round(glow[2]),
		]);
		show(current);
	};

	const start = () => {
		if (sprite === undefined || light === undefined || renderer !== undefined)
			return;
		renderer = createRenderer(sprite, light);
		size = { width: 0, height: 0, scale: 0 };
		fit();
		frame = requestAnimationFrame(tick);
	};

	const takeControl = () => {
		if (yap === undefined || handleElement === undefined) return;
		if (!controlled) {
			const active = document.activeElement;
			returnFocus = active instanceof HTMLElement ? active : undefined;
			controlled = true;
			yap.setControlled(true);
			yap.say(LINES.control, 2.6);
		}
		handleElement.focus();
	};

	const giveBack = (refocus: boolean) => {
		if (!controlled) return;
		controlled = false;
		keys.held.clear();
		keys.pressed.clear();
		yap?.setControlled(false);
		yap?.say(LINES.release, 1.6);
		const target = returnFocus;
		returnFocus = undefined;
		if (!refocus) return;
		// Yap keeps no keys it is not playing with.
		if (target === undefined || target === handleElement) handleElement?.blur();
		else target.focus();
	};

	const art = (event: PointerEvent): [number, number] => [
		event.clientX / unit,
		event.clientY / unit,
	];

	const watchPointer = (event: PointerEvent) => {
		if (yap !== undefined) yap.pointer = art(event);
	};

	const readTheme = () => {
		tones = readTones(document.documentElement);
		if (glow[0] + glow[1] + glow[2] === 0) glow = tones.idle;
	};

	const registrations = [
		scene.watchSurfaces((next) => {
			surfaces = next;
			fit();
		}),
		// A theme change shows in the variables once the page has restyled.
		scene.settings.watch(() => requestAnimationFrame(readTheme)),
		scene.commands.register("mascot.show", greet),
		scene.commands.register("mascot.hide", () => scene.close()),
		scene.commands.register("mascot.control", takeControl),
		...Object.entries(FORM_COMMANDS).map(([command, form]) =>
			scene.commands.register(command, () => {
				if (yap === undefined || yap.form === form) return;
				yap.transform(form);
				yap.say([TRANSFORMED[form]], 1.6);
			}),
		),
	];
	window.addEventListener("pointermove", watchPointer);

	return {
		// Where Yap is on the page, for the element that takes the pointer.
		get spot() {
			return handle;
		},
		get bubble() {
			return bubble;
		},
		get pool() {
			return pool;
		},
		get shake() {
			return shake;
		},
		get controlled() {
			return controlled;
		},
		sprite: ((element) => {
			sprite = element;
			start();
		}) satisfies Attachment<HTMLCanvasElement>,
		light: ((element) => {
			light = element;
			start();
		}) satisfies Attachment<HTMLCanvasElement>,
		// The element over Yap that takes the pointer, and the keys while the
		// player has Yap.
		handle: ((element) => {
			handleElement = element;
			return () => {
				handleElement = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		pointerDown(event: PointerEvent) {
			if (event.button !== 0) return;
			event.preventDefault();
			const target = event.currentTarget;
			if (target instanceof HTMLElement)
				target.setPointerCapture(event.pointerId);
			press = { x: event.clientX, y: event.clientY, dragging: false };
		},
		pointerMove(event: PointerEvent) {
			if (press === undefined || yap === undefined) return;
			if (!press.dragging) {
				if (
					Math.hypot(event.clientX - press.x, event.clientY - press.y) <
					DRAG_START
				)
					return;
				press.dragging = true;
				yap.pick(press.x / unit, press.y / unit, event.timeStamp);
			}
			const [x, y] = art(event);
			yap.drag(x, y, event.timeStamp);
		},
		pointerUp() {
			const ended = press;
			press = undefined;
			if (ended === undefined) return;
			if (ended.dragging) yap?.release();
			else takeControl();
		},
		keyDown(event: KeyboardEvent) {
			if (event.code === "Escape") {
				event.preventDefault();
				giveBack(true);
				return;
			}
			if (!controlled || !plays(event.code)) return;
			event.preventDefault();
			keyDown(keys, event.code);
		},
		keyUp(event: KeyboardEvent) {
			keyUp(keys, event.code);
		},
		focusOut() {
			giveBack(false);
		},
		dispose() {
			cancelAnimationFrame(frame);
			window.removeEventListener("pointermove", watchPointer);
			for (const registration of registrations) registration.dispose();
		},
	};
};

export type Mascot = ReturnType<typeof createMascot>;
