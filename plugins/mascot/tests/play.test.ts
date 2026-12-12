import { describe, expect, it } from "vitest";
import {
	type BugKind,
	COMBO_TIME,
	challenge,
	dropSpring,
	EMERGE,
	GEM_TIME,
	GEM_WORTH,
	ground,
	HIGH,
	hatch,
	hit,
	type Input,
	LEAK_GROW,
	layOut,
	lift,
	moveLift,
	mover,
	multiplier,
	NO_INPUT,
	NULL_CYCLE,
	NULL_SOLID,
	OVER_READY,
	Playground,
	placeGem,
	SPRING_BOUNCES,
	SPRING_SPEED,
	SQUEEZED,
	step,
	TUNE,
	WORTH,
	type World,
	worthOf,
	Yap,
} from "../engine.ts";

const STEP = 1 / 60;

// The usual window at Normal size: three panels under the header, a
// terminal under the middle one, and the footer.
const window: World = {
	width: 360,
	floor: 218,
	platforms: [
		{ x1: 74, x2: 133, y: 11 },
		{ x1: 135, x2: 280, y: 11 },
		{ x1: 282, x2: 359, y: 11 },
		{ x1: 135, x2: 280, y: 180 },
	],
};

const floor = { x1: 0, x2: window.width, y: window.floor };

const seeded = (seed: number) => {
	let state = seed;
	return () => {
		state = (state * 1664525 + 1013904223) % 2 ** 32;
		return state / 2 ** 32;
	};
};

// A played Yap at x, its feet at y, and its playground.
const played = (x: number, y = window.floor) => {
	const random = seeded(3);
	const yap = new Yap(window, random, x);
	yap.mover.y = y;
	yap.mover.grounded = y === window.floor;
	yap.setControlled(true);
	const record = {
		best: 0,
		beaten(score: number) {
			record.best = score;
		},
	};
	return { yap, record, playground: new Playground(window, random, record) };
};

const run = (
	playground: Playground,
	yap: Yap,
	frames: number,
	input: (frame: number) => Partial<Input> = () => ({}),
) => {
	for (let frame = 0; frame < frames; frame++)
		playground.step(STEP, yap, { ...NO_INPUT, ...input(frame) });
};

describe("the playground's layout", () => {
	it("gives the ledges a jump does not reach one lift, and no more", () => {
		const { ledges, tracks } = layOut(window);
		expect(ledges).toHaveLength(5);
		expect(tracks).toHaveLength(1);
		const [track] = tracks;
		expect(track?.top).toBe(11);
		expect(track?.bottom).toBe(180);
	});

	it("needs no lift for a panel in a jump's reach", () => {
		const low: World = { ...window, platforms: [{ x1: 50, x2: 150, y: 180 }] };
		expect(layOut(low).tracks).toEqual([]);
		expect(layOut(low).ledges).toHaveLength(2);
	});

	it("leaves out a panel too near the window's top for Yap to fit", () => {
		const tight: World = {
			...window,
			platforms: [{ x1: 50, x2: 150, y: SQUEEZED - 2 }],
		};
		expect(layOut(tight).ledges).toEqual([floor]);
		expect(layOut(tight).tracks).toEqual([]);
	});
});

describe("Yap under the window's top", () => {
	it("squeezes up to the top panels, and no further", () => {
		const m = mover(100, 30);
		m.grounded = false;
		let top = m.y;
		for (let frame = 0; frame < 60; frame++) {
			step(
				m,
				{ ...NO_INPUT, jumpPressed: frame === 0, jumpHeld: true },
				{ ...window, platforms: [] },
				STEP,
			);
			top = Math.min(top, m.y);
		}
		expect(top).toBe(SQUEEZED);
	});
});

describe("a lift", () => {
	const track = { x: 140, top: 11, bottom: 180 };

	it("comes to the ledge Yap is nearer", () => {
		const each = lift(track);
		for (let k = 0; k < 600; k++) moveLift(each, STEP, false, 11);
		expect(each.y).toBe(11);
		for (let k = 0; k < 600; k++) moveLift(each, STEP, false, 178);
		expect(each.y).toBe(180);
	});

	it("takes Yap to the other end once boarded, and waits there", () => {
		const each = lift(track);
		let moved = 0;
		for (let k = 0; k < 600; k++) moved += moveLift(each, STEP, true, 0);
		expect(each.y).toBe(11);
		expect(moved).toBe(11 - 180);
	});
});

