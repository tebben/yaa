// Which antic Yap gets up to next in asshole mode, and when: never the same
// twice in a row, a grab only when there is something on screen to grab, and
// sooner the busier Yap is.
import type { Activity } from "../brain.ts";
import { between, type Random } from "../math.ts";
import type { Antic, AnticHost, Grip } from "./antic.ts";
import { beer } from "./beer.ts";
import { cigarette } from "./cigarette.ts";
import { grab, pickGrip } from "./grab.ts";
import { moto } from "./moto.ts";
import { organ } from "./organ.ts";
import { roast } from "./roast.ts";
import { snack } from "./snack.ts";

export type AnticKind =
	| "beer"
	| "smoke"
	| "snack"
	| "moto"
	| "organ"
	| "grab"
	| "roast";

// How often each comes up, against the others: a beer, three ways to get
// rid of the can, and a roast most, the big transformations least.
const WEIGHTS: Readonly<Record<AnticKind, number>> = {
	beer: 5,
	roast: 5,
	grab: 3,
	smoke: 2.5,
	snack: 2.5,
	moto: 1,
	organ: 1,
};

export const ANTICS = Object.keys(WEIGHTS).filter(
	(kind): kind is AnticKind => kind in WEIGHTS,
);

// The first antic comes soon after asshole mode is turned on.
export const FIRST_ANTIC = 2.5;

// Seconds until the next antic.
export const anticGap = (random: Random, activity: Activity) =>
	(between(random, 0.6, 1.4) * 60) / activity.mischief;

export const pickAntic = (
	random: Random,
	last: AnticKind | undefined,
	canGrab: boolean,
): AnticKind => {
	const open = ANTICS.filter(
		(kind) => kind !== last && (kind !== "grab" || canGrab),
	);
	const total = open.reduce((sum, kind) => sum + WEIGHTS[kind], 0);
	let roll = random() * total;
	for (const kind of open) {
		roll -= WEIGHTS[kind];
		if (roll < 0) return kind;
	}
	return "roast";
};

// Starts an antic of `kind`; a grab needs something on screen within reach.
export const startAntic = (
	kind: AnticKind,
	host: AnticHost,
	grips: readonly Grip[],
): Antic | undefined => {
	switch (kind) {
		case "beer":
			return beer(host);
		case "smoke":
			return cigarette(host);
		case "snack":
			return snack(host);
		case "moto":
			return moto(host);
		case "organ":
			return organ(host);
		case "roast":
			return roast(host);
		case "grab": {
			const grip = pickGrip(grips, host.mover, host.world, host.random);
			return grip === undefined ? undefined : grab(host, grip);
		}
	}
};
