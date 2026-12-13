import type { DatabaseSync } from "node:sqlite";
import { botInput } from "@yaa/contracts/bots";
import * as z from "zod";

// Where a bot's listening on one channel got to: the connector's cursor,
// the newest message it heard, how many it heard, and the replies it sent,
// so it does not answer itself.
export const channelListening = z.object({
	connector: z.string(),
	channel: z.string(),
	cursor: z.string().nullable(),
	heardUntil: z.number(),
	heard: z.number().int(),
	sent: z.array(z.string()),
});

export const storedBot = z.object({
	id: z.string(),
	bot: botInput,
	listening: z.array(channelListening),
});

export type ChannelListening = z.infer<typeof channelListening>;
export type StoredBot = z.infer<typeof storedBot>;

// The bots (docs/spec/16-knowledge-base.md, Bots).
export type BotStore = {
	all(): StoredBot[];
	save(bot: StoredBot): void;
	remove(id: string): void;
};

const row = z.object({
	id: z.string(),
	definition: z.string(),
	listening: z.string(),
});

export const createBotStore = (db: DatabaseSync): BotStore => {
	const select = db.prepare(
		"SELECT id, definition, listening FROM bots ORDER BY created_at",
	);
	const upsert = db.prepare(
		`INSERT INTO bots (id, project_id, definition, listening, created_at)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET project_id = excluded.project_id,
			definition = excluded.definition, listening = excluded.listening`,
	);
	const remove = db.prepare("DELETE FROM bots WHERE id = ?");
	return {
		all: () =>
			select.all().map((raw) => {
				const { id, definition, listening } = row.parse(raw);
				return storedBot.parse({
					id,
					bot: JSON.parse(definition),
					listening: JSON.parse(listening),
				});
			}),
		save({ id, bot, listening }) {
			upsert.run(
				id,
				bot.project,
				JSON.stringify(bot),
				JSON.stringify(listening),
				Date.now(),
			);
		},
		remove(id) {
			remove.run(id);
		},
	};
};