describe("the playground", () => {
	it("lifts a Yap standing on a lift up to the top panels, squeezed", () => {
		const [track] = layOut(window).tracks;
		if (track === undefined) throw new Error("No lift");
		const { yap, playground } = played(track.x, track.bottom);
		yap.mover.grounded = true;
		run(playground, yap, 4 * 60);
		expect(yap.mover.y).toBe(track.top);
		expect(yap.mover.grounded).toBe(true);
	});
});

describe("bugs", () => {
	it("come out only on ledges Yap can get to", () => {
		const { yap, playground } = played(40);
		const ledges = layOut(window).ledges;
		const seen = new Set<string>();
		for (let frame = 0; frame < 60 * 60; frame++) {
			playground.step(STEP, yap, NO_INPUT);
			for (const bug of playground.bugs) {
				if (bug.age > STEP * 1.5 || bug.kind === "fly") continue;
				seen.add(bug.kind);
				expect(
					ledges.some(
						(ledge) =>
							ledge.y === bug.y && bug.x > ledge.x1 && bug.x < ledge.x2,
					),
				).toBe(true);
			}
		}
		expect(seen.size).toBeGreaterThan(0);
	});

	it("are squashed by Yap landing on them, and Yap bounces off", () => {
		const { yap, playground } = played(100, window.floor - 40);
		const bug = hatch("beetle", floor, 100, seeded(1));
		bug.age = EMERGE;
		playground.bugs = [bug];
		let bounced = false;
		for (let frame = 0; frame < 60 && bug.dead === undefined; frame++) {
			playground.step(STEP, yap, NO_INPUT);
			bounced = yap.mover.vy < 0;
		}
		expect(bug.dead?.how).toBe("squashed");
		expect(bounced).toBe(true);
		expect(yap.hearts).toBe(5);
	});

	it("are squashed by a landing that comes down a little off to the side", () => {
		const { yap, playground } = played(100, window.floor - 40);
		const bug = hatch("beetle", floor, 108, seeded(1));
		bug.age = EMERGE;
		bug.calm = 1;
		playground.bugs = [bug];
		for (let frame = 0; frame < 60 && bug.dead === undefined; frame++) {
			bug.x = 108;
			playground.step(STEP, yap, NO_INPUT);
		}
		expect(bug.dead?.how).toBe("squashed");
		expect(yap.hearts).toBe(5);
	});

	it("bite once, and not again for a moment", () => {
		const { yap, playground } = played(100);
		const bug = hatch("beetle", floor, 104, seeded(1));
		bug.age = EMERGE;
		playground.bugs = [bug];
		run(playground, yap, 3);
		expect(yap.hearts).toBe(4);
		expect(yap.mover.vx).toBeLessThan(0);
		bug.x = yap.mover.x;
		run(playground, yap, 20);
		expect(yap.hearts).toBe(4);
	});

	it("let a dash go through them unbitten, and live", () => {
		const { yap, playground } = played(100);
		const bug = hatch("beetle", floor, 112, seeded(1));
		bug.age = EMERGE;
		playground.bugs = [bug];
		yap.mover.facing = 1;
		run(playground, yap, 10, (frame) => ({ x: 1, dashPressed: frame === 0 }));
		expect(yap.mover.x).toBeGreaterThan(bug.x);
		expect(yap.hearts).toBe(5);
		expect(bug.dead).toBeUndefined();
	});

	it.each([10, 14, 18])(
		"are struck by the drop's whip %i pixels ahead",
		(ahead) => {
			const { yap, playground } = played(100);
			const bug = hatch("beetle", floor, 100 + ahead, seeded(1));
			bug.age = EMERGE;
			bug.calm = 1;
			playground.bugs = [bug];
			yap.mover.facing = 1;
			run(playground, yap, 30, (frame) => ({ specialPressed: frame === 0 }));
			expect(bug.dead?.how).toBe("struck");
		},
	);

	it("are struck by the whip within a few frames of the press", () => {
		const { yap, playground } = played(100);
		const bug = hatch("beetle", floor, 110, seeded(1));
		bug.age = EMERGE;
		bug.calm = 1;
		playground.bugs = [bug];
		yap.mover.facing = 1;
		run(playground, yap, 6, (frame) => ({ specialPressed: frame === 0 }));
		expect(bug.dead?.how).toBe("struck");
	});

	it("are struck by the dino's charge", () => {
		const { yap, playground } = played(100);
		yap.transform("dino");
		run(playground, yap, 40);
		const bug = hatch("beetle", floor, 140, seeded(1));
		bug.age = EMERGE;
		playground.bugs = [bug];
		yap.mover.facing = 1;
		run(playground, yap, 20, (frame) => ({ specialPressed: frame === 0 }));
		expect(bug.dead?.how).toBe("struck");
		expect(yap.hearts).toBe(5);
	});
});

