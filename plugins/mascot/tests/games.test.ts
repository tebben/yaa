import { describe, expect, it } from "vitest";
import {
	addRun,
	ago,
	BOARD_SIZE,
	board,
	bottomOf,
	boxOf,
	build,
	builder,
	clearance,
	cruise,
	dig,
	digger,
	type Entry,
	FLOOR,
	GROUND,
	type Hazard,
	type Ledge,
	lay,
	layer,
	menuAction,
	middleOf,
	RING_REACH,
	type Rock,
	readBoards,
	START_Y,
	type Thing,
	TUNE,
	type WarpPiece,
	ZONE_LENGTH,
	zoneAt,
} from "../engine.ts";

const tower = (seed: number, height: number) =>
	build(builder(seed), GROUND - height);

const ledges = (seed: number, height: number) =>
	tower(seed, height)
		.filter((piece): piece is Ledge => piece.kind === "ledge")
		.sort((a, b) => b.y - a.y);

const run = (score: number, date = "2026-12-11T10:00:00.000Z"): Entry => ({
	score,
	detail: `${score / 10} m`,
	date,
	seed: 1234,
	form: "drop",
});

describe("the wall-jump tower", () => {
	it("is built the same from the same seed", () => {
		expect(tower(42, 3000)).toEqual(tower(42, 3000));
		expect(tower(42, 3000)).not.toEqual(tower(43, 3000));
	});

	it("is built on, not again, as Yap climbs", () => {
		const b = builder(7);
		const low = build(b, GROUND - 400);
		const high = build(b, GROUND - 800);
		expect([...low, ...high]).toEqual(tower(7, 800));
	});

	it("keeps every gap between ledges within a jump, or a wall to climb", () => {
		// A full jump rises about speed² / 2g plus what holding it adds.
		const reach =
			(TUNE.jumpSpeed * TUNE.jumpSpeed) / (2 * TUNE.gravity) +
			TUNE.jumpSpeed * TUNE.varJump;
		for (const seed of [1, 2, 3, 99, 2024]) {
			const list = ledges(seed, 6000);
			let walls = 0;
			for (let k = 1; k < list.length; k++) {
				const gap = (list[k - 1]?.y ?? 0) - (list[k]?.y ?? 0);
				if (gap > reach) {
					walls++;
					// A stretch of bare wall ends on a wide ledge.
					expect((list[k]?.x2 ?? 0) - (list[k]?.x1 ?? 0)).toBe(60);
				}
			}
			expect(walls).toBeGreaterThan(5);
		}
	});

	it("gets icier and narrower higher up", () => {
		const list = ledges(5, 8000);
		const low = list.filter((ledge) => GROUND - ledge.y < 1500);
		const high = list.filter((ledge) => GROUND - ledge.y > 5000);
		const ice = (some: Ledge[]) =>
			some.filter((ledge) => ledge.ice).length / some.length;
		const width = (some: Ledge[]) =>
			some.reduce((sum, ledge) => sum + ledge.x2 - ledge.x1, 0) / some.length;
		expect(ice(high)).toBeGreaterThan(ice(low));
		expect(width(high)).toBeLessThan(width(low));
	});
});

describe("Drip's cave", () => {
	const cave = (seed: number, depth: number) => dig(digger(seed), depth);
	// The rows' depths: every row has a crystal floor or rock.
	const rows = (things: readonly Thing[]) =>
		[
			...new Set(
				things.flatMap((t) =>
					t.kind === "crystal" || t.kind === "rock" ? [t.y] : [],
				),
			),
		].sort((a, b) => a - b);

	it("is dug the same from the same seed, and on, not again, as Yap falls", () => {
		expect(cave(7, 3000)).toEqual(cave(7, 3000));
		expect(cave(7, 3000)).not.toEqual(cave(8, 3000));
		const d = digger(7);
		expect([...dig(d, 1500), ...dig(d, 3000)]).toEqual(cave(7, 3000));
	});

	it("leaves every gate a gap wide enough to fall through", () => {
		const things = cave(3, 20000);
		const rocks = things.filter((t): t is Rock => t.kind === "rock");
		for (const y of new Set(rocks.map((rock) => rock.y))) {
			const row = rocks
				.filter((rock) => rock.y === y)
				.sort((a, b) => a.x1 - b.x1);
			if (row.length < 2) continue;
			const [left, right] = row;
			expect((right?.x1 ?? 0) - (left?.x2 ?? 0)).toBeGreaterThanOrEqual(32);
		}
	});

	it("has a crystal floor at least every fourth row", () => {
		const things = cave(5, 20000);
		const crystals = new Set(
			things.filter((t) => t.kind === "crystal").map((t) => t.y),
		);
		let since = 0;
		for (const y of rows(things)) {
			since = crystals.has(y) ? 0 : since + 1;
			expect(since).toBeLessThanOrEqual(3);
		}
	});

	it("starts gentle: no spikes or thorns near the top", () => {
		const early = cave(11, 600).filter((t) => bottomOf(t) < 560);
		expect(early.some((t) => t.kind === "thorns")).toBe(false);
		expect(early.some((t) => t.kind === "rock" && t.spikes)).toBe(false);
		expect(START_Y).toBeLessThan(Math.min(...early.map(bottomOf)));
	});
});

