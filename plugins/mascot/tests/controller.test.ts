import { describe, expect, it } from "vitest";
import {
	HALF_WIDTH,
	type Input,
	type MoveEvent,
	mover,
	NO_INPUT,
	step,
	TUNE,
	type World,
} from "../engine.ts";

const STEP = 1 / 60;

const world: World = {
	width: 300,
	floor: 200,
	platforms: [{ x1: 100, x2: 160, y: 170 }],
};

const run = (
	m: ReturnType<typeof mover>,
	frames: number,
	input: (frame: number) => Partial<Input> = () => ({}),
) => {
	const events: MoveEvent[] = [];
	let top = m.y;
	for (let frame = 0; frame < frames; frame++) {
		events.push(...step(m, { ...NO_INPUT, ...input(frame) }, world, STEP));
		top = Math.min(top, m.y);
	}
	return { events, top };
};

// What happened, without the soft landings of standing still.
const kinds = (events: readonly MoveEvent[]) =>
	events
		.filter((event) => event.kind !== "land" || event.speed >= 60)
		.map((event) => event.kind);

describe("the controller", () => {
	it("keeps a Yap standing still on whole pixels, without landing again", () => {
		const m = mover(40, world.floor);
		const { events } = run(m, 240);
		expect([m.x, m.y, m.rx, m.ry]).toEqual([40, 200, 0, 0]);
		expect(events.filter((e) => e.kind === "land" && e.speed >= 60)).toEqual(
			[],
		);
	});

	it("jumps higher the longer jump is held", () => {
		const held = run(mover(40, world.floor), 90, (f) => ({
			jumpPressed: f === 0,
			jumpHeld: true,
		}));
		const tapped = run(mover(40, world.floor), 90, (f) => ({
			jumpPressed: f === 0,
			jumpHeld: f === 0,
		}));
		const reach =
			TUNE.jumpSpeed * TUNE.varJump + TUNE.jumpSpeed ** 2 / (2 * TUNE.gravity);
		expect(world.floor - held.top).toBeGreaterThan(reach - 6);
		expect(world.floor - held.top).toBeLessThan(reach + 6);
		expect(tapped.top).toBeGreaterThan(held.top);
	});

	it("jumps once more in the air, and again only after landing", () => {
		const m = mover(40, world.floor);
		const press = new Set([0, 20, 30]);
		const { events } = run(m, 120, (f) => ({
			jumpPressed: press.has(f),
			jumpHeld: press.has(f),
		}));
		expect(events.filter((e) => e.kind === "jump")).toHaveLength(1);
		expect(events.filter((e) => e.kind === "airJump")).toHaveLength(1);
		expect(m.grounded).toBe(true);
		expect(m.airJumps).toBe(1);
	});

	it("dashes the way Yap faces, and once in the air until it lands", () => {
		const m = mover(40, world.floor);
		const { events } = run(m, 30, (f) => ({ dashPressed: f === 0 }));
		const dash = events.find((e) => e.kind === "dash");
		expect(dash).toEqual({ kind: "dash", x: 1, y: 0 });
		expect(m.x - 40).toBeGreaterThan(TUNE.dashSpeed * TUNE.dashTime * 0.8);
		const air = mover(40, world.floor);
		const airborne = run(air, 21, (f) => ({
			jumpPressed: f === 0,
			jumpHeld: true,
			dashPressed: f === 8 || f === 20,
		}));
		expect(air.grounded).toBe(false);
		expect(airborne.events.filter((e) => e.kind === "dash")).toHaveLength(1);
		const landed = run(air, 90, (f) => ({ dashPressed: f === 89 }));
		expect(landed.events.filter((e) => e.kind === "dash")).toHaveLength(1);
	});

	it("dashes in eight directions at the same speed", () => {
		const m = mover(40, world.floor);
		const events = step(
			m,
			{ ...NO_INPUT, x: 1, y: -1, dashPressed: true },
			world,
			STEP,
		);
		const [dash] = events;
		expect(dash?.kind).toBe("dash");
		expect(m.vx).toBeCloseTo(-m.vy);
	});

	it("bursts out of a dash and eases off, going as far as at an even speed", () => {
		const m = mover(40, world.floor);
		const speeds: number[] = [];
		run(m, Math.round(TUNE.dashTime * 60), (f) => {
			speeds.push(m.vx);
			return { x: 1, dashPressed: f === 0 };
		});
		expect(speeds[1]).toBeGreaterThan(1.2 * TUNE.dashSpeed);
		expect(m.vx).toBeLessThan(0.8 * TUNE.dashSpeed);
		expect(m.x - 40).toBeCloseTo(TUNE.dashSpeed * TUNE.dashTime, -1);
	});

	it("jumps up through a panel and lands on its top", () => {
		const m = mover(130, world.floor);
		run(m, 120, (f) => ({ jumpPressed: f === 0, jumpHeld: true }));
		expect([m.y, m.grounded]).toEqual([170, true]);
	});

	it("drops through a panel to the floor", () => {
		const m = mover(130, 170);
		run(m, 2);
		expect(m.grounded).toBe(true);
		run(m, 60, (f) => ({ dropPressed: f === 0 }));
		expect(m.y).toBe(world.floor);
	});

	it("slams: pops up and hangs a moment, then falls straight down fast", () => {
		const m = mover(40, world.floor);
		run(m, 20, (f) => ({ jumpPressed: f === 0, jumpHeld: true, x: 1 }));
		const at = { x: m.x, y: m.y };
		const hang = run(m, 4, (f) => ({ dropPressed: f === 0, x: 1 }));
		expect(hang.events).toEqual([{ kind: "slam" }]);
		expect(m.x).toBe(at.x);
		expect(m.y).toBeLessThan(at.y);
		run(m, Math.ceil(TUNE.slamHang / STEP));
		expect(m.slam).toBe("fall");
		const fell: string[] = [];
		for (let frame = 0; frame < 30 && m.slam !== "none"; frame++)
			fell.push(...kinds(run(m, 1, () => ({ x: 1 })).events));
		expect(fell).toEqual(["slamLand"]);
		expect([m.x, m.y]).toEqual([at.x, world.floor]);
	});

	it("slams faster the longer it falls, up to its top speed", () => {
		const m = mover(40, 20);
		m.grounded = false;
		run(m, Math.ceil(TUNE.slamHang / STEP) + 1, (f) => ({
			dropPressed: f === 0,
		}));
		const early = m.vy;
		run(m, 10);
		expect(early).toBeLessThan(m.vy);
		expect(m.vy).toBe(TUNE.slamSpeed);
	});

	it("lands a slam on a panel's top, and a dash cancels one", () => {
		const m = mover(130, 120);
		m.grounded = false;
		const { events } = run(m, 30, (f) => ({ dropPressed: f === 0 }));
		expect(kinds(events)).toEqual(["slam", "slamLand"]);
		expect(m.y).toBe(170);
		const air = mover(40, 120);
		air.grounded = false;
		const dashed = run(air, 3, (f) => ({
			dropPressed: f === 0,
			dashPressed: f === 2,
			x: 1,
		}));
		expect(dashed.events.map((e) => e.kind)).toEqual(["slam", "dash"]);
		expect(air.slam).toBe("none");
	});

	it("cancels a slam with a jump: an air jump if one is left, or a plain fall", () => {
		const air = mover(40, 120);
		air.grounded = false;
		const jumped = run(air, 8, (f) => ({
			dropPressed: f === 0,
			jumpPressed: f === 4,
			jumpHeld: f >= 4,
		}));
		expect(kinds(jumped.events)).toEqual(["slam", "airJump"]);
		expect(air.slam).toBe("none");
		expect(air.vy).toBeLessThan(0);
		const spent = mover(40, 120);
		spent.grounded = false;
		spent.airJumps = 0;
		const fell = run(spent, 8, (f) => ({
			dropPressed: f === 0,
			jumpPressed: f === 4,
		}));
		expect(kinds(fell.events)).toEqual(["slam"]);
		expect(spent.slam).toBe("none");
		expect(spent.vy).toBeLessThan(TUNE.slamSpeed);
	});

	it("slams through a panel when down stays held, and only drops when not", () => {
		const held = mover(130, 170);
		const slammed = run(held, 30, (f) => ({ dropPressed: f === 0, y: 1 }));
		expect(kinds(slammed.events)).toEqual(["slam", "slamLand"]);
		expect(held.y).toBe(world.floor);
		const tapped = mover(130, 170);
		const dropped = run(tapped, 60, (f) => ({ dropPressed: f === 0 }));
		expect(dropped.events.some((e) => e.kind === "slam")).toBe(false);
		expect(tapped.y).toBe(world.floor);
	});

	it("cannot drop through a solid platform", () => {
		const rock: World = {
			...world,
			platforms: [{ x1: 100, x2: 160, y: 170, solid: true }],
		};
		const m = mover(130, 170);
		for (let frame = 0; frame < 60; frame++)
			step(m, { ...NO_INPUT, dropPressed: frame === 0 }, rock, STEP);
		expect([m.y, m.grounded]).toEqual([170, true]);
	});

	it("stops exactly at the window's side", () => {
		const m = mover(250, world.floor);
		const { events } = run(m, 120, () => ({ x: 1 }));
		expect(m.x).toBe(world.width - HALF_WIDTH);
		expect(events.some((e) => e.kind === "wall")).toBe(true);
	});

	it("slides slowly down a wall it is held against", () => {
		const m = mover(world.width - HALF_WIDTH, 60);
		m.grounded = false;
		const { events } = run(m, 40, () => ({ x: 1 }));
		expect(m.wall).toBe(1);
		expect(m.vy).toBe(TUNE.wallSlide);
		expect(events.some((e) => e.kind === "slide")).toBe(true);
	});

	it("jumps off a wall, away from it, with the dash back", () => {
		const m = mover(world.width - HALF_WIDTH, 60);
		m.grounded = false;
		m.canDash = false;
		m.airJumps = 0;
		run(m, 20, () => ({ x: 1 }));
		const { events } = run(m, 12, (f) => ({
			x: 1,
			jumpPressed: f === 0,
			jumpHeld: true,
		}));
		expect(events.filter((e) => e.kind === "wallJump")).toEqual([
			{ kind: "wallJump", side: 1 },
		]);
		expect(m.x).toBeLessThan(world.width - HALF_WIDTH - 10);
		expect(m.vy).toBeLessThan(0);
		expect(m.canDash).toBe(true);
	});

	it("climbs a wall by jumping off it and steering back to it", () => {
		const tall: World = { width: 120, floor: 400, platforms: [] };
		const m = mover(tall.width - HALF_WIDTH, 300);
		m.grounded = false;
		let since = 99;
		let jumps = 0;
		for (let frame = 0; frame < 240; frame++) {
			const press = m.wall === 1 && since > 3;
			if (press) {
				since = 0;
				jumps++;
			}
			since++;
			step(
				m,
				{ ...NO_INPUT, x: 1, jumpPressed: press, jumpHeld: since < 12 },
				tall,
				STEP,
			);
		}
		expect(jumps).toBeGreaterThan(4);
		expect(300 - m.y).toBeGreaterThan(100);
	});

	it("does not wall jump from the ground", () => {
		const m = mover(world.width - HALF_WIDTH, world.floor);
		const { events } = run(m, 10, (f) => ({ x: 1, jumpPressed: f === 0 }));
		expect(events.some((e) => e.kind === "wallJump")).toBe(false);
		expect(events.some((e) => e.kind === "jump")).toBe(true);
	});
});
