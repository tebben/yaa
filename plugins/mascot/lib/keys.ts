// The keys that play Yap, by the key's place on the keyboard, so they work
// on any layout: WASD or the arrows move and aim, W, Up and Space jump,
// Shift, X or J dash, S or Down drops and slams, and E or L does the form's
// special move.
import type { Direction, Input } from "./controller.ts";

type Action = "left" | "right" | "up" | "down" | "jump" | "dash" | "special";

const ACTIONS: Readonly<Record<string, readonly Action[]>> = {
	KeyA: ["left"],
	ArrowLeft: ["left"],
	KeyD: ["right"],
	ArrowRight: ["right"],
	KeyW: ["up", "jump"],
	ArrowUp: ["up", "jump"],
	KeyS: ["down"],
	ArrowDown: ["down"],
	Space: ["jump"],
	KeyK: ["jump"],
	ShiftLeft: ["dash"],
	ShiftRight: ["dash"],
	KeyX: ["dash"],
	KeyJ: ["dash"],
	KeyE: ["special"],
	KeyL: ["special"],
};

// The keys held now and the actions pressed since the last step.
export type Pad = { held: Set<string>; pressed: Set<Action> };

export const pad = (): Pad => ({ held: new Set(), pressed: new Set() });

// Whether the key plays Yap.
export const plays = (code: string) => code in ACTIONS;

export const keyDown = (p: Pad, code: string) => {
	if (p.held.has(code)) return;
	p.held.add(code);
	for (const action of ACTIONS[code] ?? []) p.pressed.add(action);
};

export const keyUp = (p: Pad, code: string) => {
	p.held.delete(code);
};

const holding = (p: Pad, action: Action) =>
	[...p.held].some((code) => ACTIONS[code]?.includes(action) === true);

const axis = (negative: boolean, positive: boolean): Direction =>
	negative === positive ? 0 : negative ? -1 : 1;

// The input for one step; what was pressed counts once.
export const take = (p: Pad): Input => {
	const input: Input = {
		x: axis(holding(p, "left"), holding(p, "right")),
		y: axis(holding(p, "up"), holding(p, "down")),
		jumpPressed: p.pressed.has("jump"),
		jumpHeld: holding(p, "jump"),
		dashPressed: p.pressed.has("dash"),
		dropPressed: p.pressed.has("down"),
		specialPressed: p.pressed.has("special"),
	};
	p.pressed.clear();
	return input;
};
