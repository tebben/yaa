import type { DatabaseSync } from "node:sqlite";
import { type Place, place } from "@yaa/contracts/projects";
import * as z from "zod";

// Where the window was, so it opens there again
// (docs/spec/11-platform-services.md), and when each worktree was last
// opened, for the worktree switcher (docs/spec/02-worktrees.md).
export type PlaceStore = {
	get(): Place | undefined;
	save(place: Place): void;
	visits(): Record<string, number>;
};

const KEY = "place";
const row = z.object({ value: z.string() });
const visit = z.object({ worktree_id: z.string(), at: z.number() });

export const createPlaceStore = (
	db: DatabaseSync,
	now: () => number = Date.now,
): PlaceStore => {
	const select = db.prepare("SELECT value FROM app_state WHERE key = ?");
	const upsert = db.prepare(
		`INSERT INTO app_state (key, value) VALUES (?, ?)
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
	);
	const visited = db.prepare(
		`INSERT INTO visits (worktree_id, at) VALUES (?, ?)
		ON CONFLICT (worktree_id) DO UPDATE SET at = excluded.at`,
	);
	const selectVisits = db.prepare("SELECT worktree_id, at FROM visits");
	return {
		get() {
			const found = select.get(KEY);
			return found === undefined
				? undefined
				: place.parse(JSON.parse(row.parse(found).value));
		},
		save(next) {
			upsert.run(KEY, JSON.stringify(place.parse(next)));
			if (next.worktree !== undefined) visited.run(next.worktree, now());
		},
		visits: () =>
			Object.fromEntries(
				selectVisits.all().map((found) => {
					const { worktree_id, at } = visit.parse(found);
					return [worktree_id, at];
				}),
			),
	};
};
