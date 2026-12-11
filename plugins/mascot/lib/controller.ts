// How Yap moves, exactly: a box in whole art pixels that runs, jumps, jumps
// again in the air and dashes in eight directions, in the style of Celeste.
// Coyote time, a jump buffer, a variable jump height and a hang at the apex
// make it forgiving; moving one pixel at a time makes it stop exactly at
// walls and floors. The player and Yap's own wandering press the same input.
import { approach } from "./math.ts";
import { standsOn, type World } from "./world.ts";

export type Direction = -1 | 0 | 1;

export type Input = {
	x: Direction;
	// Up is -1; it aims a dash.
	y: Direction;
	jumpPressed: boolean;
	jumpHeld: boolean;
	dashPressed: boolean;
	// Down was pressed: drop through the panel Yap stands on.
	dropPressed: boolean;
};

export const NO_INPUT: Input = {
	x: 0,
	y: 0,
	jumpPressed: false,
	jumpHeld: false,
	dashPressed: false,
	dropPressed: false,
};

// Speeds in art pixels a second, times in seconds.
export const TUNE = {
	runSpeed: 120,
	accel: 1000,
	jumpSpeed: 205,
	// How long holding jump keeps the jump's speed.
	varJump: 0.13,
	airJumpSpeed: 185,
	gravity: 1000,
	maxFall: 300,
	dashSpeed: 300,
	dashTime: 0.14,
	dashCooldown: 0.2,
	coyote: 0.1,
	buffer: 0.1,
} as const;

export const HALF_WIDTH = 4;
export const HEIGHT = 18;

export type Mover = {
	// Feet centre, in whole art pixels, and what is left of a pixel.
	x: number;
	y: number;
	rx: number;
	ry: number;
	vx: number;
	vy: number;
	facing: 1 | -1;
	grounded: boolean;
	coyote: number;
	jumpBuffer: number;
	varJumpTimer: number;
	varJumpSpeed: number;
	dropTimer: number;
	airJumps: number;
	canDash: boolean;
	dashBuffer: number;
	dashTimer: number;
	dashCooldown: number;
	dashX: number;
	dashY: number;
};

export const mover = (x: number, y: number): Mover => ({
	x,
	y,
	rx: 0,
	ry: 0,
	vx: 0,
	vy: 0,
	facing: 1,
	grounded: true,
	coyote: 0,
	jumpBuffer: 0,
	varJumpTimer: 0,
	varJumpSpeed: 0,
	dropTimer: 0,
	airJumps: 1,
	canDash: true,
	dashBuffer: 0,
	dashTimer: 0,
	dashCooldown: 0,
	dashX: 0,
	dashY: 0,
});

export type MoveEvent =
	| { kind: "jump" }
	| { kind: "airJump" }
	| { kind: "dash"; x: number; y: number }
	// `speed` is how fast Yap was falling.
	| { kind: "land"; speed: number }
	// Yap ran into the window's side at `speed`.
	| { kind: "wall"; side: 1 | -1; speed: number };

const jump = (m: Mover, speed: number) => {
	m.vy = -speed;
	m.varJumpSpeed = m.vy;
	m.varJumpTimer = TUNE.varJump;
	m.jumpBuffer = 0;
	m.coyote = 0;
	m.grounded = false;
	m.dashTimer = 0;
};

const dash = (m: Mover, input: Input): MoveEvent => {
	const x = input.x === 0 && input.y === 0 ? m.facing : input.x;
	const length = Math.hypot(x, input.y);
	m.dashX = x / length;
	m.dashY = input.y / length;
	m.vx = m.dashX * TUNE.dashSpeed;
	m.vy = m.dashY * TUNE.dashSpeed;
	m.dashTimer = TUNE.dashTime;
	m.dashCooldown = TUNE.dashCooldown;
	m.dashBuffer = 0;
	m.canDash = false;
	m.varJumpTimer = 0;
	// The jump pressed with the dash is spent on it.
	m.jumpBuffer = 0;
	if (m.dashY < 0) m.grounded = false;
	return { kind: "dash", x: m.dashX, y: m.dashY };
};

// Moves one pixel at a time; stops at the window's sides.
const moveX = (m: Mover, world: World, amount: number): boolean => {
	m.rx += amount;
	let move = Math.round(m.rx);
	m.rx -= move;
	const step = Math.sign(move);
	while (move !== 0) {
		const next = m.x + step;
		if (next - HALF_WIDTH < 0 || next + HALF_WIDTH > world.width) {
			m.rx = 0;
			return true;
		}
		m.x = next;
		move -= step;
	}
	return false;
};

