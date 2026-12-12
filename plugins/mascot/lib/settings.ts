// Yap's settings, read from the app's: CSS pixels to an art pixel, how
// bright the glow is (1 as designed), how busy Yap is, whether its form's
// decorations grow on the panels, whether it makes sounds over the window
// and whether it misbehaves.
import * as z from "zod";
import { ACTIVITIES } from "./brain.ts";

export const SOUND = "mascot.sound";
export const ASSHOLE = "mascot.asshole";

const values = z.object({
	"mascot.size": z.enum(["3", "4", "5", "6"]),
	"mascot.glow": z.number().min(0).max(150),
	"mascot.activity": z.enum(["couch", "chill", "curious", "hyper", "gremlin"]),
	"mascot.decorations": z.boolean(),
	[SOUND]: z.boolean(),
	[ASSHOLE]: z.boolean(),
});

export const readSettings = (all: Readonly<Record<string, unknown>>) => {
	const read = values.parse(all);
	return {
		pixel: Number(read["mascot.size"]),
		glow: read["mascot.glow"] / 100,
		activity: ACTIVITIES[read["mascot.activity"]],
		decorations: read["mascot.decorations"],
		sound: read[SOUND],
		asshole: read[ASSHOLE],
	};
};

export type MascotSettings = ReturnType<typeof readSettings>;
