import type { DatabaseSync } from "node:sqlite";
import { type Review, review } from "@yaa/contracts/review";
import * as z from "zod";

// Each worktree's review, at most one, which goes with it.
export type ReviewStore = {
	get(worktree: string): Review | undefined;
	save(review: Review): void;
};

const row = z.object({ review: z.string() });

export const createReviewStore = (db: DatabaseSync): ReviewStore => {
	const select = db.prepare("SELECT review FROM reviews WHERE worktree_id = ?");
	const upsert = db.prepare(
		`INSERT INTO reviews (worktree_id, review) VALUES (?, ?)
		ON CONFLICT (worktree_id) DO UPDATE SET review = excluded.review`,
	);
	return {
		get(worktree) {
			const found = select.get(worktree);
			return found === undefined
				? undefined
				: review.parse(JSON.parse(row.parse(found).review));
		},
		save(next) {
			upsert.run(next.worktree, JSON.stringify(review.parse(next)));
		},
	};
};
