// Yap's games over the whole window, the app dimmed behind: the menu, and a
// game in its fixed field. Runs the game at 60 steps a second, reads the
// keys while it has focus, keeps the boards and the sound choices in the
// plugin's storage, and plays the music and sounds.
import type { SceneContext } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";
import * as z from "zod";
import type { FormId } from "../forms.ts";
import { keyDown, keyUp, pad, plays, take } from "../keys.ts";
import { mix, type Rgb } from "../math.ts";
import { createRenderer, type Renderer } from "../renderer.svelte.ts";
import { readTones, type Tones } from "../tones.svelte.ts";
import { GAMES, type GameInfo } from "./catalog.svelte.ts";
import { FIELD_H, FIELD_W, SHAFT_W } from "./field.ts";
import type { Game } from "./game.svelte.ts";
import { drawHud } from "./hud.svelte.ts";
import { drawMenu, MENU_H, MENU_W } from "./menu.svelte.ts";
import {
	addRun,
	type Boards,
	board,
	type Entry,
	readBoards,
} from "./scores.ts";
import { Sound } from "./sound.svelte.ts";

const STEP = 1 / 60;
const BOARDS_KEY = "games.boards";
const SOUND_KEY = "games.sound";

const soundChoices = z.object({ music: z.boolean(), effects: z.boolean() });

const context = (element: HTMLCanvasElement) => {
	const found = element.getContext("2d");
	if (found === null) throw new Error("No 2D canvas for Yap's games");
	return found;
};

// CSS pixels to a field pixel: the largest whole number of device pixels
// that fits `columns` by `rows` in the window.
const fitScale = (columns: number, rows: number) => {
	const ratio = window.devicePixelRatio || 1;
	const device = Math.max(
		1,
		Math.floor(
			Math.min(
				(window.innerWidth * ratio) / columns,
				(window.innerHeight * ratio) / rows,
			),
		),
	);
	return { unit: device / ratio, device };
};

type Canvases = {
	menu: CanvasRenderingContext2D | undefined;
	world: CanvasRenderingContext2D | undefined;
	glow: CanvasRenderingContext2D | undefined;
	hud: CanvasRenderingContext2D | undefined;
	sprite: HTMLCanvasElement | undefined;
	light: HTMLCanvasElement | undefined;
};