describe("Warp's tunnel", () => {
	const tunnel = (seed: number, distance: number) => lay(layer(seed), distance);
	const isHazard = (piece: WarpPiece): piece is Hazard =>
		piece.kind === "block" || piece.kind === "gate" || piece.kind === "spinner";
	// How high a jump and the air jump surely take Yap's feet.
	const REACH = 38;

	it("is laid the same from the same seed, and on, not again, as Yap rides", () => {
		expect(tunnel(4, 40000)).toEqual(tunnel(4, 40000));
		expect(tunnel(4, 40000)).not.toEqual(tunnel(5, 40000));
		const l = layer(4);
		expect([...lay(l, 15000), ...lay(l, 40000)]).toEqual(tunnel(4, 40000));
	});

	it("leaves a way through every hazard that a jump and the air jump reach, or crystal to break", () => {
		for (const seed of [1, 2, 3]) {
			const pieces = tunnel(seed, 60000);
			const rows = new Map<number, Hazard[]>();
			for (const piece of pieces.filter(isHazard))
				rows.set(piece.at, [...(rows.get(piece.at) ?? []), piece]);
			expect(rows.size).toBeGreaterThan(80);
			for (const hazards of rows.values()) {
				// A spinner may be anywhere in its turn when Yap gets there.
				for (let time = 0; time < 6; time += 0.25) {
					let clear = false;
					for (let x = 6; x <= 114 && !clear; x += 2) {
						for (let feet = FLOOR; feet >= FLOOR - REACH && !clear; feet -= 2) {
							const box = boxOf(x, feet);
							clear = hazards.every(
								(h) =>
									(h.kind === "block" && h.crystal) ||
									clearance(h, box, time) >= 0,
							);
						}
					}
					expect(clear).toBe(true);
				}
			}
		}
	});

	it("spaces hazards out in time at the speed Yap cruises", () => {
		const ats = [
			...new Set(
				tunnel(9, 60000)
					.filter(isHazard)
					.map((h) => h.at),
			),
		];
		for (const [k, at] of ats.entries()) {
			const next = ats[k + 1];
			if (next !== undefined)
				expect((next - at) / cruise(at)).toBeGreaterThanOrEqual(0.84);
		}
	});

	it("puts every ring where Yap's middle reaches, and lava one jump long", () => {
		for (const piece of tunnel(6, 60000)) {
			if (piece.kind === "ring") {
				expect(piece.x).toBeGreaterThanOrEqual(6);
				expect(piece.x).toBeLessThanOrEqual(114);
				expect(piece.y).toBeGreaterThanOrEqual(
					middleOf(FLOOR - REACH) - RING_REACH,
				);
				expect(piece.y).toBeLessThanOrEqual(middleOf(FLOOR));
			}
			if (piece.kind === "lava")
				expect(piece.length / cruise(piece.at)).toBeLessThanOrEqual(0.36);
		}
	});

	it("opens each zone with a portal and a heart, clear of hazards", () => {
		const pieces = tunnel(8, ZONE_LENGTH * 5);
		const portals = pieces.filter((piece) => piece.kind === "portal");
		expect(portals.map((portal) => portal.at)).toEqual(
			[1, 2, 3, 4].map((zone) => zone * ZONE_LENGTH),
		);
		for (const portal of portals) {
			expect(
				pieces.some(
					(piece) =>
						piece.kind === "ring" && piece.heart && piece.at > portal.at,
				),
			).toBe(true);
			const near = pieces.filter(
				(piece) =>
					isHazard(piece) &&
					Math.abs(piece.at - portal.at) < cruise(portal.at) * 0.5,
			);
			expect(near).toEqual([]);
		}
	});

	it("brings lava and gates from the second zone, crystal and spinners from the third", () => {
		const pieces = tunnel(12, ZONE_LENGTH * 4);
		const first = (match: (piece: WarpPiece) => boolean) =>
			zoneAt(pieces.find(match)?.at ?? Number.POSITIVE_INFINITY);
		expect(first((p) => p.kind === "lava" || p.kind === "gate")).toBe(1);
		expect(
			first((p) => p.kind === "spinner" || (p.kind === "block" && p.crystal)),
		).toBe(2);
	});

	it("hits Yap when it overlaps a hazard and tells a near miss", () => {
		const bar: Hazard = {
			kind: "block",
			at: 0,
			done: false,
			crystal: false,
			rect: { x1: 0, y1: 12, x2: 120, y2: FLOOR - 24 },
		};
		expect(clearance(bar, boxOf(60, FLOOR), 0)).toBeGreaterThan(3.5);
		expect(clearance(bar, boxOf(60, FLOOR - 20), 0)).toBeLessThan(0);
		expect(clearance(bar, boxOf(60, FLOOR - 6), 0)).toBeLessThan(3.5);
	});
});