describe("the dev bugs", () => {
	// A bug of `kind` out and calm on the floor at x.
	const out = (kind: BugKind, x: number) => {
		const bug = hatch(kind, floor, x, seeded(1));
		bug.age = EMERGE;
		bug.calm = 1;
		return bug;
	};
	const whip = (playground: Playground, yap: Yap) => {
		yap.mover.facing = 1;
		run(playground, yap, 6, (frame) => ({ specialPressed: frame === 0 }));
	};

	it("grow as memory leaks, and take a hit more for each third grown", () => {
		const { yap, playground } = played(20);
		const leak = out("leak", 300);
		playground.bugs = [leak];
		run(playground, yap, 60 * LEAK_GROW);
		expect(leak.grown).toBe(1);
		expect(hit(leak, "struck", 0)).toBe("hurt");
		expect(hit(leak, "struck", 0)).toBe("hurt");
		expect(hit(leak, "struck", 0)).toBe("dead");
		expect(worthOf(leak)).toBe(3 * WORTH.leak);
		const small = out("leak", 300);
		expect(hit(small, "struck", 0)).toBe("dead");
		expect(worthOf(small)).toBe(WORTH.leak);
	});

	it("can't be hit as a hurt memory leak until it gets over it", () => {
		const { yap, playground } = played(100);
		const leak = out("leak", 112);
		leak.grown = 1;
		playground.bugs = [leak];
		whip(playground, yap);
		expect(leak.hurt).toBeGreaterThan(0);
		expect(leak.dead).toBeUndefined();
		expect(playground.score).toBe(0);
	});

	it("neither bite nor can be hit as a null pointer that is not there", () => {
		const { yap, playground } = played(100);
		const ghost = out("null", 112);
		ghost.calm = 0;
		ghost.age = EMERGE + NULL_SOLID + 0.1;
		playground.bugs = [ghost];
		whip(playground, yap);
		expect(ghost.dead).toBeUndefined();
		// The whip done, before it is there again.
		ghost.age = EMERGE + NULL_SOLID + 0.1;
		run(playground, yap, 40);
		ghost.x = yap.mover.x;
		ghost.y = window.floor - 2;
		run(playground, yap, 3);
		expect(yap.hearts).toBe(5);
		ghost.age = EMERGE + NULL_CYCLE + 0.1;
		ghost.x = yap.mover.x;
		ghost.y = window.floor - 2;
		run(playground, yap, 3);
		expect(yap.hearts).toBe(4);
	});

	it("are squashed as a green flaky test, which does not bite", () => {
		const { yap, playground } = played(100, window.floor - 40);
		const flaky = out("flaky", 100);
		flaky.calm = 0;
		playground.bugs = [flaky];
		for (let frame = 0; frame < 60 && flaky.dead === undefined; frame++)
			playground.step(STEP, yap, NO_INPUT);
		expect(flaky.dead?.how).toBe("squashed");
		expect(yap.hearts).toBe(5);
	});

	it("bite Yap landing on them as a red flaky test, but are struck", () => {
		const { yap, playground } = played(100, window.floor - 40);
		const flaky = out("flaky", 100);
		flaky.calm = 0;
		flaky.red = true;
		flaky.wait = 5;
		playground.bugs = [flaky];
		run(playground, yap, 60);
		expect(flaky.dead).toBeUndefined();
		expect(yap.hearts).toBe(4);
		const other = played(100);
		const struck = out("flaky", 112);
		struck.red = true;
		struck.wait = 5;
		other.playground.bugs = [struck];
		whip(other.playground, other.yap);
		expect(struck.dead?.how).toBe("struck");
	});

	it("split as a merge conflict into halves that run off either way", () => {
		const { yap, playground } = played(100);
		const conflict = out("conflict", 112);
		playground.bugs = [conflict];
		whip(playground, yap);
		expect(conflict.dead?.how).toBe("split");
		expect(playground.score).toBe(WORTH.conflict);
		const halves = playground.bugs.filter((bug) => bug.kind === "half");
		expect(halves.map((half) => half.facing).sort()).toEqual([-1, 1]);
		const apart = () => Math.abs((halves[0]?.x ?? 0) - (halves[1]?.x ?? 0));
		const before = apart();
		run(playground, yap, 20);
		expect(apart()).toBeGreaterThan(before + 10);
	});
});

