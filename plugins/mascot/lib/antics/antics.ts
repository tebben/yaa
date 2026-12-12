// Which antic Yap gets up to next in asshole mode, and when: never the same
// twice in a row, one that needs something on the page only when it is
// there, and sooner the busier Yap is.
import type { Activity } from "../brain.ts";
import { between, type Random } from "../math.ts";
import { alarm } from "./alarm.ts";
import type { Antic, AnticHost, AnticStart, Grip } from "./antic.ts";
import { beer } from "./beer.ts";
import { blame } from "./blame.ts";
import { blower } from "./blower.ts";
import { boombox } from "./boombox.ts";
import { ci } from "./ci.ts";
import { cigarette } from "./cigarette.ts";
import { coffee } from "./coffee.ts";
import { crypto } from "./crypto.ts";
import { duck } from "./duck.ts";
import { fart } from "./fart.ts";
import { fishing } from "./fishing.ts";
import { flip } from "./flip.ts";
import { football } from "./football.ts";
import { grab } from "./grab.ts";
import { gum } from "./gum.ts";
import { hoops } from "./hoops.ts";
import { horn } from "./horn.ts";
import { juggle } from "./juggle.ts";
import { laser } from "./laser.ts";
import { moto } from "./moto.ts";
import { organ } from "./organ.ts";
import { pizza } from "./pizza.ts";
import { plane } from "./plane.ts";
import { popup } from "./popup.ts";
import { roast } from "./roast.ts";
import { selfie } from "./selfie.ts";
import { sign } from "./sign.ts";
import { skate } from "./skate.ts";
import { snack } from "./snack.ts";
import { stack } from "./stack.ts";
import { standup } from "./standup.ts";
import { swap } from "./swap.ts";
import { swat } from "./swat.ts";
import { tantrum } from "./tantrum.ts";
import { territory } from "./territory.ts";
import { tow } from "./tow.ts";
import { typing } from "./typing.ts";
import { wrecking } from "./wrecking.ts";

// Each antic, how often it comes up against the others, and how it starts:
// a beer and a roast most, the big transformations least.
const TABLE = {
	beer: { weight: 4, start: beer },
	roast: { weight: 4, start: roast },
	grab: { weight: 2.5, start: grab },
	smoke: { weight: 2, start: cigarette },
	snack: { weight: 2, start: snack },
	moto: { weight: 1, start: moto },
	organ: { weight: 1, start: organ },
	stack: { weight: 2, start: stack },
	swap: { weight: 2, start: swap },
	juggle: { weight: 2, start: juggle },
	plane: { weight: 2, start: plane },
	hoops: { weight: 2, start: hoops },
	fishing: { weight: 2, start: fishing },
	skate: { weight: 2, start: skate },
	football: { weight: 2, start: football },
	swat: { weight: 2, start: swat },
	flip: { weight: 2, start: flip },
	blame: { weight: 3, start: blame },
	duck: { weight: 3, start: duck },
	ci: { weight: 2.5, start: ci },
	typing: { weight: 2, start: typing },
	sign: { weight: 2.5, start: sign },
	standup: { weight: 2, start: standup },
	fart: { weight: 3, start: fart },
	gum: { weight: 2, start: gum },
	territory: { weight: 2, start: territory },
	pizza: { weight: 2, start: pizza },
	coffee: { weight: 2, start: coffee },
	boombox: { weight: 1, start: boombox },
	wrecking: { weight: 1, start: wrecking },
	blower: { weight: 1.5, start: blower },
	alarm: { weight: 1, start: alarm },
	popup: { weight: 1, start: popup },
	crypto: { weight: 1, start: crypto },
	tow: { weight: 1, start: tow },
	horn: { weight: 2, start: horn },
	laser: { weight: 2, start: laser },
	selfie: { weight: 2, start: selfie },
	tantrum: { weight: 2, start: tantrum },
} as const satisfies Record<string, { weight: number; start: AnticStart }>;

export type AnticKind = keyof typeof TABLE;

export const ANTICS = Object.keys(TABLE).filter(
	(kind): kind is AnticKind => kind in TABLE,
);

// The first antic comes soon after asshole mode is turned on.
export const FIRST_ANTIC = 2.5;

// Seconds until the next antic.
export const anticGap = (random: Random, activity: Activity) =>
	(between(random, 0.6, 1.4) * 60) / activity.mischief;

// One of the antics not yet `tried`, by weight; none once all were.
export const pickAntic = (
	random: Random,
	tried: ReadonlySet<AnticKind>,
): AnticKind | undefined => {
	const open = ANTICS.filter((kind) => !tried.has(kind));
	const total = open.reduce((sum, kind) => sum + TABLE[kind].weight, 0);
	let roll = random() * total;
	for (const kind of open) {
		roll -= TABLE[kind].weight;
		if (roll < 0) return kind;
	}
	return open.at(-1);
};

// Starts an antic of `kind`, if it can go now.
export const startAntic = (
	kind: AnticKind,
	host: AnticHost,
	grips: readonly Grip[],
): Antic | undefined => TABLE[kind].start(host, grips);
