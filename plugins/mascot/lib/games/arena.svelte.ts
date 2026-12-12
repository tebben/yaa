// Yap's games over the whole window, the app dimmed behind: the menu with
// its live portraits, the hall of fame, and a game in its fixed field. Runs the game at 60 steps a second, reads the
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
import { type GameInfo, gamesOf, TABS, type Tab } from "./catalog.svelte.ts";
import { FIELD_H, FIELD_W, SHAFT_W } from "./field.ts";
import type { Game } from "./game.svelte.ts";
import { drawHud } from "./hud.svelte.ts";
import {
	drawHall,
	drawMenu,
	MENU_H,
	MENU_W,
	type MenuView,
	portraitAt,
} from "./menu.svelte.ts";
import {
	type MenuAction,
	type MenuScreen,
	menuAction,
	menuRepeats,
} from "./menu-keys.ts";
import { createPortraits } from "./portraits.svelte.ts";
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
	const portraits = createPortraits();
	// The menu as last drawn, under the live portraits.
	const base = context(document.createElement("canvas"));
	base.canvas.width = MENU_W;
	base.canvas.height = MENU_H;
	let tones: Tones | undefined;
	let glow: Rgb = [0, 0, 0];
	let boards: Boards = {};
	let tab: Tab = "drop";
	let pick = 0;
	let form: FormId = "drop";
	// The game under way, and which it is.
	let game: Game | undefined;
	let playing: GameInfo | undefined;
	let paused = false;
	let saved = false;
	let place: number | undefined;
	let fresh: Entry | undefined;
	let menuDirty = true;
	let frame = 0;
	let previous = 0;
	let carry = 0;

	let screen = $state<"menu" | "hall" | "game">("menu");
	let peek = $state(false);
	let blink = $state(false);
	let layout = $state({ menu: 0, field: 0 });

	// The picked game, if the tab has any.
	const info = (): GameInfo | undefined => gamesOf(tab)[pick];

	// The form a game is played as: the one chosen, if it can be.
	const played = (chosen: GameInfo): FormId =>
		chosen.forms.includes(form) ? form : (chosen.forms[0] ?? form);

	// Chooses the picked game's next form.
	const turn = () => {
		const chosen = info();
		if (chosen === undefined) return;
		const { forms } = chosen;
		form = forms[(forms.indexOf(played(chosen)) + 1) % forms.length] ?? form;
	};

	const moveTab = (step: 1 | -1) => {
		tab = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length] ?? tab;
		pick = 0;
	};

	const movePick = (step: 1 | -1) => {
		const count = gamesOf(tab).length;
		if (count > 0) pick = (pick + step + count) % count;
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

	const start = (chosen: GameInfo) => {
		playing = chosen;
		game = chosen.start(
			1000 + Math.floor(Math.random() * 90000),
			played(chosen),
		);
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

	const save = (ended: Game, id: string) => {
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
		if (screen !== "game") {
			drawMenus();
			return;
		}
		const current = game;
		const chosen = playing;
		if (current === undefined || chosen === undefined || tones === undefined)
			return;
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
				title: chosen.title,
				best: board(boards, chosen.id)[0]?.score,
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
		const chosen = playing;
		while (carry >= STEP) {
			carry -= STEP;
			if (screen === "menu") portraits.update(STEP);
			if (
				screen !== "game" ||
				current === undefined ||
				chosen === undefined ||
				paused ||
				peek
			)
				continue;
			current.update(STEP, take(keys), (effect) => sound.play(effect));
			if (current.state === "over" && !saved) {
				saved = true;
				save(current, chosen.id);
			}
		}
		draw();
	};

	// The menu or the hall of fame: drawn again only when something changed,
	// with the menu's live portraits over it every frame.
	const drawMenus = () => {
		const c = canvases.menu;
		if (c === undefined || tones === undefined) return;
		if (menuDirty) {
			menuDirty = false;
			const chosen = info();
			const view: MenuView = {
				tab,
				pick,
				form: chosen === undefined ? form : played(chosen),
				boards,
				fresh,
				music: sound.music,
				effects: sound.effects,
				now: new Date(),
			};
			if (screen === "hall") drawHall(base, view);
			else drawMenu(base, view);
		}
		c.clearRect(0, 0, MENU_W, MENU_H);
		c.drawImage(base.canvas, 0, 0);
		if (screen !== "menu") return;
		for (const each of TABS)
			portraits.draw(c, each, ...portraitAt(each), tones);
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

	const runMenuAction = (action: MenuAction) => {
		switch (action) {
			case "prev-game":
			case "next-game":
			case "prev-tab":
			case "next-tab":
			case "form":
				if (action === "prev-game") movePick(-1);
				else if (action === "next-game") movePick(1);
				else if (action === "prev-tab") moveTab(-1);
				else if (action === "next-tab") moveTab(1);
				else turn();
				fresh = undefined;
				menuDirty = true;
				sound.play("move");
				return;
			case "hall":
				screen = "hall";
				menuDirty = true;
				sound.play("select");
				return;
			case "menu":
				screen = "menu";
				menuDirty = true;
				sound.play("move");
				return;
			case "play": {
				const chosen = info();
				if (chosen === undefined) return;
				sound.play("select");
				start(chosen);
				return;
			}
			case "close":
				close();
				return;
		}
	};

	const gameKey = (code: string, current: Game, chosen: GameInfo) => {
		if (code === "Tab") {
			peek = !peek;
			return;
		}
		if (peek) return;
		if (current.state === "over") {
			if (current.overFor < 0.9) return;
			if (code === "Enter" || code === "Space") start(chosen);
			else if (code === "KeyM") showMenu();
			else if (code === "Escape") close();
			return;
		}
		if (paused) {
			if (code === "Escape" || code === "Enter") paused = false;
			else if (code === "KeyR") start(chosen);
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
		const current = game;
		const chosen = playing;
		const menuScreen: MenuScreen | undefined =
			screen === "hall"
				? "hall"
				: screen === "menu" || current === undefined || chosen === undefined
					? "menu"
					: undefined;
		if (menuScreen !== undefined) {
			const action = menuAction(menuScreen, event);
			if (action !== undefined) {
				event.preventDefault();
				sound.wake();
				if (event.repeat && !menuRepeats(action)) return;
				runMenuAction(action);
				return;
			}
		}
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		event.preventDefault();
		sound.wake();
		const code = event.code;
		if (event.repeat && !plays(code)) return;
		if (code === "KeyN" || code === "KeyV") {
			toggleSound(code);
			return;
		}
		if (menuScreen !== undefined) return;
		if (current !== undefined && chosen !== undefined)
			gameKey(code, current, chosen);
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