describe("the dino's charge", () => {
	const charging = () => {
		const { yap, playground } = played(100);
		yap.transform("dino");
		run(playground, yap, 40);
		yap.mover.facing = 1;
		run(playground, yap, 1, () => ({ specialPressed: true }));
		return { yap, playground };
	};

	it("plants its feet before it goes, and strikes only once it does", () => {
		const { yap, playground } = charging();
		expect(yap.strikes()).toEqual([]);
		expect(yap.mover.vx).toBe(0);
		run(playground, yap, 10);
		expect(yap.strikes()).toHaveLength(1);
		expect(yap.mover.vx).toBeGreaterThan(TUNE.runSpeed);
	});

	it("is cut short by a jump, which keeps its speed", () => {
		const { yap, playground } = charging();
		run(playground, yap, 15);
		run(playground, yap, 2, (frame) => ({
			jumpPressed: frame === 0,
			jumpHeld: true,
		}));
		expect(yap.strikes()).toEqual([]);
		expect(yap.mover.vy).toBeLessThan(0);
		expect(yap.mover.vx).toBeGreaterThan(TUNE.runSpeed);
	});

	it("is cut short by turning back, which digs in", () => {
		const { yap, playground } = charging();
		run(playground, yap, 15);
		run(playground, yap, 1, () => ({ x: -1 }));
		expect(yap.strikes()).toEqual([]);
		expect(yap.mover.facing).toBe(-1);
		expect(Math.abs(yap.mover.vx)).toBeLessThan(TUNE.runSpeed);
	});
});

describe("the viking's axe", () => {
	it("goes at once when thrown in the air, and strikes", () => {
		const { yap, playground } = played(100);
		yap.transform("viking");
		run(playground, yap, 40);
		yap.mover.facing = 1;
		run(playground, yap, 8, (frame) => ({
			jumpPressed: frame === 0,
			jumpHeld: true,
		}));
		run(playground, yap, 1, () => ({ specialPressed: true, jumpHeld: true }));
		expect(yap.strikes()).toHaveLength(1);
	});

	it("waits for the wind-up on the ground", () => {
		const { yap, playground } = played(100);
		yap.transform("viking");
		run(playground, yap, 40);
		run(playground, yap, 1, () => ({ specialPressed: true }));
		expect(yap.strikes()).toEqual([]);
		run(playground, yap, 20);
		expect(yap.strikes()).toHaveLength(1);
	});
});

describe("a blow that lands", () => {
	it("holds Yap still a moment, keeping what was pressed for after", () => {
		const { yap, playground } = played(100);
		const bug = hatch("beetle", floor, 112, seeded(1));
		bug.age = EMERGE;
		bug.calm = 1;
		playground.bugs = [bug];
		yap.mover.facing = 1;
		let frame = 0;
		for (; frame < 30 && bug.dead === undefined; frame++)
			playground.step(STEP, yap, {
				...NO_INPUT,
				specialPressed: frame === 0,
			});
		expect(bug.dead?.how).toBe("struck");
		expect(yap.stopped).toBe(true);
		const at = [yap.mover.x, yap.mover.y];
		run(playground, yap, 1, () => ({ jumpPressed: true, jumpHeld: true }));
		expect([yap.mover.x, yap.mover.y]).toEqual(at);
		run(playground, yap, 4, () => ({ jumpHeld: true }));
		expect(yap.stopped).toBe(false);
		expect(yap.mover.vy).toBeLessThan(0);
	});
});