describe("the boards", () => {
	it("reads nothing stored as no scores, and rejects what is not a board", () => {
		expect(readBoards(undefined)).toEqual({});
		expect(() => readBoards({ tower: [{ score: "a lot" }] })).toThrow();
	});

	it("keeps a game's best ten, best first, and tells where a run placed", () => {
		let boards = readBoards(undefined);
		for (const score of [300, 100, 500])
			boards = addRun(boards, "tower", run(score)).boards;
		const added = addRun(boards, "tower", run(400));
		expect(added.place).toBe(1);
		expect(board(added.boards, "tower").map((entry) => entry.score)).toEqual([
			500, 400, 300, 100,
		]);
	});

	it("keeps the earlier of two equal scores above", () => {
		const first = run(200, "2026-12-01T10:00:00.000Z");
		const second = run(200, "2026-12-02T10:00:00.000Z");
		const boards = addRun(addRun({}, "tower", first).boards, "tower", second);
		expect(boards.place).toBe(1);
		expect(board(boards.boards, "tower")).toEqual([first, second]);
	});

	it("drops a run that does not make the top ten", () => {
		let boards = readBoards(undefined);
		for (let k = 0; k < BOARD_SIZE; k++)
			boards = addRun(boards, "tower", run(1000 + k)).boards;
		const added = addRun(boards, "tower", run(5));
		expect(added.place).toBeUndefined();
		expect(board(added.boards, "tower")).toHaveLength(BOARD_SIZE);
		expect(board(added.boards, "tower").at(-1)?.score).toBe(1000);
	});

	it("says when a run was, briefly", () => {
		const now = new Date(2026, 11, 11, 15, 30);
		expect(ago(new Date(2026, 11, 11, 9, 5).toISOString(), now)).toBe("09:05");
		expect(ago(new Date(2026, 11, 10, 23, 0).toISOString(), now)).toBe(
			"yesterday",
		);
		expect(ago(new Date(2026, 11, 6, 12, 0).toISOString(), now)).toBe(
			"5 days ago",
		);
	});
});

describe("the games menu keys", () => {
	const press = (key: string, code: string, ctrlKey = false) => ({
		key,
		code,
		ctrlKey,
		altKey: false,
		metaKey: false,
	});

	it("moves tabs with H, L and the arrows, and games with J, K, Ctrl N/P and the arrows", () => {
		expect(menuAction("menu", press("h", "KeyH"))).toBe("prev-tab");
		expect(menuAction("menu", press("l", "KeyL"))).toBe("next-tab");
		expect(menuAction("menu", press("ArrowLeft", "ArrowLeft"))).toBe(
			"prev-tab",
		);
		expect(menuAction("menu", press("ArrowRight", "ArrowRight"))).toBe(
			"next-tab",
		);
		expect(menuAction("menu", press("j", "KeyJ"))).toBe("next-game");
		expect(menuAction("menu", press("k", "KeyK"))).toBe("prev-game");
		expect(menuAction("menu", press("n", "KeyN", true))).toBe("next-game");
		expect(menuAction("menu", press("p", "KeyP", true))).toBe("prev-game");
		expect(menuAction("menu", press("ArrowDown", "ArrowDown"))).toBe(
			"next-game",
		);
		expect(menuAction("menu", press("ArrowUp", "ArrowUp"))).toBe("prev-game");
	});

	it("opens and leaves the hall of fame with B without clashing with H", () => {
		expect(menuAction("menu", press("b", "KeyB"))).toBe("hall");
		expect(menuAction("hall", press("b", "KeyB"))).toBe("menu");
		expect(menuAction("hall", press("m", "KeyM"))).toBe("menu");
		expect(menuAction("hall", press("h", "KeyH"))).toBeUndefined();
	});

	it("keeps form switching, playing and closing", () => {
		expect(menuAction("menu", press("f", "KeyF"))).toBe("form");
		expect(menuAction("menu", press("Enter", "Enter"))).toBe("play");
		expect(menuAction("menu", press(" ", "Space"))).toBe("play");
		expect(menuAction("menu", press("Escape", "Escape"))).toBe("close");
		expect(menuAction("hall", press("g", "KeyG"))).toBe("close");
	});
});
