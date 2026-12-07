import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";

// Any discriminated union with a string `type`, such as coreEvent.
type EventSchema = z.ZodType<{ type: string }>;

export type StoredEvent<S extends EventSchema> = {
	seq: number;
	at: number;
	event: z.output<S>;
};

export type EventLog<S extends EventSchema> = {
	// Validates and stores the event; returns it as stored.
	append(event: z.input<S>): StoredEvent<S>;
	// Events after a sequence number, oldest first.
	read(options?: { after?: number; limit?: number }): StoredEvent<S>[];
};

const row = z.object({ seq: z.number(), at: z.number(), event: z.string() });

export const createEventLog = <S extends EventSchema>(
	db: DatabaseSync,
	schema: S,
	now: () => number = Date.now,
): EventLog<S> => {
	const insert = db.prepare(
		"INSERT INTO events (at, type, event) VALUES (?, ?, ?)",
	);
	const select = db.prepare(
		"SELECT seq, at, event FROM events WHERE seq > ? ORDER BY seq LIMIT ?",
	);
	const parse = (data: unknown): z.output<S> => schema.parse(data);

	return {
		append(event) {
			const valid = parse(event);
			const at = now();
			const result = insert.run(at, valid.type, JSON.stringify(valid));
			return { seq: Number(result.lastInsertRowid), at, event: valid };
		},
		read({ after = 0, limit = 1000 } = {}) {
			return select.all(after, limit).map((raw) => {
				const { seq, at, event } = row.parse(raw);
				return { seq, at, event: parse(JSON.parse(event)) };
			});
		},
	};
};
