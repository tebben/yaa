import type { DatabaseSync } from "node:sqlite";
import {
	appliesTo,
	type Fact,
	type FactInput,
	factInput,
	factStatus,
} from "@yaa/contracts/kb";
import * as z from "zod";

const factRow = z.object({
	id: z.number(),
	space: z.string(),
	title: z.string(),
	body: z.string(),
	tags: z.string(),
	applies_to: z.string(),
	status: factStatus,
	author: z.string(),
	review_at: z.number().nullable(),
	created_at: z.number(),
	updated_at: z.number(),
});

export const FACT_COLUMNS =
	"f.id, f.space, f.title, f.body, f.tags, f.applies_to, f.status, f.author, f.review_at, f.created_at, f.updated_at";

export const toFact = (raw: unknown): Fact => {
	const row = factRow.parse(raw);
	return {
		id: row.id,
		space: row.space,
		title: row.title,
		body: row.body,
		tags: z.array(z.string()).parse(JSON.parse(row.tags)),
		appliesTo: appliesTo.parse(JSON.parse(row.applies_to)),
		status: row.status,
		author: row.author,
		reviewAt: row.review_at,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	};
};

// Facts: short statements an agent must get right. The user's are active;
// an agent's wait in the inbox as proposed until the user accepts them.
export const createFactStore = (db: DatabaseSync, now: () => number) => {
	const get = (id: number): Fact => {
		const row = db
			.prepare(`SELECT ${FACT_COLUMNS} FROM facts f WHERE f.id = ?`)
			.get(id);
		if (row === undefined) throw new Error(`No fact ${id}`);
		return toFact(row);
	};
	return {
		get,
		list(status: Fact["status"] | undefined): Fact[] {
			return (
				status === undefined
					? db
							.prepare(
								`SELECT ${FACT_COLUMNS} FROM facts f ORDER BY f.space, f.title`,
							)
							.all()
					: db
							.prepare(
								`SELECT ${FACT_COLUMNS} FROM facts f WHERE f.status = ? ORDER BY f.space, f.title`,
							)
							.all(status)
			).map(toFact);
		},
		add(input: FactInput, status: Fact["status"], author: string): Fact {
			const fact = factInput.parse(input);
			const at = now();
			const row = db
				.prepare(
					`INSERT INTO facts (space, title, body, tags, applies_to, status, author, review_at, created_at, updated_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
				)
				.get(
					fact.space,
					fact.title,
					fact.body,
					JSON.stringify(fact.tags),
					JSON.stringify(fact.appliesTo),
					status,
					author,
					fact.reviewAt,
					at,
					at,
				);
			return get(z.object({ id: z.number() }).parse(row).id);
		},
		replace(id: number, input: FactInput): Fact {
			const fact = factInput.parse(input);
			db.prepare(
				`UPDATE facts SET space = ?, title = ?, body = ?, tags = ?, applies_to = ?, review_at = ?, updated_at = ?
				WHERE id = ?`,
			).run(
				fact.space,
				fact.title,
				fact.body,
				JSON.stringify(fact.tags),
				JSON.stringify(fact.appliesTo),
				fact.reviewAt,
				now(),
				id,
			);
			return get(id);
		},
		accept(id: number) {
			db.prepare(
				"UPDATE facts SET status = 'active', updated_at = ? WHERE id = ?",
			).run(now(), id);
		},
		remove(id: number) {
			db.prepare("DELETE FROM facts WHERE id = ?").run(id);
		},
		// Active facts in these spaces pinned to the project.
		pinned(spaces: readonly string[], project: string): Fact[] {
			if (spaces.length === 0) return [];
			return db
				.prepare(
					`SELECT ${FACT_COLUMNS} FROM facts f
					WHERE f.status = 'active'
					AND f.space IN (${spaces.map(() => "?").join(", ")})
					AND EXISTS (SELECT 1 FROM json_each(f.applies_to, '$.projects') WHERE value = ?)
					ORDER BY f.title`,
				)
				.all(...spaces, project)
				.map(toFact);
		},
	};
};

export type FactStore = ReturnType<typeof createFactStore>;
