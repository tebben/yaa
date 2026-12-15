import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";

// A model server as kept: what the user entered, less its key, which is in
// the keyring, and whether there is one.
export const storedServer = z.object({
	id: z.string(),
	name: z.string(),
	url: z.string(),
	private: z.boolean(),
	hasKey: z.boolean(),
});

export type StoredServer = z.infer<typeof storedServer>;

// The model servers, in the order they were added
// (docs/spec/05-agents-chat.md, Model servers).
export type ModelServerStore = {
	all(): StoredServer[];
	save(server: StoredServer): void;
	remove(id: string): void;
};

const row = z.object({
	id: z.string(),
	name: z.string(),
	url: z.string(),
	private: z.number(),
	has_key: z.number(),
});

export const createModelServerStore = (
	db: DatabaseSync,
	now: () => number = Date.now,
): ModelServerStore => {
	const select = db.prepare(
		"SELECT id, name, url, private, has_key FROM model_servers ORDER BY created_at, rowid",
	);
	const upsert = db.prepare(
		`INSERT INTO model_servers (id, name, url, private, has_key, created_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET name = excluded.name, url = excluded.url,
			private = excluded.private, has_key = excluded.has_key`,
	);
	const remove = db.prepare("DELETE FROM model_servers WHERE id = ?");
	return {
		all: () =>
			select.all().map((raw) => {
				const found = row.parse(raw);
				return {
					id: found.id,
					name: found.name,
					url: found.url,
					private: found.private === 1,
					hasKey: found.has_key === 1,
				};
			}),
		save(server) {
			upsert.run(
				server.id,
				server.name,
				server.url,
				server.private ? 1 : 0,
				server.hasKey ? 1 : 0,
				now(),
			);
		},
		remove(id) {
			remove.run(id);
		},
	};
};
