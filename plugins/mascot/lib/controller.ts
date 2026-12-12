// How Yap moves, exactly: a box in whole art pixels that runs, jumps, jumps
// again in the air, slides down and jumps off the window's sides, dashes in
// eight directions, in the style of Celeste, and slams straight down.
// Coyote time, a jump buffer, a variable jump height and a hang at the apex
// make it forgiving; moving one pixel at a time makes it stop exactly at
// walls and floors. The player and Yap's own wandering press the same input.
import { approach, lerp } from "./math.ts";
import { standsOn, type World } from "./world.ts";

export type Direction = -1 | 0 | 1;

export type Input = {
	x: Direction;
	// Up is -1; it aims a dash.
	y: Direction;
	jumpPressed: boolean;
	jumpHeld: boolean;
	dashPressed: boolean;
	// Down was pressed: drop through the panel Yap stands on, or slam down
	// in the air.
	dropPressed: boolean;
	// The form's special move; Yap does it, the controller does not move.
	specialPressed: boolean;
};

export const NO_INPUT: Input = {
	x: 0,
	y: 0,
	jumpPressed: false,
	jumpHeld: false,
	dashPressed: false,
	dropPressed: false,
	specialPressed: false,
};

// `later` with the presses of `earlier` kept, for input that waited.
export const pressedSince = (earlier: Input, later: Input): Input => ({
	...later,
	jumpPressed: earlier.jumpPressed || later.jumpPressed,
	dashPressed: earlier.dashPressed || later.dashPressed,
	dropPressed: earlier.dropPressed || later.dropPressed,
	specialPressed: earlier.specialPressed || later.specialPressed,
});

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
	// A dash bursts out at dashFrom times dashSpeed and eases off to dashTo
	// times it, going as far as dashSpeed would in dashTime.
	dashSpeed: 300,
	dashFrom: 1.4,
	dashTo: 0.6,
	dashTime: 0.14,
	dashCooldown: 0.2,
	coyote: 0.1,
	buffer: 0.1,
	// The fastest fall while held against a wall.
	wallSlide: 60,
	// How fast a wall jump goes up and pushes away, and how long it keeps the
	// stick from pulling Yap straight back.
	wallJumpSpeed: 220,
	wallPush: 150,
	wallLock: 0.12,
	// A slam pops up a little and hangs a moment in the air, then falls
	// straight down, from slamStart speeding up to slamSpeed, so a short
	// slam still reads and a long one hits hard.
	slamHang: 0.13,
	slamPop: 70,
	slamStart: 160,
	slamAccel: 2600,
	slamSpeed: 560,
} as const;

export const HALF_WIDTH = 4;
// How flat Yap squeezes under the window's top: its feet go up to this far
// below it, so it fits on the top panels too.
export const SQUEEZED = 9;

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
	// The window side Yap touches in the air, if any.
	wall: Direction;
	wallLock: number;
	// A slam: the hang in the air, then the fall straight down.
	slam: "none" | "hang" | "fall";
	slamTimer: number;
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
	wall: 0,
	wallLock: 0,
	slam: "none",
	slamTimer: 0,
});

export type MoveEvent =
	| { kind: "jump" }
	| { kind: "airJump" }
	| { kind: "dash"; x: number; y: number }
	// `speed` is how fast Yap was falling.
	| { kind: "land"; speed: number }
	// Yap ran into the window's side at `speed`.
	| { kind: "wall"; side: 1 | -1; speed: number }
	// Yap slid down a wall, or jumped off it, away from `side`.
	| { kind: "slide"; side: 1 | -1 }
	| { kind: "wallJump"; side: 1 | -1 }
	// A slam started, and hit what Yap stands on.
	| { kind: "slam" }
	| { kind: "slamLand" };

const jump = (m: Mover, speed: number) => {
	m.vy = -speed;
	m.varJumpSpeed = m.vy;
	m.varJumpTimer = TUNE.varJump;
	m.jumpBuffer = 0;
	m.coyote = 0;
	m.grounded = false;
	m.dashTimer = 0;
};

// How fast a dash with `left` seconds to go is, against dashSpeed.
const dashPace = (left: number) =>
	lerp(TUNE.dashTo, TUNE.dashFrom, left / TUNE.dashTime);