export const createArena = (scene: SceneContext, close: () => void) => {
	const sound = new Sound();
	const keys = pad();
	const canvases: Canvases = {
		menu: undefined,
		world: undefined,
		glow: undefined,
		hud: undefined,
		sprite: undefined,
		light: undefined,
	};
	let renderer: Renderer | undefined;
	let tones: Tones | undefined;
	let glow: Rgb = [0, 0, 0];
	let boards: Boards = {};
	let pick = 0;
	let form: FormId = "drop";
	let game: Game | undefined;
	let paused = false;
	let saved = false;
	let place: number | undefined;
	let fresh: Entry | undefined;
	let menuDirty = true;
	let frame = 0;
	let previous = 0;
	let carry = 0;

	let screen = $state<"menu" | "game">("menu");
	let peek = $state(false);
	let blink = $state(false);
	let layout = $state({ menu: 0, field: 0 });

	const info = (): GameInfo => {
		const found = GAMES[pick];
		if (found === undefined) throw new Error(`No game ${pick}`);
		return found;
	};

	// The form the picked game is played as: the one chosen, if it can be.
	const played = (): FormId => {
		const { forms } = info();
		return forms.includes(form) ? form : (forms[0] ?? form);
	};

	// Chooses the picked game's next or previous form.
	const turn = (step: 1 | -1) => {
		const { forms } = info();
		const at = forms.indexOf(played());
		form = forms[(at + step + forms.length) % forms.length] ?? form;
	};

	const fit = () => {
		const menu = fitScale(MENU_W, MENU_H);
		const field = fitScale(FIELD_W, FIELD_H);
		layout = { menu: menu.unit, field: field.unit };
		renderer?.resize(
			SHAFT_W * field.unit,
			FIELD_H * field.unit,
			field.unit,
			field.device,
		);
	};

	const keepBoards = () => void scene.storage.set(BOARDS_KEY, boards);
	const keepSound = () =>
		void scene.storage.set(SOUND_KEY, {
			music: sound.music,
			effects: sound.effects,
		});

	const showMenu = () => {
		screen = "menu";
		paused = false;
		peek = false;
		menuDirty = true;
		sound.setMusic(undefined);
	};

	const start = () => {
		const chosen = info();
		game = chosen.start(1000 + Math.floor(Math.random() * 90000), played());
		screen = "game";
		paused = false;
		peek = false;
		saved = false;
		place = undefined;
		fresh = undefined;
		keys.held.clear();
		keys.pressed.clear();
		sound.play("yap");
		sound.setMusic(chosen.song);
	};

	const save = (ended: Game) => {
		const id = info().id;
		const run: Entry = {
			score: ended.score,
			detail: ended.detail(),
			date: new Date().toISOString(),
			seed: ended.seed,
			form: ended.yap.form,
		};
		const added = addRun(boards, id, run);
		boards = added.boards;
		place = added.place;
		fresh = added.place === undefined ? undefined : run;
		keepBoards();
		if (added.place === 0) setTimeout(() => sound.play("best"), 900);
	};

	const draw = () => {
		if (screen === "menu") {
			if (!menuDirty || canvases.menu === undefined) return;
			menuDirty = false;
			drawMenu(canvases.menu, {
				games: GAMES,
				pick,
				form: played(),
				board: board(boards, info().id),
				fresh,
				music: sound.music,
				effects: sound.effects,
				now: new Date(),
			});
			return;
		}
		const current = game;
		if (current === undefined || tones === undefined) return;
		if (canvases.world !== undefined) current.drawWorld(canvases.world);
		if (canvases.glow !== undefined) current.drawGlow(canvases.glow);
		glow = mix(glow, tones[current.yap.mood], 1 - Math.exp(-6 * STEP));
		renderer?.draw(current.yap, [
			Math.round(glow[0]),
			Math.round(glow[1]),
			Math.round(glow[2]),
		]);
		const blinking = current.invuln > 0 && Math.floor(current.t * 12) % 2 === 0;
		if (blinking !== blink) blink = blinking;
		if (canvases.hud !== undefined) {
			drawHud(canvases.hud, current, {
				title: info().title,
				best: board(boards, info().id)[0]?.score,
				paused,
				peek,
				music: sound.music,
				effects: sound.effects,
				place,
			});
		}
	};

	const tick = (now: number) => {
		frame = requestAnimationFrame(tick);
		carry = Math.min(
			carry + (previous === 0 ? STEP : (now - previous) / 1000),
			STEP * 5,
		);
		previous = now;
		const current = game;
		while (carry >= STEP) {
			carry -= STEP;
			if (screen !== "game" || current === undefined || paused || peek)
				continue;
			current.update(STEP, take(keys), (effect) => sound.play(effect));
			if (current.state === "over" && !saved) {
				saved = true;
				save(current);
			}
		}
		draw();
	};

	const startRenderer = () => {
		if (
			canvases.sprite === undefined ||
			canvases.light === undefined ||
			renderer !== undefined
		)
			return;
		renderer = createRenderer(canvases.sprite, canvases.light);
		fit();
	};

	const fieldCanvas =
		(name: "world" | "glow" | "hud"): Attachment<HTMLCanvasElement> =>
		(element) => {
			element.width = FIELD_W;
			element.height = FIELD_H;
			canvases[name] = context(element);
			return () => {
				canvases[name] = undefined;
			};
		};

	const toggleSound = (code: string) => {
		if (code === "KeyN") sound.music = !sound.music;
		else sound.effects = !sound.effects;
		keepSound();
		menuDirty = true;
	};

	const menuKey = (code: string) => {
		const moves: Readonly<Record<string, () => void>> = {
			ArrowUp: () => {
				pick = (pick + GAMES.length - 1) % GAMES.length;
			},
			ArrowDown: () => {
				pick = (pick + 1) % GAMES.length;
			},
			ArrowLeft: () => turn(-1),
			ArrowRight: () => turn(1),
		};
		const aliases: Readonly<Record<string, string>> = {
			KeyW: "ArrowUp",
			KeyS: "ArrowDown",
			KeyA: "ArrowLeft",
			KeyD: "ArrowRight",
		};
		const move = moves[aliases[code] ?? code];
		if (move !== undefined) {
			move();
			fresh = undefined;
			menuDirty = true;
			sound.play("move");
		} else if (code === "Enter" || code === "Space") {
			sound.play("select");
			start();
		} else if (code === "Escape" || code === "KeyG") {
			close();
		}
	};

	const gameKey = (code: string, current: Game) => {
		if (code === "Tab") {
			peek = !peek;
			return;
		}
		if (peek) return;
		if (current.state === "over") {
			if (current.overFor < 0.9) return;
			if (code === "Enter" || code === "Space") start();
			else if (code === "KeyM") showMenu();
			else if (code === "Escape") close();
			return;
		}
		if (paused) {
			if (code === "Escape" || code === "Enter") paused = false;
			else if (code === "KeyR") start();
			else if (code === "KeyM") showMenu();
			else if (code === "KeyQ") close();
			return;
		}
		if (code === "Escape") {
			paused = true;
			keys.held.clear();
		} else if (plays(code)) keyDown(keys, code);
	};

	const keydown = (event: KeyboardEvent) => {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		event.preventDefault();
		sound.wake();
		const code = event.code;
		if (event.repeat && !plays(code)) return;
		if (code === "KeyN" || code === "KeyV") {
			toggleSound(code);
			return;
		}
		const current = game;
		if (screen === "menu" || current === undefined) menuKey(code);
		else gameKey(code, current);
	};

	// Leaving the arena for the app pauses a game under way.
	const focusout = () => {
		keys.held.clear();
		if (game?.state === "play") paused = true;
	};

	void Promise.all([
		scene.storage.get(BOARDS_KEY),
		scene.storage.get(SOUND_KEY),
	]).then(([storedBoards, storedSound]) => {
		boards = readBoards(storedBoards);
		if (storedSound !== undefined) {
			const choices = soundChoices.parse(storedSound);
			sound.music = choices.music;
			sound.effects = choices.effects;
		}
		menuDirty = true;
	});

	window.addEventListener("resize", fit);
	tones = readTones(document.documentElement);
	glow = tones.idle;
	fit();
	frame = requestAnimationFrame(tick);

	return {
		get screen() {
			return screen;
		},
		get peek() {
			return peek;
		},
		get blink() {
			return blink;
		},
		// CSS pixels to a pixel of the menu and of the field.
		get layout() {
			return layout;
		},
		menu: ((element) => {
			element.width = MENU_W;
			element.height = MENU_H;
			canvases.menu = context(element);
			menuDirty = true;
			return () => {
				canvases.menu = undefined;
			};
		}) satisfies Attachment<HTMLCanvasElement>,
		world: fieldCanvas("world"),
		glow: fieldCanvas("glow"),
		hud: fieldCanvas("hud"),
		sprite: ((element) => {
			canvases.sprite = element;
			startRenderer();
		}) satisfies Attachment<HTMLCanvasElement>,
		light: ((element) => {
			canvases.light = element;
			startRenderer();
		}) satisfies Attachment<HTMLCanvasElement>,
		// The arena's element: it takes focus when it opens and reads the keys
		// while it has it, as the element marked to capture them.
		root: ((element) => {
			const listeners = {
				keydown,
				keyup: (event: KeyboardEvent) => keyUp(keys, event.code),
				focusout,
				pointerdown: () => sound.wake(),
			} as const;
			element.addEventListener("keydown", listeners.keydown);
			element.addEventListener("keyup", listeners.keyup);
			element.addEventListener("focusout", listeners.focusout);
			element.addEventListener("pointerdown", listeners.pointerdown);
			element.focus();
			return () => {
				element.removeEventListener("keydown", listeners.keydown);
				element.removeEventListener("keyup", listeners.keyup);
				element.removeEventListener("focusout", listeners.focusout);
				element.removeEventListener("pointerdown", listeners.pointerdown);
			};
		}) satisfies Attachment<HTMLElement>,
		dispose() {
			cancelAnimationFrame(frame);
			window.removeEventListener("resize", fit);
			sound.dispose();
		},
	};
};

export type Arena = ReturnType<typeof createArena>;
