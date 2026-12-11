// Drip's cave, laid out downward from a run's number as Yap falls: rows of
// crystal floors to slam through, gates of rock with a gap, shelves, thorns
// down the walls and orbs. Gentle at first, hard by seven hundred metres.
// Positions are shaft pixels across and world pixels down.
import { SHAFT_W, seeded } from "./field.ts";

// Where Yap starts, on a ledge across the shaft.
export const START_Y = 40;

export type Rock = {
	kind: "rock";
	x1: number;
	x2: number;
	y: number;
	spikes: boolean;
};
export type Crystal = { kind: "crystal"; y: number; broken: boolean };
export type Thorns = { kind: "thorns"; side: -1 | 1; y1: number; y2: number };
export type Orb = { kind: "orb"; x: number; y: number; taken: boolean };
export type Thing = Rock | Crystal | Thorns | Orb;

export type Digger = {
	random: () => number;
	// Where the next row goes.
	until: number;
	// Rows since the last crystal floor.
	sinceCrystal: number;
};

export const digger = (seed: number): Digger => ({
	random: seeded(seed),
	until: START_Y + 50,
	sinceCrystal: 0,
});

// How hard the cave is at `y`, from 0 to 1.
const hardness = (y: number) => Math.min(1, Math.max(0, y - 400) / 7000);

// The lowest point of a thing, to forget it once it is far above.
export const bottomOf = (thing: Thing) =>
	thing.kind === "thorns" ? thing.y2 : thing.y;

// Lays out the rows down to `bottom`.
export const dig = (d: Digger, bottom: number): Thing[] => {
	const things: Thing[] = [];
	const r = d.random;
	while (d.until < bottom) {
		const y = Math.round(d.until);
		const hard = hardness(y);
		const early = y < 600;
		const roll = r();
		if (d.sinceCrystal >= 3 || roll < 0.2) {
			things.push({ kind: "crystal", y, broken: false });
			d.sinceCrystal = 0;
			// A line of orbs falls into it: a reward for slamming.
			const x = Math.round(20 + r() * 80);
			for (let k = 0; k < 3; k++) {
				things.push({ kind: "orb", x, y: y - 26 + k * 7, taken: false });
			}
		} else {
			d.sinceCrystal++;
			if (roll < 0.55) {
				// A gate: rock from both walls with a gap to fall through.
				const gap = Math.round(48 - 16 * hard + r() * 12);
				const at = Math.round(8 + r() * (SHAFT_W - gap - 16));
				const spiked = () => !early && r() < 0.08 + 0.4 * hard;
				things.push(
					{ kind: "rock", x1: 0, x2: at, y, spikes: spiked() },
					{ kind: "rock", x1: at + gap, x2: SHAFT_W, y, spikes: spiked() },
				);
				if (r() < 0.6) {
					things.push({
						kind: "orb",
						x: at + gap / 2,
						y: y - 12,
						taken: false,
					});
				}
			} else if (roll < 0.8) {
				// A shelf from one wall, with thorns on the other.
				const side = r() < 0.5 ? -1 : 1;
				const width = Math.round(44 + r() * 34);
				things.push({
					kind: "rock",
					x1: side < 0 ? 0 : SHAFT_W - width,
					x2: side < 0 ? width : SHAFT_W,
					y,
					spikes: !early && r() < 0.1 + 0.35 * hard,
				});
				if (!early && r() < 0.3 + 0.45 * hard) {
					things.push({
						kind: "thorns",
						side: side < 0 ? 1 : -1,
						y1: y - 22,
						y2: y + 18,
					});
				}
			} else {
				// Thorns down one wall, with an orb close to them.
				const side = r() < 0.5 ? -1 : 1;
				const length = Math.round(24 + r() * 30 * (1 + hard));
				things.push(
					{ kind: "thorns", side, y1: y - 10, y2: y - 10 + length },
					{
						kind: "orb",
						x: side < 0 ? 14 : SHAFT_W - 14,
						y: y + Math.round(length / 2) - 10,
						taken: false,
					},
				);
			}
		}
		d.until += 54 - 14 * hard + r() * 16;
	}
	return things;
};
