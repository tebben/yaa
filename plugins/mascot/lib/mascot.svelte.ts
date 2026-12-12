// Yap on screen: runs the game at a fixed 60 steps a second, keeps the
// world in step with the panels, draws, and takes the pointer and the keys.
// A click on Yap, or its command, hands Yap to the player until Escape or
// until focus leaves it, and its hearts, special and score show in the
// corner meanwhile, the best score kept in the plugin's storage; a drag
// picks Yap up and a release throws it. While playing, 1, 2 and 3 change the
// form, Enter starts a new run after a game over, and G, or the games
// command, opens Yap's games over the window. While played, what fits the form grows on the panels' tops
// and the ground, and bugs, trampolines and lifts come out to play with.
// In asshole mode Yap gets up to antics on its own, with the page's icons and
// labels to grab, its smoke drawn over the window and its noises played
// unless muted.
import type {
	SceneContext,
	SceneProp,
	SceneSurfaces,
} from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";
import * as z from "zod";
import type { Grip, Mischief } from "./antics/antic.ts";
import { NO_INPUT } from "./controller.ts";
import { createDecorations, type Decorations } from "./decorations.svelte.ts";
import type { FormId } from "./forms.ts";
import { type Effect, moveSound, Sound } from "./games/sound.svelte.ts";
import { createHaze, type Haze } from "./haze.svelte.ts";
import { drawHud } from "./hud.svelte.ts";
import { keyDown, keyUp, pad, plays, take } from "./keys.ts";
import { LINES, TRANSFORMED } from "./lines.ts";
import { clamp, mix, type Rgb } from "./math.ts";
import { MOOD_TONES } from "./palette.ts";
import { createPlayfield, type Playfield } from "./play/playfield.svelte.ts";
import { type Best, Playground } from "./play/playground.ts";
import { createRenderer, type Renderer } from "./renderer.svelte.ts";
import {
	ASSHOLE,
	type MascotSettings,
	readSettings,
	SOUND,
} from "./settings.ts";
import { readTones, type Tones } from "./tones.svelte.ts";
import { worldOf } from "./world.ts";
import { Yap } from "./yap.ts";

const STEP = 1 / 60;
// Where the best score of playing over the window is kept.
const BEST_KEY = "play.best";
// A press that moves less than this, in CSS pixels, is a click.
const DRAG_START = 4;
// How close the speech bubble comes to the window's edges, and how close its
// tail to the bubble's corners, in CSS pixels.
const BUBBLE_MARGIN = 8;
const TAIL_MARGIN = 10;

export type Box = { left: number; top: number; width: number; height: number };

export type SpeechBubble = {
	text: string;
	left: number;
	top: number;
	// Below Yap, where there is no room above it.
	below: boolean;
	// Where along the bubble its tail points up or down at Yap.
	tail: number;
};

const FORM_COMMANDS: Readonly<Record<string, FormId>> = {
	"mascot.drop": "drop",
	"mascot.dino": "dino",
	"mascot.viking": "viking",
};

// The keys that change the form while playing.
const FORM_KEYS: Readonly<Record<string, FormId>> = {
	Digit1: "drop",
	Digit2: "viking",
	Digit3: "dino",
};

// A prop of the page as Yap grabs it, in art pixels, `unit` CSS pixels each.
const gripOf = (prop: SceneProp, unit: number): Grip => ({
	x1: prop.box.left / unit,
	y1: prop.box.top / unit,
	x2: (prop.box.left + prop.box.width) / unit,
	y2: (prop.box.top + prop.box.height) / unit,
	move: (dx, dy, angle) => prop.move(dx * unit, dy * unit, angle),
	putBack: prop.putBack,
});