describe("gems", () => {
	it("turn up within reach of a ledge Yap gets to, some up in the air", () => {
		const random = seeded(5);
		const heights = Array.from(
			{ length: 200 },
			() => floor.y - placeGem(floor, 100, random).y,
		);
		expect(Math.min(...heights)).toBeGreaterThan(0);
		expect(Math.max(...heights)).toBeLessThanOrEqual(HIGH);
		expect(Math.max(...heights)).toBeGreaterThan(HIGH * 0.8);
	});

	it("as high as a jump, the air jump and a dash up get Yap", () => {
		const m = mover(100, window.floor);
		let top = m.y;
		for (let frame = 0; frame < 90; frame++) {
			step(
				m,
				{
					...NO_INPUT,
					jumpPressed: frame === 0 || frame === 25,
					jumpHeld: true,
					dashPressed: frame === 45,
					y: frame === 45 ? -1 : 0,
				},
				window,
				STEP,
			);
			top = Math.min(top, m.y);
		}
		expect(window.floor - top).toBeGreaterThanOrEqual(HIGH);
	});

	it("are a point each when Yap touches one, and go after a while", () => {
		const { yap, playground } = played(100);
		playground.gems = [
			{ x: 100, y: window.floor - 8, age: 0 },
			{ x: 300, y: window.floor - 8, age: 0 },
		];
		run(playground, yap, 1);
		expect(playground.score).toBe(GEM_WORTH);
		expect(playground.gems).toHaveLength(1);
		const [left] = playground.gems;
		if (left !== undefined) left.age = GEM_TIME - STEP / 2;
		run(playground, yap, 1);
		expect(playground.gems.filter((gem) => gem.x === 300)).toEqual([]);
	});
});

describe("a trampoline", () => {
	it("throws Yap high, three times, then folds away", () => {
		const { yap, playground } = played(100, window.floor - 60);
		const spring = dropSpring(floor, 100);
		spring.y = floor.y;
		spring.landed = true;
		playground.springs = [spring];
		for (let bounce = 1; bounce <= SPRING_BOUNCES; bounce++) {
			for (
				let frame = 0;
				frame < 300 && spring.left > SPRING_BOUNCES - bounce;
				frame++
			)
				playground.step(STEP, yap, NO_INPUT);
			expect(spring.left).toBe(SPRING_BOUNCES - bounce);
			expect(yap.mover.vy).toBe(-SPRING_SPEED);
			let top = yap.mover.y;
			for (let frame = 0; frame < 40; frame++) {
				playground.step(STEP, yap, NO_INPUT);
				top = Math.min(top, yap.mover.y);
			}
			expect(spring.y - top).toBeGreaterThan(SPRING_SPEED ** 2 / 4000);
		}
		run(playground, yap, 300);
		expect(playground.springs).toEqual([]);
		expect(yap.mover.y).toBe(window.floor);
	});
});