const dash = (m: Mover, input: Input): MoveEvent => {
	const x = input.x === 0 && input.y === 0 ? m.facing : input.x;
	const length = Math.hypot(x, input.y);
	m.dashX = x / length;
	m.dashY = input.y / length;
	m.vx = m.dashX * TUNE.dashSpeed * TUNE.dashFrom;
	m.vy = m.dashY * TUNE.dashSpeed * TUNE.dashFrom;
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
// above, and stops squeezed flat under the window's top. The speed it landed
// at, if it did.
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
		if (step < 0 && m.y <= SQUEEZED) {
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
	// Just after a wall jump the stick cannot pull Yap back to the wall.
	const stick: Direction = m.wallLock > 0 ? 0 : input.x;
	m.wallLock -= dt;
	if (stick !== 0) m.facing = stick;
	if (input.jumpPressed) m.jumpBuffer = TUNE.buffer;
	if (input.dashPressed) m.dashBuffer = TUNE.buffer;
	const airborne = !m.grounded;
	if (input.dropPressed && m.grounded && m.y < world.floor) {
		m.dropTimer = 0.12;
		m.grounded = false;
	}
	// Down in the air slams, cutting a dash short; so does holding down while
	// dropping through a panel. Yap's own drop does not hold down, so it
	// only drops.
	const inAir = airborne && input.dropPressed;
	if (
		m.slam === "none" &&
		(inAir || (!m.grounded && input.y === 1 && m.dropTimer > 0))
	) {
		m.slam = "hang";
		m.slamTimer = TUNE.slamHang;
		m.varJumpTimer = 0;
		m.dashTimer = 0;
		// Only a slam in the air pops up; through a panel, Yap keeps
		// dropping through it while it hangs.
		if (inAir) m.vy = -TUNE.slamPop;
		else m.dropTimer = TUNE.slamHang + 0.05;
		events.push({ kind: "slam" });
	}
	// A jump cancels a slam: Yap air jumps if it has one left, or else falls
	// as it would.
	if (m.slam !== "none" && input.jumpPressed) m.slam = "none";
	m.dashCooldown -= dt;
	if (m.dashBuffer > 0 && m.canDash && m.dashCooldown <= 0) {
		// A dash cancels a slam.
		m.slam = "none";
		events.push(dash(m, input));
	}
	if (m.slam === "hang") {
		m.vx = 0;
		m.vy = approach(m.vy, 0, (TUNE.slamPop / TUNE.slamHang) * dt);
		m.slamTimer -= dt;
		if (m.slamTimer <= 0) {
			m.slam = "fall";
			m.vy = TUNE.slamStart;
		}
	} else if (m.slam === "fall") {
		m.vx = 0;
		m.vy = approach(m.vy, TUNE.slamSpeed, TUNE.slamAccel * dt);
	} else if (m.dashTimer > 0) {
		// Scaled, not set, so a dash stopped by a wall or the floor stays
		// stopped.
		const was = dashPace(m.dashTimer);
		m.dashTimer -= dt;
		if (m.dashTimer > 0) {
			const ease = dashPace(m.dashTimer) / was;
			m.vx *= ease;
			m.vy *= ease;
		} else {
			// What it carries on with: as fast as a dash at an even speed did.
			m.vx *= 0.6 / was;
			m.vy *= (m.dashY < 0 ? 0.5 : 1) / was;
		}
	} else {
		if (Math.abs(m.vx) > max && Math.sign(m.vx) === input.x) {
			m.vx = approach(m.vx, max * input.x, 400 * dt);
		} else {
			const grip = m.grounded ? 1 : 0.65;
			const aim = m.wallLock > 0 ? Math.sign(m.vx) : input.x;
			m.vx = approach(m.vx, aim * max, grip * TUNE.accel * pace * dt);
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
	// Held against a wall, Yap slides down it slowly.
	if (
		m.slam === "none" &&
		!m.grounded &&
		m.wall !== 0 &&
		stick === m.wall &&
		m.vy > TUNE.wallSlide &&
		m.dashTimer <= 0
	) {
		m.vy = TUNE.wallSlide;
		events.push({ kind: "slide", side: m.wall });
	}
	if (m.slam !== "none") {
		// A slam takes no jumps until it lands.
	} else if (m.jumpBuffer > 0 && m.coyote <= 0 && !m.grounded && m.wall !== 0) {
		// A wall jump comes before the air jump, and gives the dash back.
		const side = m.wall;
		jump(m, TUNE.wallJumpSpeed);
		m.vx = -side * TUNE.wallPush;
		m.facing = side > 0 ? -1 : 1;
		m.wallLock = TUNE.wallLock;
		m.canDash = true;
		events.push({ kind: "wallJump", side });
	} else if (m.jumpBuffer > 0 && m.coyote > 0) {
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
	if (landed !== undefined && m.slam !== "none") {
		m.slam = "none";
		events.push({ kind: "slamLand" });
	} else if (landed !== undefined) {
		events.push({ kind: "land", speed: landed });
		if (m.dashY > 0) m.dashTimer = Math.min(m.dashTimer, 0);
	}
	m.dropTimer -= dt;
	m.grounded =
		m.vy >= 0 && standsOn(world, m.x, m.y, HALF_WIDTH, m.dropTimer > 0);
	m.wall = m.grounded
		? 0
		: m.x - HALF_WIDTH <= 0
			? -1
			: m.x + HALF_WIDTH >= world.width
				? 1
				: 0;
	if (m.grounded) {
		m.coyote = TUNE.coyote;
		m.airJumps = 1;
		if (m.dashTimer <= 0) m.canDash = true;
	} else {
		m.coyote -= dt;
	}
	return events;
};

// Throws Yap up at `speed`, as off a bug it stomped or a trampoline: held,
// jump keeps the speed a little longer, as for a jump, and the air jump and
// the dash come back.
export const bounce = (m: Mover, speed: number) => {
	jump(m, speed);
	m.slam = "none";
	m.dropTimer = 0;
	m.ry = 0;
	m.airJumps = 1;
	m.canDash = true;
};

// How far Yap on the ground runs on at full tilt at `pace` before it stops,
// in art pixels.
export const brake = (pace: number) =>
	(TUNE.runSpeed ** 2 * pace) / (2 * TUNE.accel);

// Puts Yap back inside a world that changed, such as after a resize.
export const keepInside = (m: Mover, world: World) => {
	m.x = Math.min(
		Math.max(m.x, HALF_WIDTH),
		Math.max(HALF_WIDTH, world.width - HALF_WIDTH),
	);
	if (m.y > world.floor) m.y = world.floor;
};
