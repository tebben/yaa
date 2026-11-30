import type { DatabaseSync } from "node:sqlite";
import { type Annotation, annotation } from "@yaa/contracts/annotations";
import * as z from "zod";

// Each worktree's annotations, which go with it.
export type AnnotationStore = {
	// Oldest first.
	list(worktree: string): Annotation[];
	// Adds the annotation, or replaces the one with its id.
	save(worktree: string, annotation: Annotation): void;
	remove(worktree: string, id: string): void;
};

const row = z.object({ annotation: z.string() });

export const createAnnotationStore = (db: DatabaseSync): AnnotationStore => {
	const select = db.prepare(
		"SELECT annotation FROM annotations WHERE worktree_id = ? ORDER BY rowid",
	);
	// An update keeps the row, and with it the place in the list.
	const upsert = db.prepare(
		`INSERT INTO annotations (id, worktree_id, annotation) VALUES (?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET annotation = excluded.annotation`,
	);
	const remove = db.prepare(
		"DELETE FROM annotations WHERE worktree_id = ? AND id = ?",
	);
	return {
		list(worktree) {
			return select
				.all(worktree)
				.map((raw) => annotation.parse(JSON.parse(row.parse(raw).annotation)));
		},
		save(worktree, next) {
			upsert.run(next.id, worktree, JSON.stringify(annotation.parse(next)));
		},
		remove(worktree, id) {
			remove.run(worktree, id);
		},
	};
};