// Moves one pixel at a time; lands on the floor and on a panel's top from
// above, and stops at the window's top. The speed it landed at, if it did.
const moveY = (m: Mover, world: World, amount: number): number | undefined => {
	m.ry += amount;
	let move = Math.round(m.ry);
	m.ry -= move;
	const step = Math.sign(move);
	while (move !== 0) {
		if (step > 0 && standsOn(world, m.x, m.y, HALF_WIDTH, m.dropTimer > 0)) {
			const speed = m.vy;
			m.ry = 0;
			m.vy = 0;
			return speed;
		}
		if (step < 0 && m.y - HEIGHT <= 0) {
			m.vy = 0;
			m.ry = 0;
			return undefined;
		}
		m.y += step;
		move -= step;
	}
	if (m.y > world.floor) m.y = world.floor;
	return undefined;
};

// One step of `dt` seconds. `pace` scales running, as for zoomies or a heavy
// form.
export const step = (
	m: Mover,
	input: Input,
	world: World,
	dt: number,
	pace = 1,
): MoveEvent[] => {
	const events: MoveEvent[] = [];
	const max = TUNE.runSpeed * pace;
	if (input.x !== 0) m.facing = input.x;
	if (input.jumpPressed) m.jumpBuffer = TUNE.buffer;
	if (input.dashPressed) m.dashBuffer = TUNE.buffer;
	if (input.dropPressed && m.grounded && m.y < world.floor) {
		m.dropTimer = 0.12;
		m.grounded = false;
	}
	m.dashCooldown -= dt;
	if (m.dashBuffer > 0 && m.canDash && m.dashCooldown <= 0) {
		events.push(dash(m, input));
	}
	if (m.dashTimer > 0) {
		m.dashTimer -= dt;
		if (m.dashTimer <= 0) {
			m.vx *= 0.6;
			if (m.dashY < 0) m.vy *= 0.5;
		}
	} else {
		if (Math.abs(m.vx) > max && Math.sign(m.vx) === input.x) {
			m.vx = approach(m.vx, max * input.x, 400 * dt);
		} else {
			const grip = m.grounded ? 1 : 0.65;
			m.vx = approach(m.vx, input.x * max, grip * TUNE.accel * pace * dt);
		}
		// Gravity halves at the apex while jump is held, for a little hang.
		const hang = Math.abs(m.vy) < 40 && input.jumpHeld ? 0.5 : 1;
		m.vy = approach(m.vy, TUNE.maxFall, TUNE.gravity * hang * dt);
		if (m.varJumpTimer > 0) {
			if (input.jumpHeld) m.vy = Math.min(m.vy, m.varJumpSpeed);
			else m.varJumpTimer = 0;
			m.varJumpTimer -= dt;
		}
	}
	if (m.jumpBuffer > 0 && m.coyote > 0) {
		jump(m, TUNE.jumpSpeed);
		m.vx += input.x * 30;
		events.push({ kind: "jump" });
	} else if (m.jumpBuffer > 0 && !m.grounded && m.airJumps > 0) {
		m.airJumps -= 1;
		jump(m, TUNE.airJumpSpeed);
		events.push({ kind: "airJump" });
	}
	m.jumpBuffer -= dt;
	m.dashBuffer -= dt;

	const vx = m.vx;
	if (moveX(m, world, m.vx * dt)) {
		m.vx = 0;
		events.push({ kind: "wall", side: vx > 0 ? 1 : -1, speed: Math.abs(vx) });
	}
	const landed = moveY(m, world, m.vy * dt);
	if (landed !== undefined) {
		events.push({ kind: "land", speed: landed });
		if (m.dashY > 0) m.dashTimer = Math.min(m.dashTimer, 0);
	}
	m.dropTimer -= dt;
	m.grounded =
		m.vy >= 0 && standsOn(world, m.x, m.y, HALF_WIDTH, m.dropTimer > 0);
	if (m.grounded) {
		m.coyote = TUNE.coyote;
		m.airJumps = 1;
		if (m.dashTimer <= 0) m.canDash = true;
	} else {
		m.coyote -= dt;
	}
	return events;
};

// Puts Yap back inside a world that changed, such as after a resize.
export const keepInside = (m: Mover, world: World) => {
	m.x = Math.min(
		Math.max(m.x, HALF_WIDTH),
		Math.max(HALF_WIDTH, world.width - HALF_WIDTH),
	);
	if (m.y > world.floor) m.y = world.floor;
};