describe("a run", () => {
	it("gets harder as it goes on, up to a limit", () => {
		const start = challenge(0);
		const later = challenge(120);
		expect(later.level).toBeGreaterThan(start.level);
		expect(later.gap).toBeLessThan(start.gap);
		expect(later.most).toBeGreaterThan(start.most);
		expect(later.pace).toBeGreaterThan(start.pace);
		expect(challenge(3600)).toEqual(challenge(7200));
	});

	it("multiplies points by one more every third in a combo, up to five", () => {
		expect([1, 2, 3, 5, 6, 9, 12, 40].map(multiplier)).toEqual([
			1, 1, 2, 2, 3, 4, 5, 5,
		]);
	});

	it("keeps a combo going while gems and bugs come within its time", () => {
		const { yap, playground } = played(100);
		const gem = (x: number) => ({ x, y: window.floor - 8, age: 0 });
		// Three gems a second apart: the third is doubled.
		for (const x of [100, 101, 102]) {
			playground.gems = [gem(x)];
			run(playground, yap, 60);
		}
		expect(playground.combo).toBe(3);
		expect(playground.score).toBe(4 * GEM_WORTH);
		run(playground, yap, COMBO_TIME * 60);
		expect(playground.combo).toBe(0);
		// After the combo ends, a gem scores plainly again.
		playground.gems = [gem(100)];
		run(playground, yap, 1);
		expect(playground.score).toBe(5 * GEM_WORTH);
	});

	it("scores a bug by its kind", () => {
		const { yap, playground } = played(100, window.floor - 40);
		const bug = hatch("fly", floor, 100, seeded(1));
		bug.age = EMERGE;
		bug.y = window.floor - 10;
		playground.bugs = [bug];
		for (let frame = 0; frame < 60 && bug.dead === undefined; frame++)
			playground.step(STEP, yap, NO_INPUT);
		expect(playground.score).toBe(WORTH.fly);
	});

	it("ends as Yap faints, keeping a score that beats the best", () => {
		const { yap, record, playground } = played(100);
		playground.score = 500;
		yap.hearts = 1;
		const bug = hatch("beetle", floor, 104, seeded(1));
		bug.age = EMERGE;
		playground.bugs = [bug];
		run(playground, yap, 3);
		expect(yap.fainted).toBeGreaterThan(0);
		expect(record.best).toBe(500);
		expect(playground.score).toBe(0);
		expect(playground.bugs).toEqual([]);
		expect(playground.over).toMatchObject({ score: 500, newBest: true });
	});

	it("shows the game over until Enter starts again, once Yap is up", () => {
		const { yap, playground } = played(100);
		yap.hearts = 1;
		const bug = hatch("beetle", floor, 104, seeded(1));
		bug.age = EMERGE;
		playground.bugs = [bug];
		run(playground, yap, 3);
		expect(playground.again(yap)).toBe(false);
		// Nothing turns up and the player's keys do nothing meanwhile.
		run(playground, yap, Math.ceil(OVER_READY * 60));
		const x = yap.mover.x;
		run(playground, yap, 30, () => ({ x: 1 }));
		expect(playground.bugs).toEqual([]);
		expect(playground.gems).toEqual([]);
		expect(yap.mover.x).toBe(x);
		expect(yap.fainted).toBe(0);
		expect(playground.again(yap)).toBe(true);
		expect(playground.over).toBeUndefined();
		run(playground, yap, 10, () => ({ x: 1 }));
		expect(yap.mover.x).toBeGreaterThan(x);
	});

	it("does not keep a score below the best", () => {
		const { yap, record, playground } = played(100);
		record.best = 900;
		playground.score = 500;
		playground.end(yap);
		expect(record.best).toBe(900);
	});
});

describe("the ground", () => {
	const pixels = (
		form: "drop" | "dino" | "viking",
		shown: (x: number) => number,
	) => {
		const put: [number, number, string][] = [];
		ground(form, {
			put: (x, y, colour) => put.push([x, y, colour]),
			x1: 0,
			x2: 300,
			y: 200,
			seed: 7,
			t: 1,
			shown,
			tone: "tone",
		});
		return put;
	};

	it("grows only where it has grown, and stays where it is", () => {
		for (const form of ["drop", "dino", "viking"] as const) {
			expect(pixels(form, () => 0)).toEqual([]);
			const full = new Set(pixels(form, () => 1).map((p) => p.join()));
			const left = pixels(form, (x) => (x < 150 ? 1 : 0));
			for (const pixel of left) expect(full).toContain(pixel.join());
		}
	});

	it("is thicker than a panel's top, and hangs nothing into the footer", () => {
		for (const form of ["drop", "dino", "viking"] as const) {
			const rows = pixels(form, () => 1).map(([, y]) => y);
			expect(Math.max(...rows)).toBe(201);
			expect(Math.min(...rows)).toBeLessThan(195);
		}
	});
});