export const createMascot = (scene: SceneContext) => {
	let yap: Yap | undefined;
	let renderer: Renderer | undefined;
	let decorations: Decorations | undefined;
	let haze: Haze | undefined;
	// What there is to play with, while the player has Yap, and its canvas.
	let playground: Playground | undefined;
	let playfield: Playfield | undefined;
	// The score to beat there, from the plugin's storage.
	const best: Best = {
		best: 0,
		beaten(score) {
			best.best = score;
			void scene.storage.set(BEST_KEY, score);
		},
	};
	void scene.storage.get(BEST_KEY).then((stored) => {
		if (stored !== undefined) best.best = z.number().parse(stored);
	});
	// Yap's own noises, apart from its games'.
	const voice = new Sound();
	const mischief: Mischief = {
		grips: () => scene.findProps().map((prop) => gripOf(prop, unit)),
	};
	let sprite: HTMLCanvasElement | undefined;
	let light: HTMLCanvasElement | undefined;
	let handleElement: HTMLElement | undefined;
	let hudElement: HTMLCanvasElement | undefined;
	let bubbleElement: HTMLElement | undefined;
	let surfaces: SceneSurfaces | undefined;
	let settings: MascotSettings | undefined;
	let unit = 1;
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
	let bubble = $state<SpeechBubble>();
	let pool = $state<{ x: number; y: number; tone: string; glow: number }>();
	let shake = $state("");
	// How white the window flashes, as for a camera's flash.
	let flash = $state(0);
	let controlled = $state(false);
	let games = $state(false);
	let decorationsOn = $state(false);
	let hudFaded = $state(false);
	// Where the corner's portrait and hearts are, measured once they are drawn.
	let hudBox: DOMRect | undefined;
	// Where the keys go when the games close: back to playing Yap, or to
	// what had focus.
	let afterGames: HTMLElement | "yap" | undefined;

	const greet = () => yap?.say(LINES.hello);

	// Asshole mode runs while it is on and the games are closed.
	const misbehave = () =>
		yap?.setMischief(settings?.asshole && !games ? mischief : undefined);

	// What Yap's antics, and its moves while played, sound like this frame,
	// if its sound is on.
	const sound = (current: Yap, moves: readonly Effect[]) => {
		const cues = [...moves, ...current.takeCues()];
		if (settings?.sound !== true) return;
		if (cues.length > 0 || current.engine !== undefined) voice.wake();
		for (const cue of cues) voice.play(cue);
		voice.motor(current.engine);
	};

	const turn = (form: FormId) => {
		if (yap === undefined || yap.form === form) return;
		yap.transform(form);
		yap.say(TRANSFORMED[form]);
	};

	const fit = () => {
		if (surfaces === undefined || settings === undefined) return;
		const ratio = window.devicePixelRatio || 1;
		// CSS pixels to an art pixel, rounded to whole device pixels.
		const scale = Math.max(1, Math.round(settings.pixel * ratio));
		unit = scale / ratio;
		const width = window.innerWidth;
		const height = window.innerHeight;
		if (
			renderer !== undefined &&
			(width !== size.width || height !== size.height || scale !== size.scale)
		) {
			renderer.resize(width, height, unit, scale);
			decorations?.resize(width, height, unit);
			playfield?.resize(width, height, unit);
			haze?.resize(width, height, unit);
			size = { width, height, scale };
			hudBox = undefined;
		}
		const world = worldOf(surfaces, width, unit);
		if (yap === undefined) {
			yap = new Yap(world, Math.random, world.width * 0.6);
			greet();
		} else {
			yap.setWorld(world);
			playground?.setWorld(world);
		}
		yap.activity = settings.activity;
		misbehave();
	};

	// Where the bubble goes: over Yap, or under it where there is no room,
	// and inside the window, with its tail at Yap. It is measured as last
	// drawn, so a line that grows as it is typed settles a frame later.
	const placeBubble = (current: Yap, text: string): SpeechBubble => {
		const [hx, hy] = current.crown();
		const anchor = hx * unit;
		const width = bubbleElement?.offsetWidth ?? 0;
		const height = bubbleElement?.offsetHeight ?? 0;
		const left = Math.round(
			clamp(
				anchor - width / 2,
				BUBBLE_MARGIN,
				window.innerWidth - BUBBLE_MARGIN - width,
			),
		);
		const above = hy * unit - height;
		const below = above < BUBBLE_MARGIN;
		const top = Math.round(
			below ? current.mover.y * unit + BUBBLE_MARGIN : above,
		);
		const tail = Math.round(
			clamp(anchor - left, TAIL_MARGIN, width - TAIL_MARGIN),
		);
		return { text, left, top, below, tail };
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
		// Behind the corner's portrait and hearts, Yap shows through them.
		if (hudElement !== undefined) {
			hudBox ??= hudElement.getBoundingClientRect();
			const behind =
				next.left < hudBox.right &&
				next.left + next.width > hudBox.left &&
				next.top < hudBox.bottom &&
				next.top + next.height > hudBox.top;
			if (behind !== hudFaded) hudFaded = behind;
		}
		const [mx, my] = current.middle();
		const tone = `var(${MOOD_TONES[current.mood]})`;
		const glow = settings?.glow ?? 1;
		if (
			pool?.x !== mx * unit ||
			pool.y !== my * unit ||
			pool.tone !== tone ||
			pool.glow !== glow
		) {
			pool = { x: mx * unit, y: my * unit, tone, glow };
		}
		const said = current.bubble;
		if (said === undefined) {
			bubble = undefined;
		} else {
			const typed = said.text.slice(
				0,
				Math.max(0, Math.floor((current.t - said.from - 0.1) * 40)),
			);
			const next = placeBubble(current, typed);
			if (
				bubble?.text !== next.text ||
				bubble.left !== next.left ||
				bubble.top !== next.top ||
				bubble.below !== next.below ||
				bubble.tail !== next.tail
			) {
				bubble = next;
			}
		}
		const amount = current.shake > 0.3 ? current.shake * 0.5 : 0;
		const offset =
			amount === 0
				? ""
				: `translate(${Math.round((Math.random() * 2 - 1) * amount) * unit}px, ${Math.round((Math.random() * 2 - 1) * amount) * unit}px)`;
		if (offset !== shake) shake = offset;
		const white = Math.round(current.flash * 100) / 100;
		if (white !== flash) flash = white;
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
		const moves: Effect[] = [];
		while (carry >= STEP) {
			if (playground === undefined) current.update(STEP, NO_INPUT);
			else
				for (const event of playground.step(STEP, current, take(keys))) {
					const effect = moveSound(event);
					if (effect !== undefined) moves.push(effect);
				}
			carry -= STEP;
		}
		glow = mix(glow, tones[current.mood], 1 - Math.exp(-6 * STEP));
		// Whole channels, so a settled glow repeats exactly and nothing redraws.
		const shown: Rgb = [
			Math.round(glow[0]),
			Math.round(glow[1]),
			Math.round(glow[2]),
		];
		renderer.draw(current, shown);
		decorations?.draw(current, shown);
		if (playground !== undefined) playfield?.draw(playground);
		haze?.draw(current.mess.puffs);
		sound(current, moves);
		if (hudElement !== undefined && sprite !== undefined && light !== undefined)
			drawHud(
				hudElement,
				{ sprite, light, unit, scale: size.scale },
				current,
				shown,
				playground,
			);
		show(current);
	};

	const start = () => {
		if (sprite === undefined || light === undefined || renderer !== undefined)
			return;
		renderer = createRenderer(sprite, light);
		renderer.setBrightness(settings?.glow ?? 1);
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
			playground = new Playground(yap.world, Math.random, best);
			yap.say(LINES.control);
		}
		handleElement.focus();
	};

	const giveBack = (refocus: boolean) => {
		if (!controlled) return;
		controlled = false;
		keys.held.clear();
		keys.pressed.clear();
		if (yap !== undefined) playground?.end(yap);
		playground = undefined;
		// Back to the panels without the lifts.
		fit();
		yap?.setControlled(false);
		yap?.say(LINES.release);
		const target = returnFocus;
		returnFocus = undefined;
		if (!refocus) return;
		// Yap keeps no keys it is not playing with.
		if (target === undefined || target === handleElement) handleElement?.blur();
		else target.focus();
	};

	const openGames = () => {
		if (games) return;
		const active = document.activeElement;
		afterGames = controlled
			? "yap"
			: active instanceof HTMLElement
				? active
				: undefined;
		games = true;
		misbehave();
	};

	const closeGames = () => {
		games = false;
		misbehave();
		const target = afterGames;
		afterGames = undefined;
		// Once the arena has left the page, so focus can move.
		requestAnimationFrame(() => {
			if (target === "yap") takeControl();
			else target?.focus();
		});
	};

	const art = (event: PointerEvent): [number, number] => [
		event.clientX / unit,
		event.clientY / unit,
	];

	const watchPointer = (event: PointerEvent) => {
		yap?.point(art(event));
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
		scene.settings.watch((values) => {
			const was = settings;
			settings = readSettings(values);
			if (was !== undefined && was.asshole !== settings.asshole)
				yap?.say(settings.asshole ? LINES.assholeOn : LINES.assholeOff);
			if (was !== undefined && was.sound !== settings.sound)
				yap?.say(settings.sound ? LINES.unmuted : LINES.muted);
			// Muted, what is playing stops at once.
			if (!settings.sound) voice.dispose();
			decorationsOn = settings.decorations;
			renderer?.setBrightness(settings.glow);
			fit();
			// A theme change shows in the variables once the page has restyled.
			requestAnimationFrame(readTheme);
		}),
		scene.commands.register("mascot.show", greet),
		scene.commands.register("mascot.hide", () => scene.close()),
		scene.commands.register("mascot.control", takeControl),
		scene.commands.register("mascot.games", openGames),
		scene.commands.register("mascot.asshole", () =>
			scene.settings.set(ASSHOLE, settings?.asshole !== true),
		),
		scene.commands.register("mascot.mute", () =>
			scene.settings.set(SOUND, settings?.sound !== true),
		),
		...Object.entries(FORM_COMMANDS).map(([command, form]) =>
			scene.commands.register(command, () => turn(form)),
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
		get flash() {
			return flash;
		},
		get controlled() {
			return controlled;
		},
		get games() {
			return games;
		},
		get decorated() {
			return controlled && decorationsOn;
		},
		get hudFaded() {
			return hudFaded;
		},
		closeGames,
		sprite: ((element) => {
			sprite = element;
			start();
		}) satisfies Attachment<HTMLCanvasElement>,
		light: ((element) => {
			light = element;
			start();
		}) satisfies Attachment<HTMLCanvasElement>,
		// What grows on the panels in Yap's form, while played and the setting is on.
		decor: ((element) => {
			decorations = createDecorations(element);
			decorations.resize(window.innerWidth, window.innerHeight, unit);
			return () => {
				decorations = undefined;
			};
		}) satisfies Attachment<HTMLCanvasElement>,
		// The lifts, trampolines and bugs, while the player has Yap.
		play: ((element) => {
			playfield = createPlayfield(element);
			playfield.resize(window.innerWidth, window.innerHeight, unit);
			return () => {
				playfield = undefined;
			};
		}) satisfies Attachment<HTMLCanvasElement>,
		// The smoke of Yap's cigarette over the window.
		haze: ((element) => {
			haze = createHaze(element);
			haze.resize(window.innerWidth, window.innerHeight, unit);
			return () => {
				haze = undefined;
			};
		}) satisfies Attachment<HTMLCanvasElement>,
		// The element over Yap that takes the pointer, and the keys while the
		// player has Yap.
		handle: ((element) => {
			handleElement = element;
			return () => {
				handleElement = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		// The corner's portrait, hearts and special, while the player has Yap.
		hud: ((element) => {
			hudElement = element;
			return () => {
				hudElement = undefined;
				hudBox = undefined;
				hudFaded = false;
			};
		}) satisfies Attachment<HTMLCanvasElement>,
		// The speech bubble's element, measured to keep it inside the window.
		speech: ((element) => {
			bubbleElement = element;
			return () => {
				bubbleElement = undefined;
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
			if (controlled && event.code === "KeyG") {
				event.preventDefault();
				openGames();
				return;
			}
			// Enter starts a new run from the game over.
			if (
				event.code === "Enter" &&
				yap !== undefined &&
				playground?.again(yap) === true
			) {
				event.preventDefault();
				return;
			}
			const form = FORM_KEYS[event.code];
			if (controlled && form !== undefined) {
				event.preventDefault();
				turn(form);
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
			yap?.setMischief(undefined);
			voice.dispose();
			cancelAnimationFrame(frame);
			window.removeEventListener("pointermove", watchPointer);
			for (const registration of registrations) registration.dispose();
		},
	};
};

export type Mascot = ReturnType<typeof createMascot>;
